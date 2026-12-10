import { AttachmentCreateUploadUrlResult } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import {
  ATTACHMENT_UPLOAD_CHUNK_BYTES,
  sendAttachmentUpload,
  type SendUploadBody,
  type UploadResponse,
} from "./chunkedAttachmentUpload";

const CHUNK = ATTACHMENT_UPLOAD_CHUNK_BYTES;
const decodeUploadUrl = Schema.decodeSync(AttachmentCreateUploadUrlResult);
const { chunked: _chunked, ...previousUploadUrlFields } = AttachmentCreateUploadUrlResult.fields;
const decodePreviousUploadUrl = Schema.decodeUnknownSync(Schema.Struct(previousUploadUrlFields));
const file = new Blob([new Uint8Array(2 * CHUNK + 5)]);

/** A server that holds the bytes it accepted, like the fork's chunk route. */
function chunkServer(script: ReadonlyArray<"ok" | "transport-error" | number> = []) {
  let held = 0;
  const steps = [...script];
  const offsets: number[] = [];
  const progress: number[] = [];
  const send: SendUploadBody = async (url, body, onLoaded) => {
    const offset = Number(new URL(url).searchParams.get("offset"));
    offsets.push(offset);
    const step = steps.shift();
    if (step === "transport-error") throw new Error("Upload failed");
    if (typeof step === "number") return { status: step, body: "" };
    onLoaded(body.size / 2);
    onLoaded(body.size);
    if (offset !== held) return { status: 409, body: JSON.stringify({ offset: held }) };
    held += body.size;
    return { status: held === file.size ? 204 : 202, body: "" } satisfies UploadResponse;
  };
  const upload = (chunked = true) =>
    sendAttachmentUpload({
      url: "https://box.test/api/attachments/upload/token",
      file,
      chunked,
      signal: new AbortController().signal,
      send,
      onProgress: (value) => progress.push(value),
      rejected: (status) => new Error(`rejected ${status}`),
    });
  return { upload, offsets, progress, held: () => held };
}

describe("sendAttachmentUpload", () => {
  it("reads the chunk flag without breaking clients or servers that predate it", () => {
    const previous = {
      relativeUrl: "/api/attachments/upload/token.sig",
      expiresAt: 1,
      attachmentId: "attachment",
    };
    const minted = { ...previous, chunked: true as const };
    expect(decodeUploadUrl(minted)).toEqual(minted);
    expect(decodeUploadUrl(previous)).toEqual(previous);
    expect(decodePreviousUploadUrl(minted)).toEqual(previous);
  });

  it("sends a large file in sequential chunks and reports progress across them", async () => {
    const server = chunkServer();
    await server.upload();
    expect(server.offsets).toEqual([0, CHUNK, 2 * CHUNK]);
    expect(server.held()).toBe(file.size);
    expect(server.progress).toEqual([...server.progress].sort((a, b) => a - b));
    expect(server.progress).toContain(CHUNK / 2 / file.size);
    expect(server.progress.at(-1)).toBe(1);
  });

  it("sends the whole file at once to a server without chunk support", async () => {
    const offsets: Array<string | null> = [];
    await sendAttachmentUpload({
      url: "https://box.test/api/attachments/upload/token",
      file,
      chunked: false,
      signal: new AbortController().signal,
      send: async (url, body) => {
        offsets.push(new URL(url).searchParams.get("offset"));
        expect(body.size).toBe(file.size);
        return { status: 204, body: "" };
      },
      onProgress: () => {},
      rejected: (status) => new Error(`rejected ${status}`),
    });
    expect(offsets).toEqual([null]);
  });

  it("retries a failed chunk and resumes from the offset the server holds", async () => {
    // The second chunk fails in transport, then with a 502, then lands.
    const server = chunkServer(["ok", "transport-error", 502]);
    await server.upload();
    expect(server.offsets).toEqual([0, CHUNK, CHUNK, CHUNK, 2 * CHUNK]);
    expect(server.held()).toBe(file.size);
  });

  it("gives up after three failed attempts at one chunk", async () => {
    const server = chunkServer(["transport-error", "transport-error", "transport-error"]);
    await expect(server.upload()).rejects.toThrow("Upload failed");
    expect(server.offsets).toEqual([0, 0, 0]);
  });

  it("fails at once on a rejection that a retry cannot fix", async () => {
    const server = chunkServer([404]);
    await expect(server.upload()).rejects.toThrow("rejected 404");
    expect(server.offsets).toEqual([0]);
  });

  it("skips ahead when a retried chunk had already landed", async () => {
    const offsets: number[] = [];
    let held = 0;
    let lostReply = true;
    await sendAttachmentUpload({
      url: "https://box.test/api/attachments/upload/token?x=1",
      file,
      chunked: true,
      signal: new AbortController().signal,
      send: async (url, body) => {
        const offset = Number(new URL(url).searchParams.get("offset"));
        offsets.push(offset);
        if (offset !== held) return { status: 409, body: JSON.stringify({ offset: held }) };
        held += body.size;
        if (offset === 0 && lostReply) {
          lostReply = false;
          throw new Error("Upload timed out");
        }
        return { status: 202, body: "" };
      },
      onProgress: () => {},
      rejected: (status) => new Error(`rejected ${status}`),
    });
    expect(offsets).toEqual([0, 0, CHUNK, 2 * CHUNK]);
    expect(held).toBe(file.size);
  });
});
