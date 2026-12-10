import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import { readCbor } from "./cbor";
import { ATTRIBUTE, parseCertificate, pemsToDer } from "./certificate";
import { booleanOf, children, contextNumber, contextTag, DerError, oidOf, rawSignature, readTlv, readWhole, serialHex, smallInt, TAG, timeOf } from "./der";
import sony from "./fixtures/android/sony-xperia10-iii_sdk33_TEE_EC.pem?raw";
import tokay from "./fixtures/android/tokay_sdk37_TEE_MLDSA_RKP.pem?raw";
import { cbor, certificate, newKey, seq, tlv } from "./testing";

const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

describe("DER", () => {
  it("reads a signature's r and s, a leading zero before a high byte included, padded to the curve", () => {
    const high = new Uint8Array(32).fill(0x80);
    const short = Uint8Array.of(0x01, 0x02);
    const signature = tlv(0x30, tlv(0x02, Uint8Array.of(0, ...high)), tlv(0x02, short));
    const raw = rawSignature(signature, 32);
    expect(raw.subarray(0, 32)).toEqual(high);
    expect(raw.subarray(62)).toEqual(short);
    expect(raw.subarray(32, 62).every((byte) => byte === 0)).toBe(true);
  });

  it("refuses a negative, padded or too long integer in a signature", () => {
    const sig = (r: Uint8Array) => tlv(0x30, tlv(0x02, r), tlv(0x02, Uint8Array.of(1)));
    expect(() => rawSignature(sig(Uint8Array.of(0x80)), 32)).toThrow(DerError);
    expect(() => rawSignature(sig(Uint8Array.of(0, 0x01)), 32)).toThrow(DerError);
    expect(() => rawSignature(sig(new Uint8Array(33).fill(1)), 32)).toThrow(DerError);
  });

  it("refuses lengths in a longer form than needed, past the end, and bytes after the value", () => {
    expect(() => readTlv(Uint8Array.of(0x04, 0x81, 0x01, 0xaa))).toThrow(DerError);
    expect(() => readTlv(Uint8Array.of(0x04, 0x05, 0xaa))).toThrow(DerError);
    expect(() => readWhole(Uint8Array.of(0x04, 0x01, 0xaa, 0x00))).toThrow(DerError);
    expect(readTlv(Uint8Array.of(0x04, 0x01, 0xaa)).value).toEqual(Uint8Array.of(0xaa));
  });

  it("reads OIDs and both time forms", () => {
    expect(oidOf(readTlv(tlv(0x06, Uint8Array.of(0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x08, 0x02))))).toBe("1.2.840.113635.100.8.2");
    const text = (s: string) => new TextEncoder().encode(s);
    expect(timeOf(readTlv(tlv(0x17, text("260420181312Z"))))).toBe(Date.UTC(2026, 3, 20, 18, 13, 12));
    expect(timeOf(readTlv(tlv(0x18, text("20450315000000Z"))))).toBe(Date.UTC(2045, 2, 15));
    expect(() => timeOf(readTlv(tlv(0x17, text("260231000000Z"))))).toThrow(DerError);
  });

  it("refuses an OID subidentifier with a leading 0x80, which names the same OID a second way", () => {
    expect(() => oidOf(readTlv(tlv(0x06, Uint8Array.of(0x2a, 0x80, 0x86, 0x48))))).toThrow(DerError);
    expect(() => oidOf(readTlv(tlv(0x06, Uint8Array.of(0x80, 0x2a))))).toThrow(DerError);
    expect(oidOf(readTlv(tlv(0x06, Uint8Array.of(0x2a, 0x86, 0x48))))).toBe("1.2.840");
  });
});

