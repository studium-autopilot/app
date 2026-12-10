/** Code-unit order for sorting ids, dates and keys: the same on every engine (`localeCompare` follows the device's collation). */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
