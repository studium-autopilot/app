/** `hyphen` (ISC): Liang's algorithm and the TeX hyphenation patterns, without types of its own. */
declare module "hyphen/hyphen.js" {
  /** A function that puts `hyphenChar` (a soft hyphen by default) at every hyphenation point of the words in a text. */
  const createHyphenator: (patterns: unknown, options?: { hyphenChar?: string; minWordLength?: number }) => (text: string) => string;
  export default createHyphenator;
}

/** The German patterns in the 1996 orthography (CTAN's hyph-utf8, hyph-de-1996), as `hyphen` stores them. */
declare module "hyphen/patterns/de-1996.js" {
  const patterns: unknown;
  export default patterns;
}