describe("DER for Android key attestation", () => {
  it("reads high tag numbers as contextTag names them, and refuses a high form for a low number, a leading zero group or 4 octets", () => {
    // [704] EXPLICIT, as KeyMint writes rootOfTrust: BF 85 40.
    const rootOfTrust = readTlv(Uint8Array.of(0xbf, 0x85, 0x40, 0x02, 0x05, 0x00));
    expect([rootOfTrust.tag, contextNumber(rootOfTrust.tag), rootOfTrust.value]).toEqual([contextTag(704), 704, Uint8Array.of(0x05, 0x00)]);
    expect(readTlv(Uint8Array.of(0xbf, 0x1f, 0x00)).tag).toBe(contextTag(31));
    expect([contextNumber(contextTag(3)), contextNumber(TAG.sequence), contextNumber(TAG.integer)]).toEqual([3, null, null]);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x1e, 0x00))).toThrow(DerError);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x80, 0x1f, 0x00))).toThrow(DerError);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x81, 0x80, 0x80, 0x01, 0x00))).toThrow(DerError);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x85))).toThrow(DerError);
    // The length after a high tag, in its long form too.
    expect(readTlv(Uint8Array.of(0xbf, 0x85, 0x40, 0x81, 0x80, ...new Uint8Array(128))).value.length).toBe(128);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x85, 0x40, 0x81, 0x05, ...new Uint8Array(5)))).toThrow(DerError);
  });

  it("reads INTEGER and ENUMERATED up to 7 octets, non-negative, and refuses the other tag", () => {
    expect(smallInt(readTlv(tlv(0x02, Uint8Array.of(0x01, 0x90))))).toBe(400);
    expect(smallInt(readTlv(tlv(0x02, Uint8Array.of(0x00, 0x80))))).toBe(128);
    expect(smallInt(readTlv(tlv(0x02, Uint8Array.of(0x01, 0x9c, 0x8f, 0x63, 0x5f, 0x34))))).toBe(0x01_9c_8f_63_5f_34);
    expect(smallInt(readTlv(tlv(0x0a, Uint8Array.of(2))), TAG.enumerated)).toBe(2);
    expect(() => smallInt(readTlv(tlv(0x0a, Uint8Array.of(2))))).toThrow(DerError);
    expect(() => smallInt(readTlv(tlv(0x02, Uint8Array.of(0x80))))).toThrow(DerError);
    expect(() => smallInt(readTlv(tlv(0x02, new Uint8Array())))).toThrow(DerError);
    expect(() => smallInt(readTlv(tlv(0x02, new Uint8Array(8).fill(1))))).toThrow(DerError);
  });

  it("reads a DER BOOLEAN and refuses another octet or length", () => {
    expect([booleanOf(readTlv(tlv(0x01, Uint8Array.of(0xff)))), booleanOf(readTlv(tlv(0x01, Uint8Array.of(0))))]).toEqual([true, false]);
    for (const value of [Uint8Array.of(1), Uint8Array.of(0xff, 0xff), new Uint8Array()]) expect(() => booleanOf(readTlv(tlv(0x01, value)))).toThrow(DerError);
  });

  it("writes a serial as Google's status list keys it: lowercase hex, no leading zeros, never negative", () => {
    expect(serialHex(readTlv(tlv(0x02, Uint8Array.of(0x00, 0xb1, 0x84, 0x0a))))).toBe("b1840a");
    expect(serialHex(readTlv(tlv(0x02, Uint8Array.of(0x01))))).toBe("1");
    expect(serialHex(readTlv(tlv(0x02, Uint8Array.of(0x00))))).toBe("0");
    expect(() => serialHex(readTlv(tlv(0x02, Uint8Array.of(0x80))))).toThrow(DerError);
    expect(() => serialHex(readTlv(tlv(0x02, new Uint8Array(65).fill(1))))).toThrow(DerError);
  });
});

