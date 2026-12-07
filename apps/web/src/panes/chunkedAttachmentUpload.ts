import { ATTACHMENT_UPLOAD_OFFSET_PARAM } from "@t3tools/contracts";

/**
 * Fork: Console reaches T3 through a Vercel function, which refuses request bodies over 4.5 MB
 * before the function runs. 4 MiB chunks keep headroom under that limit.
 */
export const ATTACHMENT_UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
/** One send and two retries per chunk. */
const CHUNK_ATTEMPTS = 3;

export interface UploadResponse {
  readonly status: number;
  readonly body: string;
}

/** Sends one request body; rejects on transport failure, timeout or abort. */
export type SendUploadBody = (
  url: string,
  body: Blob,
  onLoaded: (loadedBytes: number) => void,
) => Promise<UploadResponse>;

const succeeded = (status: number) => status >= 200 && status < 300;

function resumeOffset(response: UploadResponse, size: number): number | null {
  if (response.status !== 409) return null;
  try {
    const offset: unknown = JSON.parse(response.body)?.offset;
    return Number.isSafeInteger(offset) && (offset as number) >= 0 && (offset as number) <= size
      ? (offset as number)
      : null;
  } catch {
    return null;
  }
}

/**
 * Sends a file to a signed upload URL. A server that advertises `chunked` gets files over one
 * chunk as sequential `?offset=` requests; any other server gets the whole file at once, which
 * is what servers without chunk support accept.
 */
export async function sendAttachmentUpload(input: {
  readonly url: string;
  readonly file: Blob;
  readonly chunked: boolean;
  readonly signal: AbortSignal;
  readonly send: SendUploadBody;
  readonly onProgress: (progress: number) => void;
  readonly rejected: (status: number) => Error;
}): Promise<void> {
  const size = input.file.size;
  if (!input.chunked || size <= ATTACHMENT_UPLOAD_CHUNK_BYTES) {
    const response = await input.send(input.url, input.file, (loaded) =>
      input.onProgress(loaded / size),
    );
    if (!succeeded(response.status)) throw input.rejected(response.status);
    return;
  }

  const separator = input.url.includes("?") ? "&" : "?";
  let offset = 0;
  let failures = 0;
  while (offset < size) {
    const start = offset;
    const end = Math.min(start + ATTACHMENT_UPLOAD_CHUNK_BYTES, size);
    let response: UploadResponse;
    try {
      response = await input.send(
        `${input.url}${separator}${ATTACHMENT_UPLOAD_OFFSET_PARAM}=${start}`,
        input.file.slice(start, end),
        (loaded) => input.onProgress((start + loaded) / size),
      );
    } catch (error) {
      if (input.signal.aborted || ++failures >= CHUNK_ATTEMPTS) throw error;
      continue;
    }
    if (succeeded(response.status)) {
      offset = end;
      failures = 0;
      continue;
    }
    // 409 names the offset the server holds, e.g. after a retry of a chunk that already landed.
    const resumeAt = resumeOffset(response, size);
    if (resumeAt !== null && resumeAt > start) {
      offset = resumeAt;
      failures = 0;
      continue;
    }
    const retryable = resumeAt !== null || response.status >= 500;
    if (!retryable || ++failures >= CHUNK_ATTEMPTS) throw input.rejected(response.status);
    offset = resumeAt ?? start;
  }
  input.onProgress(1);
}
