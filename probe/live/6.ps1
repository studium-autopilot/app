# Round 6: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\again.exe" ($refs | % { "/r:$_" }) "$Probe\store\Again.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\again.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
function Mark($t) { Add-Content C:\out\prov.log "$((Get-Date).ToString('HH:mm:ss.fff')) -- $t" }
Remove-Item C:\out\prov.log -ErrorAction SilentlyContinue
$json = [IO.File]::ReadAllText($file) -replace '"until":\d+', '"until":1999999999000' -replace 'Neu (eins|zwei)', 'Mathe'; [IO.File]::WriteAllText($file, $json); Mark 'opening'
Up; Start-Sleep 7; Shot '1-open'; Mark 'scrolling'; Wheel 190 1000 -6; Start-Sleep 1; Shot '2-scrolled'; Mark 'picture'; foreach ($i in 3, 4, 5) { Start-Sleep 5; Shot "$i-later"; Mark 'picture' }; Get-Content C:\out\prov.log
