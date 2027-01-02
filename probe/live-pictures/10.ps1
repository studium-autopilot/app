# Round 10: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; 'plain' | Set-Content C:\out\delay.txt; Remove-Item C:\out\prov.log -ErrorAction SilentlyContinue; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\ways.exe" ($refs | % { "/r:$_" }) "$Probe\store\Ways.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\ways.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
foreach ($d in 'plain', 'sleep', 'late', 'plain') { Down; Mine; "$d" | Set-Content C:\out\delay.txt; Add-Content C:\out\prov.log "-- delay $d $(Get-Date -Format HH:mm:ss.fff)"; Up; Start-Sleep 7; Wheel 190 1000 -6; Start-Sleep 1; $i++; Shot "$i-d$d"; Wheel 190 1000 30 }; Get-Content C:\out\prov.log
