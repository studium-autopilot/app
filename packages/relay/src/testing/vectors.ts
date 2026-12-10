/**
 * Published test vectors, as the RFCs print them: HMAC-SHA-256 from RFC 4231 §4.2-4.8, HKDF-SHA-256 from RFC 5869 A.1-A.3, and
 * AES-256-GCM test case 16 of McGrew and Viega, "The Galois/Counter Mode of Operation" (with associated data), which NIST's
 * GCM validation lists too.
 */
import { counting, fromHex } from "./platforms";

const text = (value: string) => new TextEncoder().encode(value);
const repeat = (byte: number, count: number) => new Uint8Array(count).fill(byte);

export interface HmacVector {
  name: string;
  key: Uint8Array;
  data: Uint8Array;
  /** Test case 5 compares only the first 128 bits. */
  mac: string;
}

export const RFC4231: readonly HmacVector[] = [
  { name: "4231 case 1", key: repeat(0x0b, 20), data: text("Hi There"), mac: "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7" },
  { name: "4231 case 2", key: text("Jefe"), data: text("what do ya want for nothing?"), mac: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843" },
  { name: "4231 case 3", key: repeat(0xaa, 20), data: repeat(0xdd, 50), mac: "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe" },
  { name: "4231 case 4", key: counting(1, 25), data: repeat(0xcd, 50), mac: "82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b" },
  { name: "4231 case 5", key: repeat(0x0c, 20), data: text("Test With Truncation"), mac: "a3b6167473100ee06e0c796c2955552b" },
  {
    name: "4231 case 6",
    key: repeat(0xaa, 131),
    data: text("Test Using Larger Than Block-Size Key - Hash Key First"),
    mac: "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
  },
  {
    name: "4231 case 7",
    key: repeat(0xaa, 131),
    data: text("This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm."),
    mac: "9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2",
  },
];

export interface HkdfVector {
  name: string;
  ikm: Uint8Array;
  salt: Uint8Array;
  info: Uint8Array;
  length: number;
  prk: string;
  okm: string;
}

export const RFC5869: readonly HkdfVector[] = [
  {
    name: "5869 A.1",
    ikm: repeat(0x0b, 22),
    salt: counting(0x00, 13),
    info: counting(0xf0, 10),
    length: 42,
    prk: "077709362c2e32df0ddc3f0dc47bba6390b6c73bb50f9c3122ec844ad7c2b3e5",
    okm: "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865",
  },
  {
    name: "5869 A.2",
    ikm: counting(0x00, 80),
    salt: counting(0x60, 80),
    info: counting(0xb0, 80),
    length: 82,
    prk: "06a6b88c5853361a06104c9ceb35b45cef760014904671014a193f40c15fc244",
    okm:
      "b11e398dc80327a1c8e7f78c596a49344f012eda2d4efad8a050cc4c19afa97c59045a99cac7827271cb41c65e590e09da3275600c2f09b8367793a9aca3db71" +
      "cc30c58179ec3e87c14c01d5c1f3434f1d87",
  },
  {
    name: "5869 A.3",
    ikm: repeat(0x0b, 22),
    salt: new Uint8Array(0),
    info: new Uint8Array(0),
    length: 42,
    prk: "19ef24a32c717b167f33a91d6f648bdf96596776afdb6377ac434c1c293ccb04",
    okm: "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8",
  },
];

/** AES-256-GCM test case 16: ciphertext and tag as the platform returns them, the tag appended. */
export const GCM_CASE_16 = {
  key: fromHex("feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308"),
  iv: fromHex("cafebabefacedbaddecaf888"),
  plain: fromHex("d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39"),
  aad: fromHex("feedfacedeadbeeffeedfacedeadbeefabaddad2"),
  sealed: "522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662" + "76fc6ece0f4e1768cddf8853bb2d551b",
};
