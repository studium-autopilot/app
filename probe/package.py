# The package's folder: manifest, pictures and the entries an app would have written. package.py <folder>
import json, struct, sys, time, zlib, base64, os
to = sys.argv[1]; at = "app\\\\" if len(sys.argv) > 2 else ""; os.makedirs(to + "/assets", exist_ok=True)
def png(w, h, rgb):
    c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + c(b"IDAT", zlib.compress((b"\0" + bytes(rgb) * w) * h)) + c(b"IEND", b"")
open(to + "/assets/logo.png", "wb").write(png(150, 150, (0x27, 0x63, 0xba))); open(to + "/assets/shot.png", "wb").write(png(300, 304, (0xe8, 0xee, 0xf8)))
uri = lambda rgb: "data:image/png;base64," + base64.b64encode(png(4, 4, rgb)).decode()
svg = "data:image/svg+xml;utf8," + "<svg xmlns='http://www.w3.org/2000/svg' width='260' height='60'><rect width='260' height='60' rx='8' fill='rgb(220,232,250)'/><rect width='4' height='60' fill='rgb(39,99,186)'/><text x='14' y='36' font-family='Georgia' font-size='22' fill='rgb(20,30,50)'>Mi 11.11.</text></svg>"
t = lambda text, **k: {"type": "TextBlock", "text": text, **k}
card = lambda body, **k: {"type": "AdaptiveCard", "$schema": "http://adaptivecards.io/schemas/adaptive-card.json", "version": "1.6", "body": body, **k}
now = int(time.time() * 1000); day = 86400000
frist = card([
    {"type": "Container", "backgroundImage": {"url": "${if($host.hostTheme == 'dark', dark, light)}", "fillMode": "Repeat"}, "bleed": True, "items": [t("● ${label}", size="Small", weight="Bolder"), t("${title}", size="Large", weight="Bolder", wrap=True), t("${day}", size="ExtraLarge"), t("${meta}", isSubtle=True)],
     "selectAction": {"type": "Action.Execute", "verb": "open", "data": {"route": "/termine"}}},
    {"type": "Image", "url": svg, "altText": "SVG"}])
link = card([t("Link-Karte", weight="Bolder"), t("${title}"), {"type": "ColumnSet", "columns": [{"type": "Column", "width": "stretch", "backgroundImage": {"url": uri((220, 232, 250)), "fillMode": "Repeat"}, "items": [t(x, size="Small", wrap=True)]} for x in ("Mo 9.", "Di 10.", "Mi 11.", "Do 12.", "Fr 13.")]}],
    selectAction={"type": "Action.OpenUrl", "url": "saprobe:///from-openurl"})
f = {"label": "Nächste Frist", "title": "BWL", "day": "Mi 11.11.", "meta": "morgen · 12:00", "light": uri((253, 236, 226)), "dark": uri((74, 42, 30))}
stale = {**f, "label": "App öffnen", "title": "Seit 7 Tagen nicht aktualisiert", "day": "", "meta": ""}
one = lambda template, entries, until=now + 7 * day: {"template": template, "entries": entries, "until": until, "stale": stale}
widgets = {"Frist": one(frist, [{"from": now - day, "data": f}, {"from": now + day, "data": {**f, "title": "zu früh"}}]), "Link": one(link, [{"from": 0, "data": f}]), "Alt": one(frist, [{"from": 0, "data": f}], now - 1), "Klein": one(link, [{"from": 0, "data": f}])}
json.dump(widgets, open(to + "/entries.json", "w", encoding="utf-8"), ensure_ascii=False)
def definition(id, name, sizes):
    return f'<Definition Id="{id}" DisplayName="{name}" Description="Probe {name}" AllowMultiple="false"><Capabilities>' + "".join(f'<Capability><Size Name="{s}" /></Capability>' for s in sizes) + '</Capabilities><ThemeResources><Icons><Icon Path="assets\\logo.png" /></Icons><Screenshots><Screenshot Path="assets\\shot.png" DisplayAltText="Probe" /></Screenshots><DarkMode /><LightMode /></ThemeResources></Definition>'
classes = '' if len(sys.argv) < 3 else '<Extensions><Extension Category="windows.activatableClass.inProcessServer"><InProcessServer><Path>app\\Microsoft.Windows.Widgets.dll</Path><ActivatableClass ActivatableClassId="Microsoft.Windows.Widgets.Providers.WidgetUpdateRequestOptions" ThreadingModel="both" /><ActivatableClass ActivatableClassId="Microsoft.Windows.Widgets.Providers.WidgetManager" ThreadingModel="both" /></InProcessServer></Extension></Extensions>'
defs = definition("Frist", "Frist Probe", ["medium", "large"]) + definition("Link", "Link Probe", ["medium", "large"]) + definition("Alt", "Alt Probe", ["medium"]) + definition("Klein", "Klein Kontrolle", ["small", "medium"])
open(to + "/AppxManifest.xml", "w", encoding="utf-8").write(f'''<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3" xmlns:com="http://schemas.microsoft.com/appx/manifest/com/windows10" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap uap3 com rescap">
<Identity Name="Probe.Widgets" ProcessorArchitecture="x64" Publisher="CN=Probe" Version="1.0.0.0" />
<Properties><DisplayName>Widget Probe</DisplayName><PublisherDisplayName>Probe</PublisherDisplayName><Logo>assets\\logo.png</Logo></Properties>
<Resources><Resource Language="de-DE" /></Resources>
<Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" /></Dependencies>
<Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
<Applications><Application Id="App" Executable="{at}widgets.exe" EntryPoint="Windows.FullTrustApplication">
<uap:VisualElements BackgroundColor="#2763ba" DisplayName="Widget Probe" Description="Widget Probe" Square150x150Logo="assets\\logo.png" Square44x44Logo="assets\\logo.png" />
<Extensions>
<uap:Extension Category="windows.protocol"><uap:Protocol Name="saprobe" /></uap:Extension>
<com:Extension Category="windows.comServer"><com:ComServer><com:ExeServer Executable="{at}widgets.exe" Arguments="-Embedding" DisplayName="Widgets"><com:Class Id="5C0B7C1E-6E2F-4B0E-9D57-3A1C2E8F4D60" DisplayName="Widgets" /></com:ExeServer></com:ComServer></com:Extension>
<uap3:Extension Category="windows.appExtension"><uap3:AppExtension Name="com.microsoft.windows.widgets" DisplayName="Widget Probe" Id="widgets" PublicFolder="Public"><uap3:Properties><WidgetProvider><ProviderIcons><Icon Path="assets\\logo.png" /></ProviderIcons><Activation><CreateInstance ClassId="5C0B7C1E-6E2F-4B0E-9D57-3A1C2E8F4D60" /></Activation><Definitions>{defs}</Definitions></WidgetProvider></uap3:Properties></uap3:AppExtension></uap3:Extension>
</Extensions></Application></Applications>{classes}</Package>''')
