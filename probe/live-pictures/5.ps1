# Round 5: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\logged.exe" ($refs | % { "/r:$_" }) "$Probe\store\Logged.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\logged.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
function Mark($t) { Add-Content C:\out\prov.log "$((Get-Date).ToString('HH:mm:ss.fff')) -- $t" }
$json = [IO.File]::ReadAllText($file); [IO.File]::WriteAllText($file, $json.Replace('"title":"Mathe"', '"title":"Neu eins"')); Mark 'content changed, opening'
Up; Start-Sleep 4; Mark 'scrolling'; Wheel 190 1000 -6; Start-Sleep 3; Shot '1-scrolled'; Start-Sleep 10; Shot '2-later'; Mark 'after 13 s'; Start-Sleep 50; Shot '3-after-a-minute'; Mark 'after a minute'
[IO.File]::WriteAllText($file, $json.Replace('"title":"Mathe"', '"title":"Neu zwei"')); Wheel 190 1000 30; Down; Mark 'again, opening'; Up; Start-Sleep 3; Wheel 190 1000 -6; Start-Sleep 3; Shot '4-second'; Get-Content C:\out\prov.log
