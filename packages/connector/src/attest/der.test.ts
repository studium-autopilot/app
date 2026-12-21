/** Core DER, X.509 and CBOR parser safety for attestation verification. */
import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import { readCbor } from "./cbor";
import { ATTRIBUTE, parseCertificate, pemsToDer } from "./certificate";
import {
  booleanOf,
  contextNumber,
  contextTag,
  DerError,
  oidOf,
  rawSignature,
  readTlv,
  readWhole,
  serialHex,
  smallInt,
  TAG,
  timeOf,
} from "./der";
import sony from "./fixtures/android/sony-xperia10-iii_sdk33_TEE_EC.pem?raw";
import { cbor, certificate, newKey, seq, tlv } from "./testing";

const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

describe("DER and X.509", () => {
  it("parses strict DER primitives and rejects non-canonical or malformed encodings", () => {
    const high = new Uint8Array(32).fill(0x80);
    const raw = rawSignature(tlv(0x30, tlv(0x02, Uint8Array.of(0, ...high)), tlv(0x02, Uint8Array.of(1, 2))), 32);
    expect([raw.subarray(0, 32), raw.subarray(62)]).toEqual([high, Uint8Array.of(1, 2)]);
    expect(() => rawSignature(tlv(0x30, tlv(0x02, Uint8Array.of(0x80)), tlv(0x02, Uint8Array.of(1))), 32)).toThrow(
      DerError,
    );
    expect(() => readTlv(Uint8Array.of(0x04, 0x81, 0x01, 0xaa))).toThrow(DerError);
    expect(() => readWhole(Uint8Array.of(0x04, 0x01, 0xaa, 0x00))).toThrow(DerError);
    expect(oidOf(readTlv(tlv(0x06, Uint8Array.of(0x2a, 0x86, 0x48))))).toBe("1.2.840");
    expect(() => oidOf(readTlv(tlv(0x06, Uint8Array.of(0x2a, 0x80, 0x86, 0x48))))).toThrow(DerError);
    const text = (s: string) => new TextEncoder().encode(s);
    expect(timeOf(readTlv(tlv(0x17, text("260420181312Z"))))).toBe(Date.UTC(2026, 3, 20, 18, 13, 12));
    expect(() => timeOf(readTlv(tlv(0x17, text("260231000000Z"))))).toThrow(DerError);
    const rot = readTlv(Uint8Array.of(0xbf, 0x85, 0x40, 0x02, 0x05, 0x00));
    expect([rot.tag, contextNumber(rot.tag)]).toEqual([contextTag(704), 704]);
    expect(() => readTlv(Uint8Array.of(0xbf, 0x1e, 0x00))).toThrow(DerError);
    expect(smallInt(readTlv(tlv(0x0a, Uint8Array.of(2))), TAG.enumerated)).toBe(2);
    expect(() => smallInt(readTlv(tlv(0x02, Uint8Array.of(0x80))))).toThrow(DerError);
    expect([
      booleanOf(readTlv(tlv(0x01, Uint8Array.of(0xff)))),
      booleanOf(readTlv(tlv(0x01, Uint8Array.of(0)))),
    ]).toEqual([true, false]);
    expect(() => booleanOf(readTlv(tlv(0x01, Uint8Array.of(1))))).toThrow(DerError);
    expect(serialHex(readTlv(tlv(0x02, Uint8Array.of(0x00, 0xb1, 0x84, 0x0a))))).toBe("b1840a");
  });

  it("verifies RSA factory chain signatures and rejects unknown critical extensions", async () => {
    const [, attestation, factoryCa, rsaRoot] = pemsToDer(sony).map(parseCertificate);
    expect(rsaRoot?.subjectAttributes.get(ATTRIBUTE.serialNumber)).toBe("f92009e853b6b045");
    const platform = nodePlatform();
    expect(
      await platform.crypto.rsaVerify("SHA-256", rsaRoot!.key.spki, factoryCa!.signatureValue, factoryCa!.tbs),
    ).toBe(true);
    expect(
      await platform.crypto.rsaVerify("SHA-256", attestation!.key.spki, factoryCa!.signatureValue, factoryCa!.tbs),
    ).toBe(false);
    const key = await newKey("P-256");
    const made = (spec: Partial<Parameters<typeof certificate>[0]>) =>
      certificate({ subject: "x", issuer: "x", key, signer: key, notBefore: 0, notAfter: 1e12, ...spec }).then(
        parseCertificate,
      );
    expect((await made({ ca: true })).ca).toBe(true);
    await expect(made({ extensions: [["1.3.6.1.4.1.1", Uint8Array.of(5, 0), true]] })).rejects.toThrow(
      "critical extension",
    );
    const oid = tlv(0x06, Uint8Array.of(0x2b, 0x06, 0x01, 0x04, 0x01, 0x01));
    await expect(made({ rawExtensions: [seq(oid)] })).rejects.toThrow();
    expect(() => pemsToDer("-----BEGIN CERTIFICATE-----\n!!!!\n-----END CERTIFICATE-----")).toThrow();
  });
});

describe("CBOR", () => {
  it("reads maps/arrays/primitives and rejects duplicate keys, non-canonical ints, deep nesting and trailing bytes", () => {
    const value = readCbor(
      cbor({ fmt: "apple-appattest", attStmt: { x5c: [Uint8Array.of(1)] }, n: 300 }),
      decode,
    ) as Map<string, unknown>;
    expect([value.get("fmt"), value.get("n")]).toEqual(["apple-appattest", 300]);
    for (const bad of [
      Uint8Array.of(0xa2, 0x61, 0x61, 0x01, 0x61, 0x61, 0x02),
      Uint8Array.of(0x18, 0x05),
      Uint8Array.of(0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x00),
      Uint8Array.of(0x01, 0x01),
    ]) {
      expect(() => readCbor(bad, decode)).toThrow();
    }
  });
});
