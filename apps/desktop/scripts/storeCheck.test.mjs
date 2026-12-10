import { describe, expect, it } from "vitest";
import { builderConfig } from "./installer.mjs";
import { publisherId } from "./store.mjs";
import { assetProblems, manifestImages, manifestProblems, packedFileProblems } from "./storeCheck.mjs";

const identityName = "12345PhilipWalter.StudiumAutopilot";
const publisher = "CN=1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D";
const identity = { identityName, publisher, publisherDisplayName: "Philip Walter", packageFamilyName: `${identityName}_${publisherId(publisher)}`, storeId: "9N1A2B3C4D5E", reservedName: "Studium Autopilot" };
const expected = { identity, version: "1.0.1", backgroundColor: "#2864bc" };

/** A manifest as electron-builder 26 writes it from its template for `store.mjs`'s configuration. */
const manifest = ({ capabilities = '<rescap:Capability Name="runFullTrust"/>', languages = '<Resource Language="de-DE" />', extensions = "" } = {}) => `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10">
  <Identity Name="${identityName}"
    ProcessorArchitecture="x64"
    Publisher="${publisher}"
    Version="1.0.1.0" />
  <Properties>
    <DisplayName>Studium Autopilot</DisplayName>
    <PublisherDisplayName>Philip Walter</PublisherDisplayName>
    <Description>Skripte, Fristen, Karteikarten</Description>
    <Logo>assets\\StoreLogo.png</Logo>
  </Properties>
  <Resources>
    ${languages}
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Capabilities>
  ${capabilities}
</Capabilities>
  <Applications>
    <Application Id="StudiumAutopilot" Executable="app\\Studium Autopilot.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements
       BackgroundColor="#2864bc"
       DisplayName="Studium Autopilot"
       Square150x150Logo="assets\\Square150x150Logo.png"
       Square44x44Logo="assets\\Square44x44Logo.png"
       Description="Skripte, Fristen, Karteikarten">
        <uap:DefaultTile Wide310x150Logo="assets\\Wide310x150Logo.png" />
      </uap:VisualElements>
      ${extensions}
    </Application>
  </Applications>
</Package>`;

describe("manifestProblems", () => {
  it("passes the manifest store.mjs describes", () => {
    expect(manifestProblems(manifest(), expected)).toEqual([]);
  });

  it("names another identity, version or language", () => {
    expect(manifestProblems(manifest(), { ...expected, version: "1.0.2", identity: { ...identity, publisher: "CN=00000000-0000-0000-0000-000000000000" } })).toEqual([
      expect.stringMatching(/^Identity Publisher/),
      'Identity Version "1.0.1.0", not "1.0.2.0"',
    ]);
    expect(manifestProblems(manifest({ languages: '<Resource Language="en-US" />\n<Resource Language="de-DE" />' }), expected)).toEqual(['Resource languages "en-US,de-DE", not "de-DE"']);
  });

  it("refuses any capability besides runFullTrust, and extensions", () => {
    const more = manifest({ capabilities: '<rescap:Capability Name="runFullTrust"/>\n  <Capability Name="internetClient"/>\n  <DeviceCapability Name="webcam"/>' });
    expect(manifestProblems(more, expected)).toEqual(['capabilities "rescap:runFullTrust,internetClient,webcam", not "rescap:runFullTrust"']);
    const startup = manifest({ extensions: '<Extensions><desktop:Extension Category="windows.startupTask"/></Extensions>' });
    expect(manifestProblems(startup, expected)).toEqual([expect.stringMatching(/Extensions/)]);
  });

  it("finds extensions in any namespace or with attributes, and a capability whose Name isn't its first attribute", () => {
    for (const extensions of ['<uap:Extensions><uap:Extension Category="windows.protocol"/></uap:Extensions>', '<Extensions xmlns:x="urn:x"></Extensions>', "<Extensions/>"]) {
      expect(manifestProblems(manifest({ extensions }), expected), extensions).toEqual([expect.stringMatching(/Extensions/)]);
    }
    const reordered = manifest({ capabilities: '<rescap:Capability Name="runFullTrust"/>\n  <DeviceCapability xmlns="urn:x" Name="webcam"/>' });
    expect(manifestProblems(reordered, expected)).toEqual(['capabilities "rescap:runFullTrust,webcam", not "rescap:runFullTrust"']);
  });

  it("lists the images the manifest names", () => {
    expect(manifestImages(manifest())).toEqual(["assets/Square150x150Logo.png", "assets/Square44x44Logo.png", "assets/StoreLogo.png", "assets/Wide310x150Logo.png"]);
  });
});

describe("assetProblems", () => {
  /** A PNG header of a size; only the header is read. */
  const png = (width, height, seed = 0) => {
    const bytes = Buffer.alloc(33, seed);
    bytes.writeUInt32BE(width, 16);
    bytes.writeUInt32BE(height, 20);
    return bytes;
  };
  const specs = [{ file: "StoreLogo.png", width: 50, height: 50 }, { file: "Wide310x150Logo.png", width: 310, height: 150 }];
  const generated = new Map([["StoreLogo.png", png(50, 50)], ["Wide310x150Logo.png", png(310, 150)]]);
  const named = ["assets/StoreLogo.png", "assets/Wide310x150Logo.png"];

  it("passes exactly the drawn images", () => {
    expect(assetProblems({ packed: new Map(generated), generated, specs, named })).toEqual([]);
  });

  it("refuses electron-builder's sample images, a changed or missing one, a wrong size, and a named image that isn't packed", () => {
    const packed = new Map([["StoreLogo.png", png(50, 50, 7)], ["SampleAppx.150x150.png", png(150, 150)]]);
    expect(assetProblems({ packed, generated, specs: [{ file: "StoreLogo.png", width: 44, height: 44 }], named: [...named, "assets/Square44x44Logo.png"] })).toEqual([
      "assets/StoreLogo.png differs from the one tiles.mjs drew",
      "assets/StoreLogo.png is 50×50, not 44×44",
      "assets/SampleAppx.150x150.png isn't one tiles.mjs drew",
      "assets/Wide310x150Logo.png is missing",
      "the manifest names assets/Wide310x150Logo.png, which isn't packed",
      "the manifest names assets/Square44x44Logo.png, which isn't packed",
    ]);
  });
});

describe("packedFileProblems", () => {
  const patterns = builderConfig({ version: "1.0.1", commit: "abc1234567", icon: "icon.png", include: null, output: "out" }).files;
  const build = ["package.json", "dist/main.cjs", "dist/preload.cjs", "dist/web/index.html", "dist/web/_expo/static/js/web/entry-1a2b.js"];

  it("passes the build's files", () => {
    expect(packedFileProblems(build, patterns)).toEqual([]);
  });

  it("names a file the installer doesn't pack, and a missing part of the build", () => {
    expect(packedFileProblems([...build.slice(1), "dist/main.cjs.map", "dist/zz-probe.txt"], patterns)).toEqual([
      "app.asar holds dist/main.cjs.map, which the installer doesn't pack",
      "app.asar holds dist/zz-probe.txt, which the installer doesn't pack",
      "app.asar lacks package.json",
    ]);
  });
});
