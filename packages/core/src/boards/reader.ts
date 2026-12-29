/** Reads untyped JSON field by field, noting every problem under its path ("blocks[2].fold") instead of throwing. */
import { cleanLine } from "../text";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ID = /^[a-z][a-z0-9-]{0,31}$/;
/** An address: a board leads nowhere, so none sends a student to a false login page. A name with a path counts whatever its ending. */
const ADDRESS =
  /:\/\/|\bwww\.|\b[\w-]+\.(?:de|com|net|org|eu|io|app|dev|info|me|co)\b|\b[\w-]+\.[a-z]{2,}(?::\d+|[/?]\w)/i;

export interface Reader {
  has(key: string): boolean;
  /** Whether nothing was wrong with `key` so far. */
  valid(key: string): boolean;
  problem(key: string, text: string): void;
  only(keys: readonly string[]): void;
  id(key: string): string;
  text(key: string, max: number): string;
  texts(key: string, max: number, min: number, length: number): string[];
  positive(key: string): number;
  oneOf<T extends string>(key: string, values: readonly T[]): T;
  child(key: string): Reader;
  list(key: string, max: number, min: number): Reader[];
}

export function problemsOf(value: unknown): { reader: Reader; problems: string[] } {
  const problems: string[] = [];
  return { reader: readerOf(value, "", problems), problems };
}

function readerOf(value: unknown, path: string, problems: string[]): Reader {
  const source = isObject(value) ? value : {};
  const at = (key: string) => (path ? `${path}.${key}` : key);
  const failed = new Set<string>();
  const problem = (key: string, text: string) => {
    failed.add(key);
    problems.push(`${at(key)} ${text}`);
  };
  if (!isObject(value)) problems.push(`${path || "board"} must be an object`);
  const line = (raw: unknown, key: string, max: number): string => {
    const text = typeof raw === "string" ? cleanLine(raw) : "";
    if (!text) problem(key, `must be a text of 1 to ${max} characters`);
    else if (text.length > max) problem(key, `has ${text.length} characters; at most ${max}`);
    else if (ADDRESS.test(text)) problem(key, "contains a web address, which boards can't show");
    return text;
  };
  const array = (key: string, max: number, min: number): readonly unknown[] => {
    const list = source[key] ?? (min === 0 ? [] : undefined);
    if (!Array.isArray(list)) {
      problem(key, "must be a list");
      return [];
    }
    if (list.length < min || list.length > max) problem(key, `has ${list.length} items; ${min} to ${max} are possible`);
    return list.slice(0, max);
  };
  return {
    has: (key) => source[key] !== undefined && source[key] !== null,
    valid: (key) => !failed.has(key),
    problem,
    only(keys) {
      const unknown = Object.keys(source).filter((key) => !keys.includes(key));
      if (unknown.length)
        problems.push(`${path || "board"} has unknown ${unknown.join(", ")}; it takes ${keys.join(", ")}`);
    },
    id(key) {
      const id = source[key];
      // An id is looked up in an entry's values, where every object has a "constructor".
      if (typeof id === "string" && ID.test(id) && !(id in {})) return id;
      problem(
        key,
        "must be an id of a-z, 0-9 and -, starting with a letter, at most 32 characters, and no name JavaScript objects have",
      );
      return "";
    },
    text: (key, max) => line(source[key], key, max),
    texts: (key, max, min, length) => {
      const texts = array(key, max, min).map((raw) => line(raw, key, length));
      if (new Set(texts).size !== texts.length) problem(key, "has the same text twice");
      return texts;
    },
    positive(key) {
      const number = source[key];
      if (typeof number === "number" && Number.isFinite(number) && number > 0 && number <= 1e9) return number;
      problem(key, "must be a number above 0");
      return 1;
    },
    oneOf(key, values) {
      const found = values.find((candidate) => candidate === source[key]);
      if (found === undefined) problem(key, `must be one of: ${values.join(", ")}`);
      return found ?? values[0]!;
    },
    child: (key) => readerOf(source[key], at(key), problems),
    list: (key, max, min) => array(key, max, min).map((item, i) => readerOf(item, `${at(key)}[${i}]`, problems)),
  };
}
