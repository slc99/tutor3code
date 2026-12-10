import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as SecureRandom from "effect/crypto/SecureRandom";

import { resolveAttachmentRelativePath } from "../attachmentPaths.ts";
import { CHUNKED_UPLOAD_SUFFIX, resolveAttachmentPathById } from "../attachmentStore.ts";
import * as ServerConfig from "../config.ts";
import { type AttachmentUploadClaims, storeAttachmentUpload } from "./AttachmentUpload.ts";

/** Twice the web client's 4 MiB chunk; bounds what one request holds in memory. */
const MAX_CHUNK_BYTES = 8 * 1024 * 1024;

/** Offset checks and appends must not interleave, or a retried chunk could land twice. */
const appendLock = Semaphore.makeUnsafe(1);

export interface AttachmentChunkResult {
  readonly status: number;
  /** Bytes the server holds after this request; the client resumes from here. */
  readonly offset?: number;
  readonly error?: string;
}

/**
 * Fork: appends one chunk of a signed upload. Chunks must arrive in order; one at any other
 * offset is refused with 409 and the offset to resume from. The last byte publishes the file
 * through `storeAttachmentUpload`, so its size check and publishing rules apply unchanged.
 */
export const storeAttachmentUploadChunk = Effect.fn("AttachmentUpload.storeChunk")(function* <E>(
  claims: AttachmentUploadClaims,
  rawOffset: string,
  body: Stream.Stream<Uint8Array, E>,
) {
  const offset = /^\d{1,15}$/.test(rawOffset) ? Number(rawOffset) : -1;
  if (offset < 0 || offset >= claims.sizeBytes) {
    return { status: 400, error: "Invalid chunk offset." } satisfies AttachmentChunkResult;
  }
  const limit = Math.min(MAX_CHUNK_BYTES, claims.sizeBytes - offset);
  let received = 0;
  const parts = yield* Stream.runCollect(
    body.pipe(
      Stream.takeWhile((part) => {
        received += part.byteLength;
        return received <= limit;
      }),
    ),
  ).pipe(Effect.option);
  if (parts._tag === "None") {
    return { status: 400, error: "Chunk body could not be read." } satisfies AttachmentChunkResult;
  }
  if (received > limit) {
    return {
      status: 413,
      error: `Chunk exceeds ${limit} bytes.`,
    } satisfies AttachmentChunkResult;
  }
  if (received === 0) {
    return { status: 400, error: "Chunk is empty." } satisfies AttachmentChunkResult;
  }
  const chunk = new Uint8Array(received);
  let position = 0;
  for (const part of parts.value) {
    chunk.set(part, position);
    position += part.byteLength;
  }

  const config = yield* ServerConfig.ServerConfig;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const partialPath = resolveAttachmentRelativePath({
    attachmentsDir: config.attachmentsDir,
    relativePath: `${claims.attachmentId}${CHUNKED_UPLOAD_SUFFIX}`,
  });
  const assembledPath = resolveAttachmentRelativePath({
    attachmentsDir: config.attachmentsDir,
    relativePath: `${claims.attachmentId}.${yield* (yield* SecureRandom.SecureRandom).uuidV4()}.part`,
  });
  if (!partialPath || !assembledPath) {
    return { status: 500, error: "Failed to resolve attachment path." };
  }

  return yield* Effect.gen(function* () {
    const appended = yield* appendLock.withPermits(1)(
      Effect.gen(function* () {
        const held = yield* fileSystem.stat(partialPath).pipe(
          Effect.map((info) => Number(info.size)),
          // With no partial, a published file means a retry of the last chunk.
          Effect.orElseSucceed(() =>
            resolveAttachmentPathById({
              attachmentsDir: config.attachmentsDir,
              attachmentId: claims.attachmentId,
            })
              ? claims.sizeBytes
              : 0,
          ),
        );
        if (offset !== held) return { held, complete: false, contiguous: false };
        yield* fileSystem.makeDirectory(path.dirname(partialPath), { recursive: true });
        yield* fileSystem.writeFile(partialPath, chunk, { flag: offset === 0 ? "w" : "a" });
        const total = offset + chunk.byteLength;
        const complete = total === claims.sizeBytes;
        // Moving it out under the lock keeps a late retry from appending to a finished file.
        if (complete) yield* fileSystem.rename(partialPath, assembledPath);
        return { held: total, complete, contiguous: true };
      }),
    );
    if (!appended.contiguous) {
      return {
        status: 409,
        offset: appended.held,
        error: `Expected the chunk at offset ${appended.held}.`,
      } satisfies AttachmentChunkResult;
    }
    if (!appended.complete) {
      return { status: 202, offset: appended.held } satisfies AttachmentChunkResult;
    }
    const stored = yield* storeAttachmentUpload(
      claims,
      fileSystem.stream(assembledPath).pipe(Stream.orDie),
    );
    return stored.ok
      ? ({ status: 204 } satisfies AttachmentChunkResult)
      : ({ status: stored.status, error: stored.detail } satisfies AttachmentChunkResult);
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logError("Failed to persist attachment upload chunk.", {
        attachmentId: claims.attachmentId,
        cause,
      }).pipe(
        Effect.as({
          status: 500,
          error: "Failed to persist upload.",
        } satisfies AttachmentChunkResult),
      ),
    ),
    Effect.ensuring(
      fileSystem.remove(assembledPath, { force: true }).pipe(Effect.orElseSucceed(() => undefined)),
    ),
  );
});
