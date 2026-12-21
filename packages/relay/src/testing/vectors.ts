/** Published crypto vectors: RFC 4231 (HMAC-SHA-256), RFC 5869 (HKDF-SHA-256), AES-256-GCM test case 16. */
import { counting, fromHex } from "./platforms";

const text = (value: string) => new TextEncoder().encode(value);
const repeat = (byte: number, count: number) => new Uint8Array(count).fill(byte);

export const RFC4231 = [
  {
    name: "4231 case 2",
    key: text("Jefe"),
    data: text("what do ya want for nothing?"),
    mac: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
  },
  {
    name: "4231 case 6",
    key: repeat(0xaa, 131),
    data: text("Test Using Larger Than Block-Size Key - Hash Key First"),
    mac: "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
  },
] as const;

export const RFC5869 = [
  {
    name: "5869 A.1",
    ikm: repeat(0x0b, 22),
    salt: counting(0x00, 13),
    info: counting(0xf0, 10),
    length: 42,
    okm: "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865",
  },
  {
    name: "5869 A.3",
    ikm: repeat(0x0b, 22),
    salt: new Uint8Array(0),
    info: new Uint8Array(0),
    length: 42,
    okm: "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8",
  },
] as const;

export const GCM_CASE_16 = {
  key: fromHex("feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308"),
  iv: fromHex("cafebabefacedbaddecaf888"),
  plain: fromHex(
    "d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39",
  ),
  aad: fromHex("feedfacedeadbeeffeedfacedeadbeefabaddad2"),
  sealed:
    "522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f66276fc6ece0f4e1768cddf8853bb2d551b",
};
