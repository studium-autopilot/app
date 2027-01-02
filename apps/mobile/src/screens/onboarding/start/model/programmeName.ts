/** "B.Sc. Economics" as what it is called and what it leads to; a name without a degree before it stands whole. */
export function splitName(title: string): { name: string; degree: string | null } {
  const match = /^((?:B|M)\.\s?[A-Z][\w.]*\.?|Staatsexamen|Lehramt)\s+(.+)$/.exec(title);
  return match?.[1] && match[2] ? { name: match[2], degree: match[1] } : { name: title, degree: null };
}
