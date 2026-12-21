/** Schema combinators for validating connector agent snapshots. */
import { isIsoDate } from "../time/isoDate";

export type Check = (value: unknown) => (string | number)[] | null;

export const is =
  (test: (value: unknown) => boolean): Check =>
  (value) =>
    test(value) ? null : [];
export const text = is((value) => typeof value === "string");
export const number = is((value) => typeof value === "number" && Number.isFinite(value));
export const flag = is((value) => typeof value === "boolean");
export const yes = is((value) => value === true);
export const date = is(isIsoDate);
export const minute = is(
  (value) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1440,
);
export const instant = is((value) => typeof value === "number" && Number.isInteger(value) && value >= 0);
export const oneOf = (...values: string[]): Check => {
  const allowed = new Set(values);
  return is((value) => typeof value === "string" && allowed.has(value));
};
export const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined ? null : check(value);
export const nullable =
  (check: Check): Check =>
  (value) =>
    value === null ? null : check(value);
export const list =
  (check: Check): Check =>
  (value) => {
    if (!Array.isArray(value)) return [];
    for (let i = 0; i < value.length; i++) {
      const problem = check(value[i]);
      if (problem) return [i, ...problem];
    }
    return null;
  };
export const shape = (fields: Readonly<Record<string, Check>>): Check => {
  const entries = Object.entries(fields);
  return (value) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
    for (const [key, check] of entries) {
      const problem = check((value as Record<string, unknown>)[key]);
      if (problem) return [key, ...problem];
    }
    return null;
  };
};
