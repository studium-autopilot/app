# Round 6: a look while it runs: the typeface, the board's version as the app reads it, the runtime's classes, what Windows recorded.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Note($t) { Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $t" }
Note 'ours pinned since 1798903787 (seen in the picture; the check by name failed)'; 'x' | Set-Content C:\net\hold; 'x' | Set-Content C:\net\ours
'== names in the board'; foreach ($i in 1..3) { $n = @(Names (Board)); if ($n.Count -gt 20) { break }; Keys 0x5B, 0x57; Start-Sleep 5 }; Shot '1-board'; $n | Select-Object -First 90; Remove-Item C:\net\hold
'== the typeface beside the estimate'; $g = [Drawing.Graphics]::FromImage((New-Object Drawing.Bitmap 10, 10)); $g.PageUnit = 'Pixel'
Add-Type -AssemblyName PresentationCore, WindowsBase
foreach ($w in 'Methoden', 'Vorlesung', 'Brechtbau', 'inoffiziell', 'Strategy', 'Mikro II', 'abschluss', 'Mathe', 'HS 21', 'Fällt aus') { $line = "  $w"; foreach ($weight in 400, 600, 700) { $t = New-Object Windows.Media.Typeface((New-Object Windows.Media.FontFamily 'Segoe UI Variable Text'), [Windows.FontStyles]::Normal, [Windows.FontWeight]::FromOpenTypeWeight($weight), [Windows.FontStretches]::Normal); $line += ' ' + [Math]::Round((New-Object Windows.Media.FormattedText($w, [Globalization.CultureInfo]::InvariantCulture, 'LeftToRight', $t, 10, [Windows.Media.Brushes]::Black)).WidthIncludingTrailingWhitespace, 1) }; $line }
'== seen so far'; Get-Content C:\net\drive.log -Tail 5; Get-Content C:\net\marks.txt

'== how the app reads the board version'; (& reg.exe query 'HKCU\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages') -match 'WebExperience|WidgetsPlatform'
'== the runtime package: who offers the inner classes'; $r = Get-AppxPackage *WidgetsPlatformRuntime*; Get-ChildItem $r.InstallLocation -Recurse -File | % { "  $($_.FullName.Substring($r.InstallLocation.Length)) $($_.Length)" } | Select-Object -First 40; Copy-Item "$($r.InstallLocation)\AppxManifest.xml" "$Out\runtime-manifest.xml"
Copy-Item "$((Get-AppxPackage *WebExperience*).InstallLocation)\AppxManifest.xml" "$Out\board-manifest.xml"

'== what Windows recorded to send'; Copy-Item C:\net\connections.tsv, C:\net\marks.txt, C:\net\drive.log $Out -ErrorAction SilentlyContinue; Copy-Item C:\net\drive-*.png $Out -ErrorAction SilentlyContinue
foreach ($x in '', '-wal', '-shm') { $from = "C:\ProgramData\Microsoft\Diagnosis\EventTranscript\EventTranscript.db$x"; try { $r = [IO.File]::Open($from, 'Open', 'Read', 'ReadWrite, Delete'); $w = [IO.File]::Create("$Out\EventTranscript.db$x"); $r.CopyTo($w); $w.Close(); $r.Close() } catch { "$from $_" } }; Get-ChildItem $Out | % { "$($_.Name) $($_.Length)" }
Get-Content C:\ProgramData\sa-probe\real.log -Tail 15 | % { $_.Substring(0, [Math]::Min(300, $_.Length)) }
