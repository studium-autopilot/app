# Round 12: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\final12.exe" ($refs | % { "/r:$_" }) "$Probe\store\Final.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\final12.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
Copy-Item "$Probe\store\demo.json" $file -Force
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId StudiumAutopilot -Command C:\store\app\widgets.exe -Args 'renew'; Start-Sleep 4
function Away { [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 1 }
Up; Start-Sleep 4; Away; Shot '1-light'; Wheel 190 1000 -6; Away; Start-Sleep 1; Shot '2-light-below'; Wheel 190 1000 30; Start-Sleep 1
'== an entry whose time comes while the board is open'; $json = [IO.File]::ReadAllText($file); $in = [DateTime]::UtcNow.AddMinutes(1).ToString('yyyyMMddHHmm'); $json = $json.Replace('"at": 209901010001', "`"at`": $in"); [IO.File]::WriteAllText($file, $json); "next entry at $in"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId StudiumAutopilot -Command C:\store\app\widgets.exe -Args 'renew'; Start-Sleep 3; Away; Shot '3-before'; while ([DateTime]::UtcNow.ToString('yyyyMMddHHmm') -lt $in) { Start-Sleep 1 }; Start-Sleep 62; Shot '4-after'; "$([DateTime]::UtcNow)"; Down
