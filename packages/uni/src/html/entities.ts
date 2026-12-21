/**
 * The one entity decoder for text and attribute values. One pass ("&amp;#x2b;" becomes "&#x2b;", not "+"); numeric references
 * map 0x80–0x9F as Windows-1252 like the HTML standard ("&#150;" is "–"); invalid code points become U+FFFD; named references
 * need their ";" and unknown names stay as written.
 */
const char = (codePoint: number): string => String.fromCodePoint(codePoint);

// Invisible and space characters as code points, so the source holds no invisible characters itself.
const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  AMP: "&",
  lt: "<",
  LT: "<",
  gt: ">",
  GT: ">",
  quot: '"',
  QUOT: '"',
  apos: "'",
  nbsp: char(0xa0),
  shy: char(0xad),
  copy: "©",
  reg: "®",
  trade: "™",
  middot: "·",
  times: "×",
  divide: "÷",
  sect: "§",
  para: "¶",
  deg: "°",
  bull: "•",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  lsaquo: "‹",
  rsaquo: "›",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  euro: "€",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  iacute: "í",
  oacute: "ó",
  ograve: "ò",
  ocirc: "ô",
  uacute: "ú",
  ugrave: "ù",
  ucirc: "û",
  ccedil: "ç",
  ntilde: "ñ",
  Eacute: "É",
  oslash: "ø",
  aring: "å",
  thinsp: char(0x2009),
  ensp: char(0x2002),
  emsp: char(0x2003),
  zwnj: char(0x200c),
  zwj: char(0x200d),
  lrm: char(0x200e),
  rlm: char(0x200f),
  colon: ":",
  sol: "/",
  plus: "+",
  equals: "=",
  quest: "?",
  num: "#",
  percnt: "%",
  lpar: "(",
  rpar: ")",
  comma: ",",
  period: ".",
  semi: ";",
  excl: "!",
  dollar: "$",
  ast: "*",
  lowbar: "_",
  grave: "`",
  hyphen: "-",
  dash: "‐",
  Tab: "\t",
  NewLine: "\n",
};

/** 0x80–0x9F as Windows-1252; the five undefined positions keep their C1 code point. */
export const WINDOWS_1252 = [
  0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d, 0x017d,
  0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x9d,
  0x017e, 0x0178,
];
const REPLACEMENT = 0xfffd;

function fromReference(value: number): string {
  if (!(value > 0) || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return char(REPLACEMENT);
  if (value >= 0x80 && value <= 0x9f) return char(WINDOWS_1252[value - 0x80] ?? REPLACEMENT);
  return char(value);
}

const REFERENCE = /&(?:#[xX]([0-9a-fA-F]{1,8});?|#([0-9]{1,9});?|([A-Za-z][A-Za-z0-9]{0,31});)/g;

export function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(
    REFERENCE,
    (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
      if (name !== undefined) return Object.prototype.hasOwnProperty.call(NAMED, name) ? (NAMED[name] ?? whole) : whole;
      return fromReference(hex !== undefined ? parseInt(hex, 16) : parseInt(decimal ?? "", 10));
    },
  );
}
