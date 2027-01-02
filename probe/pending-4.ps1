# Round 4: the DLL alone (our program without an open board), then our four widgets pinned, with the made-up words in them, for an hour.
param([string]$Out, [string]$Probe)
'x' | Set-Content C:\net\hold; . "$Probe\boardlib.ps1"; Copy-Item "$Probe\net\*.json" C:\net -Force
function Note($t) { Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $t" }
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
if (Board) { Keys 0x5B, 0x57; Start-Sleep 2 }; Copy-Item C:\net\words-0.json "$Probe\real\package\cards.json" -Force
Note 'package installed'; & "$Probe\real\install.ps1" -Probe $Probe -Source debug2 -Manifest "$Probe\real\classes.xml"
$f = (Get-AppxPackage Probe.Real).PackageFamilyName
Note 'DLL alone'; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\real\app\widgets.exe -Args '-Embedding'; Start-Sleep 20; "our program without a board: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' }).Count), DLL loaded: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' } | % { $_.Modules } | ? { $_.ModuleName -eq 'Microsoft.Windows.Widgets.dll' }).Count)"
Note 'pinning'; Clear-Desk; Up; Start-Sleep 3; foreach ($page in 1, 2, 3, 4) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 3; Shot '1-pinned'; Wheel 190 900 -8; Start-Sleep 2; Shot '2-below'; Wheel 190 900 20; (Names (Board)) -match 'Quarz|Nebel|Mondgurke' | Select-Object -First 8
'x' | Set-Content C:\net\ours; Note 'ours pinned'; Remove-Item C:\net\hold
'== the typeface beside the estimate'; $g = [Drawing.Graphics]::FromImage((New-Object Drawing.Bitmap 10, 10)); $g.PageUnit = 'Pixel'
Add-Type -AssemblyName PresentationCore, WindowsBase
foreach ($w in 'Methoden', 'Vorlesung', 'Brechtbau', 'inoffiziell', 'Strategy', 'Mikro II', 'abschluss', 'Mathe', 'HS 21', 'Fällt aus') { $line = "  $w"; foreach ($weight in 400, 600, 700) { $t = New-Object Windows.Media.Typeface((New-Object Windows.Media.FontFamily 'Segoe UI Variable Text'), [Windows.FontStyles]::Normal, [Windows.FontWeight]::FromOpenTypeWeight($weight), [Windows.FontStretches]::Normal); $line += ' ' + [Math]::Round((New-Object Windows.Media.FormattedText($w, [Globalization.CultureInfo]::InvariantCulture, 'LeftToRight', $t, 10, [Windows.Media.Brushes]::Black)).WidthIncludingTrailingWhitespace, 1) }; $line }
'== seen so far'; Get-Content C:\net\drive.log -Tail 5; Get-Content C:\net\marks.txt

'== how the app reads the board version'; (& reg.exe query 'HKCU\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages') -match 'WebExperience|WidgetsPlatform'
'== the runtime package: who offers the inner classes'; $r = Get-AppxPackage *WidgetsPlatformRuntime*; Get-ChildItem $r.InstallLocation -Recurse -File | % { "  $($_.FullName.Substring($r.InstallLocation.Length)) $($_.Length)" } | Select-Object -First 40; Copy-Item "$($r.InstallLocation)\AppxManifest.xml" "$Out\runtime-manifest.xml"
Copy-Item "$((Get-AppxPackage *WebExperience*).InstallLocation)\AppxManifest.xml" "$Out\board-manifest.xml"
