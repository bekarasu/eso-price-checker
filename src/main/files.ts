import fs from 'fs/promises';
import path from 'path';

/** Writes through a temporary file so a crash never leaves half a file behind. */
export const writeFileAtomic = async (
  filePath: string,
  content: string,
): Promise<void> => {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  await fs.writeFile(temporaryPath, content, 'utf8');
  await fs.rename(temporaryPath, filePath);
};

/** Null when the file is missing or is not valid JSON. */
export const readJson = async <T>(filePath: string): Promise<T | null> => {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
};
