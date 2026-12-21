import { describe, expect, it } from "vitest";
import { base64Ascii, concatBytes } from "../bytes";
import { nodePlatform } from "../testing";
import {
  base64Length,
  CHUNK_FILE_BYTES,
  MAX_CHUNKS,
  MAX_FILE_BYTES,
  MAX_SEALED_FILE_BYTES,
  MIN_SEALED_FILE_BYTES,
  holdsInJson,
  openFile,
  sealFile,
  type FileAbout,
} from "./fileBlob";
import { counting, FILE_KEY, FILE_LINK, FILE_REQUEST, hex, sha256Hex, testFile } from "./testing";

const platform = nodePlatform();
const ascii = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** The blob's pieces as stored: the version byte, then each piece with its 4-byte length. */
function piecesOf(blob: Uint8Array): Uint8Array[] {
  const pieces: Uint8Array[] = [];
  for (let at = 1; at < blob.length;) {
    const end = at + 4 + new DataView(blob.buffer, blob.byteOffset + at, 4).getUint32(0);
    pieces.push(blob.slice(at, end));
    at = end;
  }
  return pieces;
}
const blobOf = (pieces: readonly Uint8Array[]) => concatBytes(Uint8Array.of(1), ...pieces);

/** A piece sealed by hand for `piece` (the layout's own words), for what `sealFile` refuses to make. */
async function pieceOf(piece: string, plain: Uint8Array, key = FILE_KEY): Promise<Uint8Array> {
  const iv = new Uint8Array(12).fill(9);
  const sealed = await platform.crypto.aesGcmEncrypt(
    key,
    iv,
    plain,
    platform.utf8Encode(`studium-autopilot file v1\n${FILE_LINK}\n${FILE_REQUEST}\n${piece}`),
  );
  const out = new Uint8Array(4 + 12 + sealed.length);
  new DataView(out.buffer).setUint32(0, 12 + sealed.length);
  out.set(iv, 4);
  out.set(sealed, 16);
  return out;
}
const aboutJson = (about: FileAbout) => platform.utf8Encode(JSON.stringify(about));

/** Ten bytes in chunks of six: two chunks, the second padded. */
const SMALL = testFile(10);
const sealedSmall = (key = FILE_KEY, randomFrom = 0xa0) =>
  sealFile(counting(randomFrom), key, FILE_LINK, FILE_REQUEST, SMALL.about, SMALL.file, 6);

describe("the sealed file", () => {
  it("golden: version, then each piece as its length, a 12-byte IV and AES-256-GCM with its tag, byte for byte", async () => {
    const blob = await sealedSmall();
    // The description's 73 bytes of JSON, then 6 and 4 bytes of the file as 8 characters of base64 each.
    expect(blob.length).toBe(1 + (4 + 12 + 73 + 16) + 2 * (4 + 12 + 8 + 16));
    expect(hex(blob.subarray(0, 17))).toBe("0100000065a0a1a2a3a4a5a6a7a8a9aaab");
    expect(hex(blob.subarray(106, 122))).toBe("00000024acadaeafb0b1b2b3b4b5b6b7");
    expect(await sha256Hex(blob)).toBe("705d79c6d2bc3df3304386d2627ea594bb3305bcbb323695170447e54628b1cd");
    expect(await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blob)).toEqual({
      kind: "ok",
      about: SMALL.about,
      chunks: [base64Ascii(SMALL.file.subarray(0, 6)), base64Ascii(SMALL.file.subarray(6))],
      length: 16,
    });
  });

  it("golden: the description is its JSON and each chunk its base64, under the place's associated data", async () => {
    const [about, first, last] = piecesOf(await sealedSmall()) as [Uint8Array, Uint8Array, Uint8Array];
    const open = async (piece: Uint8Array, place: string) =>
      ascii(
        (await platform.crypto.aesGcmDecrypt(
          FILE_KEY,
          piece.subarray(4, 16),
          piece.subarray(16),
          platform.utf8Encode(`studium-autopilot file v1\n${FILE_LINK}\n${FILE_REQUEST}\n${place}`),
        )) ?? new Uint8Array(),
      );
    expect(await open(about, "about")).toBe(
      '{"name":"Testfolien 3.pdf","type":"application/pdf","bytes":10,"pages":1}',
    );
    expect(await open(first, "chunk:0:more")).toBe(Buffer.from(SMALL.file.subarray(0, 6)).toString("base64"));
    expect(await open(last, "chunk:1:last")).toBe(Buffer.from(SMALL.file.subarray(6)).toString("base64"));
  });

  it("its chunks join into the file's base64, whatever the chunk size", async () => {
    for (const [length, chunk] of [
      [1, 3],
      [2, 3],
      [3, 3],
      [1_000, 300],
      [1_000, 999],
      [CHUNK_FILE_BYTES + 1, CHUNK_FILE_BYTES],
    ] as const) {
      const { about, file } = testFile(length);
      const opened = await openFile(
        platform,
        FILE_KEY,
        FILE_LINK,
        FILE_REQUEST,
        await sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, about, file, chunk),
      );
      if (opened.kind !== "ok") throw new Error(`${length}/${chunk}: ${opened.kind}`);
      expect(ascii(concatBytes(...opened.chunks)), `${length}/${chunk}`).toBe(Buffer.from(file).toString("base64"));
      expect(opened.length).toBe(base64Length(length));
    }
  });

  it("takes a file of 5 MB within its cap, and seals none larger", async () => {
    const { about, file } = testFile(MAX_FILE_BYTES);
    const blob = await sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, about, file);
    expect(blob.length).toBeLessThanOrEqual(MAX_SEALED_FILE_BYTES);
    expect(piecesOf(blob)).toHaveLength(1 + Math.ceil(MAX_FILE_BYTES / CHUNK_FILE_BYTES));
    const opened = await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blob);
    expect(opened.kind === "ok" && opened.length).toBe(base64Length(MAX_FILE_BYTES));
    const larger = testFile(MAX_FILE_BYTES + 1);
    await expect(sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, larger.about, larger.file)).rejects.toThrow();
    // The most chunks a file may have, of the smallest size: still within the cap.
    const many = testFile(MAX_CHUNKS * 3);
    expect((await sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, many.about, many.file, 3)).length).toBeLessThan(
      MIN_SEALED_FILE_BYTES + MAX_CHUNKS * 40,
    );
    await expect(
      sealFile(
        platform,
        FILE_KEY,
        FILE_LINK,
        FILE_REQUEST,
        testFile(MAX_CHUNKS * 3 + 1).about,
        testFile(MAX_CHUNKS * 3 + 1).file,
        3,
      ),
    ).rejects.toThrow();
  }, 60_000);

  it("seals no description that doesn't fit the file or isn't one", async () => {
    const { about, file } = testFile(9);
    for (const wrong of [
      { ...about, bytes: 10 },
      { ...about, name: " " },
      { ...about, name: "x".repeat(301) },
      { ...about, type: "text/html" },
      { ...about, pages: 0 },
    ]) {
      await expect(
        sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, wrong as FileAbout, file),
        JSON.stringify(wrong),
      ).rejects.toThrow();
    }
    await expect(sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, about, file, 4)).rejects.toThrow();
  });
});

