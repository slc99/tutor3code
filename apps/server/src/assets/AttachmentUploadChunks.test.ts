// @effect-diagnostics nodeBuiltinImport:off
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { ATTACHMENT_UPLOAD_URL_TTL_MS } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as HttpRouter from "effect/http/HttpRouter";

import { CHUNKED_UPLOAD_SUFFIX, sweepStalePendingAttachments } from "../attachmentStore.ts";
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ServerConfig from "../config.ts";
import { layerAttachmentUploadRoute } from "../http.ts";
import * as DocumentText from "../provider/DocumentText.ts";
import * as AssetSigner from "./AssetSigner.ts";
import {
  ATTACHMENT_UPLOAD_ROUTE_PREFIX,
  deletePendingAttachment,
  issueAttachmentUploadUrl,
  validateAttachmentUploadToken,
} from "./AttachmentUpload.ts";
import { storeAttachmentUploadChunk } from "./AttachmentUploadChunks.ts";

const layerTest = AssetSigner.layer.pipe(
  Layer.provideMerge(ServerSecretStore.layer),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-attachment-chunks-" })),
  Layer.provideMerge(
    DocumentText.layer.pipe(
      Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
    ),
  ),
);

const bytes = Uint8Array.from({ length: 10 }, (_, index) => index + 1);

const issue = Effect.gen(function* () {
  const issued = yield* issueAttachmentUploadUrl({
    type: "file",
    name: "report.pdf",
    mimeType: "application/pdf",
    sizeBytes: bytes.length,
  });
  const claims = yield* validateAttachmentUploadToken(
    issued.relativeUrl.slice(`${ATTACHMENT_UPLOAD_ROUTE_PREFIX}/`.length),
  );
  if (!claims) throw new Error("Expected upload claims.");
  const config = yield* ServerConfig.ServerConfig;
  const finalPath = NodePath.join(config.attachmentsDir, `${issued.attachmentId}.pdf`);
  const partialPath = NodePath.join(
    config.attachmentsDir,
    `${issued.attachmentId}${CHUNKED_UPLOAD_SUFFIX}`,
  );
  const send = (offset: number, start: number, end: number) =>
    storeAttachmentUploadChunk(claims, String(offset), Stream.make(bytes.slice(start, end)));
  return { issued, config, finalPath, partialPath, send };
});

