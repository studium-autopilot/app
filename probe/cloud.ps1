. $PSScriptRoot\common.ps1
fltmc filters | Select-String CldFlt
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath
cmd /c "call `"$vs\VC\Auxiliary\Build\vcvars64.bat`" >nul && cl /nologo /EHsc /std:c++17 /DUNICODE /D_UNICODE probe\cloud.cpp /Fe:out\cloud.exe /Fo:out\cloud.obj"; Check 'cloud provider built' ($LASTEXITCODE -eq 0)
if ($script:failed.Count) { Done }
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
node probe/cloud.mjs 2>&1 | Tee-Object out\cloud.txt; Check 'online-only files' ($LASTEXITCODE -eq 0); Done
