# The Store package of the real app, as dist-store.mjs builds and checks it, and the same with the install check's main.cjs (takes the demo
# switches; a release takes none). Run in the app's checkout. Nothing signed, placeholder identity.
param([string]$Out)
$ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force $Out, "$Out\package" | Out-Null
node apps/desktop/scripts/dist-store.mjs --placeholder-identity 2>&1 | Tee-Object "$Out\release.log"; if ($LASTEXITCODE) { exit 1 }
Copy-Item artifacts\desktop-store\unpacked\AppxManifest.xml "$Out\release-manifest.xml"
$f = 'apps/desktop/scripts/dist-store.mjs'; $s = Get-Content $f -Raw
$s = $s.Replace('"--web", "--release"]', '"--check"]').Replace('kinds.join() !== "release"', 'kinds.join() !== "check"')
[IO.File]::WriteAllText((Resolve-Path $f), $s); git -c user.name=probe -c user.email=probe@example.org commit -qam probe
node apps/desktop/scripts/dist-store.mjs --placeholder-identity 2>&1 | Tee-Object "$Out\check.log"; if ($LASTEXITCODE) { exit 1 }
Remove-Item artifacts\desktop-store\unpacked\AppxBlockMap.xml, 'artifacts\desktop-store\unpacked\`[Content_Types`].xml' -ErrorAction SilentlyContinue
Copy-Item artifacts\desktop-store\unpacked "$Out\package\pkg" -Recurse; Copy-Item (Get-Command node).Source "$Out\package\node.exe"