describe("AttachmentUploadChunks", () => {
  it.effect("assembles in-order chunks into the published file", () =>
    Effect.gen(function* () {
      const { issued, config, finalPath, partialPath, send } = yield* issue;
      expect(issued.chunked).toBe(true);

      expect(yield* send(0, 0, 4)).toEqual({ status: 202, offset: 4 });
      expect(NodeFS.existsSync(finalPath)).toBe(false);
      expect(yield* send(4, 4, 8)).toEqual({ status: 202, offset: 8 });
      expect(yield* send(8, 8, 10)).toEqual({ status: 204 });

      expect(NodeFS.readFileSync(finalPath)).toEqual(Buffer.from(bytes));
      expect(NodeFS.existsSync(partialPath)).toBe(false);
      expect(
        NodeFS.readdirSync(config.attachmentsDir).filter((entry) => entry.endsWith(".part")),
      ).toEqual([]);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("refuses gaps and repeats with the offset to resume from", () =>
    Effect.gen(function* () {
      const { finalPath, partialPath, send } = yield* issue;

      expect(yield* send(4, 4, 8)).toMatchObject({ status: 409, offset: 0 });
      expect(yield* send(0, 0, 4)).toEqual({ status: 202, offset: 4 });
      // A retried chunk whose first attempt landed is not appended twice.
      expect(yield* send(0, 0, 4)).toMatchObject({ status: 409, offset: 4 });
      expect(NodeFS.readFileSync(partialPath)).toEqual(Buffer.from(bytes.slice(0, 4)));
      expect(yield* send(4, 4, 10)).toEqual({ status: 204 });
      // A retried last chunk after the file was published reports it complete.
      expect(yield* send(4, 4, 10)).toMatchObject({ status: 409, offset: bytes.length });
      expect(NodeFS.readFileSync(finalPath)).toEqual(Buffer.from(bytes));
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("refuses chunks past the signed size and bad offsets", () =>
    Effect.gen(function* () {
      const { finalPath, partialPath, send, issued } = yield* issue;
      const claims = yield* validateAttachmentUploadToken(
        issued.relativeUrl.slice(`${ATTACHMENT_UPLOAD_ROUTE_PREFIX}/`.length),
      );
      if (!claims) throw new Error("Expected upload claims.");

      expect(yield* send(0, 0, 6)).toEqual({ status: 202, offset: 6 });
      expect(
        yield* storeAttachmentUploadChunk(claims, "6", Stream.make(new Uint8Array(5))),
      ).toMatchObject({ status: 413 });
      for (const offset of ["10", "-1", "1.5", "", "0x2"]) {
        expect(
          yield* storeAttachmentUploadChunk(claims, offset, Stream.make(new Uint8Array(1))),
        ).toMatchObject({ status: 400 });
      }
      expect(NodeFS.readFileSync(partialPath)).toHaveLength(6);
      expect(NodeFS.existsSync(finalPath)).toBe(false);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("removes a partial upload on delete and once its URL has expired", () =>
    Effect.gen(function* () {
      const first = yield* issue;
      expect(yield* first.send(0, 0, 4)).toEqual({ status: 202, offset: 4 });
      yield* deletePendingAttachment(first.issued.attachmentId);
      expect(NodeFS.existsSync(first.partialPath)).toBe(false);

      const second = yield* issue;
      expect(yield* second.send(0, 0, 4)).toEqual({ status: 202, offset: 4 });
      const writtenAt = NodeFS.statSync(second.partialPath).mtimeMs;
      sweepStalePendingAttachments({
        attachmentsDir: second.config.attachmentsDir,
        nowMs: writtenAt + ATTACHMENT_UPLOAD_URL_TTL_MS - 1_000,
      });
      expect(NodeFS.existsSync(second.partialPath)).toBe(true);
      sweepStalePendingAttachments({
        attachmentsDir: second.config.attachmentsDir,
        nowMs: writtenAt + ATTACHMENT_UPLOAD_URL_TTL_MS + 1_000,
      });
      expect(NodeFS.existsSync(second.partialPath)).toBe(false);
    }).pipe(Effect.provide(layerTest)),
  );

  // Live: the route checks the URL's expiry against the real clock.
  it.live("serves chunked and single-shot uploads on the same signed route", () =>
    Effect.gen(function* () {
      const context = yield* Layer.build(layerTest);
      const { handler, dispose } = HttpRouter.toWebHandler(
        Layer.merge(layerAttachmentUploadRoute, Layer.succeedContext(context)),
        { disableLogger: true },
      );
      yield* Effect.addFinalizer(() => Effect.promise(dispose));
      const post = (url: string, body: Uint8Array) =>
        Effect.promise(() =>
          handler(
            new Request(`https://box.test${url}`, {
              method: "POST",
              headers: { "content-type": "application/pdf" },
              body: Buffer.from(body),
            }),
          ),
        );

      const { issued, finalPath } = yield* issue.pipe(Effect.provide(context));
      const first = yield* post(`${issued.relativeUrl}?offset=0`, bytes.slice(0, 6));
      expect(first.status).toBe(202);
      expect(yield* Effect.promise(() => first.json())).toEqual({ offset: 6 });
      const gap = yield* post(`${issued.relativeUrl}?offset=8`, bytes.slice(8));
      expect(gap.status).toBe(409);
      expect(yield* Effect.promise(() => gap.json())).toMatchObject({ offset: 6 });
      expect((yield* post(`${issued.relativeUrl}?offset=6`, bytes.slice(6))).status).toBe(204);
      expect(NodeFS.readFileSync(finalPath)).toEqual(Buffer.from(bytes));

      // A client without chunk support still sends the whole file in one request.
      const single = yield* issue.pipe(Effect.provide(context));
      expect((yield* post(single.issued.relativeUrl, bytes)).status).toBe(204);
      expect(NodeFS.readFileSync(single.finalPath)).toEqual(Buffer.from(bytes));
      expect((yield* post(`${single.issued.relativeUrl}x?offset=0`, bytes)).status).toBe(404);
    }).pipe(Effect.scoped),
  );
});
