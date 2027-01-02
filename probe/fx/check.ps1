# Where must the .winmd lie so that .NET Framework finds Microsoft's types? Three layouts, each registered and asked once.
$ErrorActionPreference = 'Continue'; $k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
& powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\build.ps1" -Out C:\fx\bin; "built $LASTEXITCODE"
foreach ($layout in 'none', 'app', 'root') {
  $d = "C:\fx\$layout"; New-Item -ItemType Directory -Force "$d\app", "$d\Public" | Out-Null; Copy-Item C:\fx\bin\* "$d\app"; python "$PSScriptRoot\..\package.py" $d fx
  $to = @{ app = "$d\app"; root = $d }[$layout]; if ($to) { Copy-Item "$env:TEMP\w\metadata\Microsoft.Windows.Widgets.winmd" $to }
  Add-AppxPackage -Register "$d\AppxManifest.xml"; $p = Get-AppxPackage Probe.Widgets; Remove-Item C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue
  Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command "$d\app\widgets.exe" -Args 'check'
  foreach ($n in 1..10) { Start-Sleep 1; if ((Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue) -match 'widget manager') { break } }
  "== winmd in ${layout}:"; Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue; Remove-AppxPackage $p.PackageFullName }
