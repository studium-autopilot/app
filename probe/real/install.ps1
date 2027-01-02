# The real widget program, compiled as scripts/csharp.mjs does, in a registered package; no metadata file, no package-level entry.
param([string]$Probe, [string]$Source = "src2", [string]$Manifest = "$Probe\real\package\AppxManifest.xml")
$d = 'C:\real'; New-Item -ItemType Directory -Force "$d\app" | Out-Null
if (-not (Test-Path "$d\app\Microsoft.Windows.Widgets.dll")) { Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.windowsappsdk.widgets/2.7.2/microsoft.windowsappsdk.widgets.2.7.2.nupkg' -OutFile C:\w.zip -UseBasicParsing; & tar.exe -xf C:\w.zip -C "$d\app" --strip-components=3 runtimes-framework/win-x64/native/Microsoft.Windows.Widgets.dll }
Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' } | Stop-Process -Force
if (-not (Test-Path C:\real\Microsoft.Windows.Widgets.winmd)) { & tar.exe -xf C:\w.zip -C C:\real --strip-components=1 metadata/Microsoft.Windows.Widgets.winmd }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\real\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /warnaserror+ "/out:$d\app\widgets.exe" ($refs | % { "/r:$_" }) "$Probe\real\$Source\Program.cs"; "widgets.exe $LASTEXITCODE $((Get-Item "$d\app\widgets.exe").Length) bytes"
& "$n\csc.exe" /nologo /target:winexe "/out:$d\app\app.exe" "$Probe\real\App.cs"; "app.exe $LASTEXITCODE"
Copy-Item "$Probe\real\package\*" $d -Recurse -Force
Copy-Item $Manifest "$d\AppxManifest.xml" -Force; Add-AppxPackage -Register "$d\AppxManifest.xml" -ForceUpdateFromAnyVersion; $p = Get-AppxPackage Probe.Real; "$($p.PackageFullName) $($p.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command "$d\app\app.exe" -Args "write $d\cards.json"; Start-Sleep 2; Get-Content C:\ProgramData\sa-probe\app.log -Tail 2