describe("what doesn't open", () => {
  it("another link, request or key", async () => {
    const blob = await sealedSmall();
    expect((await openFile(platform, FILE_KEY, "link-cccccccccccccccccc", FILE_REQUEST, blob)).kind).toBe(
      "undecryptable",
    );
    expect((await openFile(platform, FILE_KEY, FILE_LINK, "file-dddddddddddddddddd", blob)).kind).toBe("undecryptable");
    expect((await openFile(platform, new Uint8Array(32).fill(6), FILE_LINK, FILE_REQUEST, blob)).kind).toBe(
      "undecryptable",
    );
  });

  it("a chunk moved, dropped, repeated or the file cut after one, of a file in three chunks", async () => {
    const { about, file } = testFile(9);
    const [head, a, b, c] = piecesOf(await sealFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, about, file, 3)) as [
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
    ];
    expect((await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf([head, a, b, c]))).kind).toBe("ok");
    const variants: Record<string, Uint8Array[]> = {
      swapped: [head, b, a, c],
      "last first": [head, c, a, b],
      "middle dropped": [head, a, c],
      "last dropped": [head, a, b],
      "first repeated": [head, a, a, b, c],
      "last repeated": [head, a, b, c, c],
      "no chunk": [head],
      "chunks only": [a, b, c],
    };
    for (const [name, pieces] of Object.entries(variants)) {
      expect((await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf(pieces))).kind, name).not.toBe("ok");
    }
    // A chunk of another request of the same link, at the same place: its associated data names its own request.
    const other = piecesOf(await sealFile(platform, FILE_KEY, FILE_LINK, "file-dddddddddddddddddd", about, file, 3));
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf([head, a, other[2] as Uint8Array, c]))).kind,
    ).toBe("undecryptable");
  });

  it("any one bit flipped, a different bit for each byte", async () => {
    const blob = await sealedSmall();
    for (let at = 0; at < blob.length; at++) {
      const changed = blob.slice();
      changed[at] = (changed[at] as number) ^ (1 << (at % 8));
      expect((await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, changed)).kind, `byte ${at}`).not.toBe("ok");
    }
  });

  it("anything after the last chunk, another version byte, a length past the blob", async () => {
    const blob = await sealedSmall();
    // The last chunk was sealed as the last: where anything follows, it is read as one that isn't, and doesn't open.
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, concatBytes(blob, new Uint8Array(4)))).kind,
    ).toBe("undecryptable");
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, concatBytes(blob, piecesOf(blob)[2] as Uint8Array)))
        .kind,
    ).toBe("undecryptable");
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, concatBytes(Uint8Array.of(2), blob.subarray(1))))
        .kind,
    ).toBe("invalid");
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blob.subarray(0, blob.length - 1))).kind,
    ).not.toBe("ok");
    expect(
      (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, new Uint8Array(MIN_SEALED_FILE_BYTES - 1).fill(1)))
        .kind,
    ).toBe("invalid");
  });

  it("chunks whose base64 isn't the size the description says, or isn't whole groups of four", async () => {
    const about = (bytes: number): FileAbout => ({ ...SMALL.about, bytes });
    const text = (value: string) => platform.utf8Encode(value);
    const cases: [string, Uint8Array[]][] = [
      [
        "fewer bytes than said",
        [await pieceOf("about", aboutJson(about(4))), await pieceOf("chunk:0:last", text("AAAA"))],
      ],
      [
        "more bytes than said",
        [await pieceOf("about", aboutJson(about(3))), await pieceOf("chunk:0:last", text("AAAAAAAA"))],
      ],
      [
        "a chunk not of whole groups",
        [
          await pieceOf("about", aboutJson(about(3))),
          await pieceOf("chunk:0:more", text("AA")),
          await pieceOf("chunk:1:last", text("AA")),
        ],
      ],
      [
        "a description that isn't one",
        [
          await pieceOf("about", text('{"name":"x","type":"text/html","bytes":3,"pages":1}')),
          await pieceOf("chunk:0:last", text("AAAA")),
        ],
      ],
      [
        "a description that isn't JSON",
        [await pieceOf("about", text("{")), await pieceOf("chunk:0:last", text("AAAA"))],
      ],
    ];
    for (const [name, pieces] of cases)
      expect((await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf(pieces))).kind, name).toBe("invalid");
    // The same by hand, right: the layout above is the format's.
    const right = [await pieceOf("about", aboutJson(about(3))), await pieceOf("chunk:0:last", text("AAAA"))];
    expect((await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf(right))).kind).toBe("ok");
  });

  it("chunks of the right size with what would break the answer's JSON: a quote, a backslash, a control character, a byte past ASCII", async () => {
    const about = (bytes: number): FileAbout => ({ ...SMALL.about, bytes });
    const opened = async (bytes: number, ...chunks: (string | Uint8Array)[]) => {
      const pieces = [await pieceOf("about", aboutJson(about(bytes)))];
      for (const [i, chunk] of chunks.entries())
        pieces.push(
          await pieceOf(
            `chunk:${i}:${i === chunks.length - 1 ? "last" : "more"}`,
            typeof chunk === "string" ? platform.utf8Encode(chunk) : chunk,
          ),
        );
      return (await openFile(platform, FILE_KEY, FILE_LINK, FILE_REQUEST, blobOf(pieces))).kind;
    };
    const bad: [string, (string | Uint8Array)[]][] = [
      ["a quote, a letter, a line break, a letter", [Uint8Array.of(0x22, 0x41, 0x0a, 0x41)]],
      ["a backslash", ["AA\\A"]],
      ["a tab", ["AA\tA"]],
      ["a NUL", [Uint8Array.of(0x41, 0x00, 0x41, 0x41)]],
      ["a byte past ASCII", [Uint8Array.of(0x41, 0x41, 0xc3, 0xa4)]],
      ["a quote in the second chunk of two", ["AAAA", 'AA"A']],
    ];
    for (const [name, chunks] of bad) expect(await opened(3 * chunks.length, ...chunks), name).toBe("invalid");
    // What a JSON string holds goes on, base64 or not: whether it decodes is the assistant's client's to find, as whether the file opens.
    for (const [bytes, chunk] of [
      [3, "Ab+/"],
      [2, "AAA="],
      [1, "AA=="],
      [3, "~~ }"],
    ] as const)
      expect(await opened(bytes, chunk), chunk).toBe("ok");
  });

  it("holdsInJson finds each byte JSON can't hold raw in every place of a group of four, and nothing else", () => {
    for (let value = 0; value < 256; value++) {
      const raw = value < 0x20 || value === 0x22 || value === 0x5c || value >= 0x80;
      for (let place = 0; place < 8; place++) {
        const buffer = new Uint8Array(9).fill(0x41);
        buffer[place + 1] = value;
        expect(holdsInJson(buffer.slice(1)), `${value} at ${place}`).toBe(!raw);
        expect(holdsInJson(buffer.subarray(1)), `${value} at ${place}, not aligned`).toBe(!raw);
      }
    }
    // Only whole groups: a tail it wouldn't look at is refused.
    expect(holdsInJson(new Uint8Array(6).fill(0x41))).toBe(false);
  });
});

describe("base64Ascii", () => {
  it("is standard base64 with padding, as Node writes it, for every length's remainder", () => {
    for (let length = 0; length < 50; length++) {
      const bytes = Uint8Array.from({ length }, (_, i) => (i * 97 + length * 13) & 0xff);
      expect(ascii(base64Ascii(bytes)), `${length}`).toBe(Buffer.from(bytes).toString("base64"));
    }
  });
});
