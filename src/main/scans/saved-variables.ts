// The two types contain each other.
// eslint-disable-next-line no-use-before-define
export type LuaValue = string | number | boolean | null | LuaTable;
export type LuaTable = Map<string, LuaValue>;

const TOKEN =
  /(?:\s|--[^\n]*)*("(?:[^"\\]|\\[^])*"|-?[\d.][\w.+-]*|[A-Za-z_]\w*|[{}[\]=,;])/y;

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t' };

const unquote = (token: string): string =>
  token
    .slice(1, -1)
    .replace(/\\(\d{1,3}|[^])/g, (_match, code: string) =>
      /^\d/.test(code)
        ? String.fromCharCode(Number(code))
        : ESCAPES[code] ?? code,
    );

/**
 * Reads the tables in a file that the game saved for an add-on, without
 * running any Lua. Numeric keys become text. Throws when the file is cut off,
 * which happens while the game is still writing it.
 */
export const parseSavedVariables = (text: string): LuaTable => {
  const token = new RegExp(TOKEN);
  let current: string | null = null;

  const advance = (): string | null => {
    const previous = current;
    const start = token.lastIndex;
    const match = token.exec(text);
    if (match === null && text.slice(start).trim() !== '') {
      throw new Error(`Unexpected text at position ${start}`);
    }
    if (match === null) token.lastIndex = text.length;
    current = match?.[1] ?? null;
    return previous;
  };

  const expect = (symbol: string): void => {
    if (advance() !== symbol) throw new Error(`Expected ${symbol}`);
  };

  const readValue = (): LuaValue => {
    const value = advance();
    if (value === '{') {
      const table: LuaTable = new Map();
      let position = 1;
      while (current !== '}') {
        if (current === null) throw new Error('The file ends inside a table');
        if (current === '[') {
          advance();
          const key = String(readValue());
          expect(']');
          expect('=');
          table.set(key, readValue());
        } else {
          table.set(String(position), readValue());
          position += 1;
        }
        if (current === ',' || current === ';') advance();
      }
      advance();
      return table;
    }
    if (value === 'true' || value === 'false') return value === 'true';
    if (value === 'nil') return null;
    if (value?.startsWith('"')) return unquote(value);
    const number = Number(value);
    if (value === null || Number.isNaN(number)) {
      throw new Error(`Unexpected ${value}`);
    }
    return number;
  };

  const variables: LuaTable = new Map();
  advance();
  while (current !== null) {
    const name = advance() as string;
    expect('=');
    variables.set(name, readValue());
  }
  return variables;
};