describe("X.509 for Android key attestation", () => {
  const [, attestation, factoryCa, rsaRoot] = pemsToDer(sony).map(parseCertificate);

  it("reads an RSA key, sha256WithRSAEncryption, the serial and the subject's attributes (a factory chain)", async () => {
    expect([factoryCa?.signature, rsaRoot?.signature, rsaRoot?.key.kind]).toEqual([{ kind: "rsa", hash: "SHA-256" }, { kind: "rsa", hash: "SHA-256" }, "rsa"]);
    expect(rsaRoot?.subjectAttributes.get(ATTRIBUTE.serialNumber)).toBe("f92009e853b6b045");
    expect(factoryCa?.subjectAttributes.has(ATTRIBUTE.serialNumber)).toBe(true);
    expect(attestation?.serial).toMatch(/^[1-9a-f][0-9a-f]*$/);
    // RSASSA-PKCS1-v1_5 through the platform, beside ECDSA: the root signs the factory CA, and nothing else verifies.
    const platform = nodePlatform();
    const rsa = (cert = factoryCa!) => platform.crypto.rsaVerify("SHA-256", rsaRoot!.key.spki, cert.signatureValue, cert.tbs);
    expect(await rsa()).toBe(true);
    expect(await rsa({ ...factoryCa!, tbs: Uint8Array.of(...factoryCa!.tbs, 0) })).toBe(false);
    expect(await platform.crypto.rsaVerify("SHA-256", attestation!.key.spki, factoryCa!.signatureValue, factoryCa!.tbs)).toBe(false);
  });

  it("refuses an extension of another shape, and one marked critical it doesn't know; takes basicConstraints marked so", async () => {
    const key = await newKey("P-256");
    const made = (spec: Partial<Parameters<typeof certificate>[0]>) =>
      certificate({ subject: "x", issuer: "x", key, signer: key, notBefore: 0, notAfter: 1e12, ...spec }).then(parseCertificate);
    const oid = tlv(0x06, Uint8Array.of(0x2b, 0x06, 0x01, 0x04, 0x01, 0x01));
    expect((await made({ ca: true })).ca).toBe(true);
    expect((await made({ extensions: [["1.3.6.1.4.1.1", Uint8Array.of(5, 0)]] })).extensions.has("1.3.6.1.4.1.1")).toBe(true);
    await expect(made({ extensions: [["1.3.6.1.4.1.1", Uint8Array.of(5, 0), true]] })).rejects.toThrow("critical extension");
    await expect(made({ rawExtensions: [seq(oid, tlv(0x01, Uint8Array.of(0)), tlv(0x04, Uint8Array.of(5, 0)), tlv(0x04, Uint8Array.of(5, 0)))] })).rejects.toThrow("extension");
    await expect(made({ rawExtensions: [seq(oid)] })).rejects.toThrow();
  });

  it("keeps a leaf key it doesn't know as other, and an EC key's curve and point", () => {
    const [leaf, rkpKey] = pemsToDer(tokay).map(parseCertificate);
    expect(leaf?.key.kind).toBe("other");
    expect(rkpKey?.key.kind).toBe("ec");
    expect(rkpKey?.key.kind === "ec" && [rkpKey.key.curve, rkpKey.key.point.length]).toEqual(["P-256", 65]);
  });

  it("reads several PEM certificates in order and refuses one that isn't base64", () => {
    expect(pemsToDer(sony)).toHaveLength(4);
    expect(() => pemsToDer("-----BEGIN CERTIFICATE-----\n!!!!\n-----END CERTIFICATE-----")).toThrow();
    expect(children(readWhole(pemsToDer(sony)[0]!))).toHaveLength(3);
  });
});

describe("CBOR", () => {
  it("reads maps, arrays, bytes, text and numbers", () => {
    const value = readCbor(cbor({ fmt: "apple-appattest", attStmt: { x5c: [Uint8Array.of(1), Uint8Array.of(2)] }, n: 300 }), decode) as Map<string, unknown>;
    expect(value.get("fmt")).toBe("apple-appattest");
    expect(value.get("n")).toBe(300);
    expect((value.get("attStmt") as Map<string, unknown>).get("x5c")).toEqual([Uint8Array.of(1), Uint8Array.of(2)]);
  });

  it("refuses duplicate keys, a number in a longer form, other types, deep nesting and trailing bytes", () => {
    expect(() => readCbor(Uint8Array.of(0xa2, 0x61, 0x61, 0x01, 0x61, 0x61, 0x02), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0x18, 0x05), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0xf9, 0x00, 0x00), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0x20), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x00), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0x01, 0x01), decode)).toThrow();
    expect(() => readCbor(Uint8Array.of(0x5f, 0xff), decode)).toThrow();
  });
});
