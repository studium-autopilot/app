/**
 * What an edit form saves: a form holds copies of what it was opened with, and another device may change the thing while it is
 * open. Only what the student changed in the form is their edit; a field they left alone is saved as it is now, not as it was.
 */

/** `typed` with each field the student left as `opened` taken from `now`; the fields of a group (one choice) go together. */
export function onlyEdited<T extends object>(
  typed: T,
  opened: T,
  now: T,
  groups: readonly (readonly (keyof T)[])[] = [],
): T {
  const fields = new Set([...Object.keys(typed), ...Object.keys(opened), ...Object.keys(now)] as (keyof T)[]);
  const edited = new Set([...fields].filter((field) => typed[field] !== opened[field]));
  for (const group of groups)
    if (group.some((field) => edited.has(field))) for (const field of group) edited.add(field);
  return Object.fromEntries(
    [...fields].flatMap((field) => {
      const value = (edited.has(field) ? typed : now)[field];
      return value === undefined ? [] : [[field, value]];
    }),
  ) as T;
}
