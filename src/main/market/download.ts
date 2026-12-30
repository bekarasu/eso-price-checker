import { strFromU8, unzipSync } from 'fflate';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 60_000;

/** Rejects unless the server sent the file, or says ours is still current. */
export const request = async (
  fetch: Fetch,
  url: string,
  headers: Record<string, string> = {},
): Promise<Response> => {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok && response.status !== 304) {
    throw new Error(`${new URL(url).host} answered HTTP ${response.status}`);
  }
  return response;
};

/** Reads only the wanted text files of a zip archive, by base name. */
export const unzipText = (
  archive: Uint8Array,
  isWanted: (fileName: string) => boolean,
): Map<string, string> => {
  const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
  const files = unzipSync(archive, {
    filter: (file) => isWanted(baseName(file.name)),
  });
  return new Map(
    Object.entries(files).map(([path, data]) => [
      baseName(path),
      strFromU8(data),
    ]),
  );
};
