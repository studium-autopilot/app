import { describe, expect, it } from "vitest";
import { artifactTexts, isTextOf, licenceOf, rowParts } from "./android-libraries.mjs";
import { zip } from "./zip-testing.mjs";

const APACHE = "Apache License\nVersion 2.0, January 2004\n\nTERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION\n…";
const MIT = "MIT License\n\nCopyright (c) Someone\n\nPermission is hereby granted, free of charge, to any person …";
const pom = (...licences) => `<project><licenses>${licences.map((name) => `<license><name>${name}</name><url>https://x/${name.length}</url></license>`).join("")}</licenses></project>`;
const file = (name, text, deflate = false) => ({ name, data: Buffer.from(text), deflate });

describe("a module's licence", () => {
  it("reads the POM's licence by the names POMs give it, from a parent when the module's own names none", () => {
    expect(licenceOf("a:b", [pom("The Apache Software License, Version 2.0")])).toEqual({ id: "Apache-2.0", name: "The Apache Software License, Version 2.0", url: "https://x/40" });
    expect(licenceOf("a:b", ["<project/>", pom("The MIT License")]).id).toBe("MIT");
    expect(licenceOf("a:b", [pom("Apache License, Version 2.0", "The Apache Software License, Version 2.0")]).id).toBe("Apache-2.0");
  });

  it("fails on a name it doesn't know, on two licences and on none", () => {
    expect(() => licenceOf("a:b", [pom("GPL")])).toThrow('a:b: licence "GPL" isn\'t in LICENCE_NAMES: add it');
    expect(() => licenceOf("a:b", [pom("MIT", "Apache-2.0")])).toThrow("several licences (MIT, Apache-2.0)");
    expect(() => licenceOf("a:b", ["<project/>"])).toThrow("no licence in its POM");
  });

  it("takes a licence's whole text only, not a line that names it", () => {
    expect(isTextOf("Apache-2.0", APACHE)).toBe(true);
    expect(isTextOf("Apache-2.0", 'Licensed under the Apache License, Version 2.0 (the "License");')).toBe(false);
    expect(isTextOf("MIT", MIT)).toBe(true);
    // Protobuf's text as Google's repackaged jar ships it: BSD's terms without the copyright line they bind.
    const bsd = "Redistribution and use in source and binary forms, with or without modification, are permitted … Neither the name of Google Inc. nor …";
    expect(isTextOf("BSD-3-Clause", bsd)).toBe(false);
    expect(isTextOf("BSD-3-Clause", `Copyright 2008 Google Inc.  All rights reserved.\n\n${bsd}`)).toBe(true);
    expect(isTextOf("MIT", MIT.replace("Copyright (c) Someone", ""))).toBe(false);
    expect(() => isTextOf("Android SDK License", "x")).toThrow("add one to PHRASES");
  });
});

describe("an artifact's texts", () => {
  it("reads its licence files and its NOTICE files, stored and deflated, at any depth", () => {
    const jar = zip([
      file("META-INF/androidx/core/core/LICENSE.txt", APACHE, true),
      file("META-INF/NOTICE.txt", "Apache Commons IO\r\nCopyright 2002-2017 \n"),
      file("okhttp3/internal/publicsuffix/NOTICE", "The Public Suffix List", true),
      file("META-INF/LICENSE.empty", ""),
      file("NOTICE", "  \n"),
      file("a/Licensed.class", "not a licence"),
    ]);
    expect(artifactTexts(jar)).toEqual({
      licences: [{ path: "META-INF/androidx/core/core/LICENSE.txt", text: APACHE }],
      notices: [
        { path: "META-INF/NOTICE.txt", text: "Apache Commons IO\nCopyright 2002-2017" },
        { path: "okhttp3/internal/publicsuffix/NOTICE", text: "The Public Suffix List" },
      ],
    });
  });

  it("splits Google's third_party_licenses.txt into the parts its JSON names", () => {
    const txt = "Animal Sniffer:\n\nMIT text\n\nJ2ObjC:\n\nApache text\n";
    const json = { "Animal Sniffer": { start: 17, length: 9 }, J2ObjC: { start: 36, length: 12 } };
    const aar = zip([file("third_party_licenses.txt", txt), file("third_party_licenses.json", JSON.stringify(json))]);
    expect(artifactTexts(aar).notices).toEqual([
      { path: "third_party_licenses.txt: Animal Sniffer", text: "MIT text" },
      { path: "third_party_licenses.txt: J2ObjC", text: "Apache text" },
    ]);
  });
});

describe("a row's parts", () => {
  it("are the licence, then each notice text once under every path that holds it", () => {
    const notices = [
      { path: "META-INF/NOTICE.txt", text: "Commons" },
      { path: "third_party_licenses.txt: Error Prone", text: APACHE },
      { path: "third_party_licenses.txt: Guava", text: APACHE },
    ];
    expect(rowParts(`${MIT}\r\n`, notices)).toEqual([MIT, "META-INF/NOTICE.txt", "Commons", "third_party_licenses.txt: Error Prone, Guava", APACHE]);
    expect(rowParts(MIT, [])).toEqual([MIT]);
  });
});
