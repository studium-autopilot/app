# Round 11: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\self.exe" ($refs | % { "/r:$_" }) "$Probe\store\Self.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\self.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
Add-Type -AssemblyName System.Web.Extensions; $js = New-Object Web.Script.Serialization.JavaScriptSerializer; $js.MaxJsonLength = 9MB; $js.RecursionLimit = 200
# an entry for each half minute from now, its time in the title
function Make($mark) { $o = $js.DeserializeObject([IO.File]::ReadAllText("$Probe\store\self.json")); $t = [DateTime]::UtcNow.AddMinutes(-2)
  foreach ($k in 'next', 'today', 'week', 'learn') { $n = 0; $list = foreach ($e in $o[$k]['entries']) { $at = $t.AddMinutes($n); $n++; $e['at'] = [long]$at.ToString('yyyyMMddHHmm'); if ($e['heading'] -ne $null) { $e['heading'] = "$mark " + $at.ToString('HH:mm') }; foreach ($q in @($e['due'])) { if ($q) { $q['title'] = "$mark " + $at.ToString('HH:mm') } }; if ($e['value']) { $e['value'] = "$mark " + $at.ToString('HH:mm') }; $e }; $o[$k]['entries'] = @($list) }
  [IO.File]::WriteAllText('C:\out\self-now.json', $js.Serialize($o)) }
function Refresh { Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId StudiumAutopilot -Command C:\store\app\widgets.exe -Args 'refresh' }
"start $((Get-Date).ToUniversalTime().ToString('HH:mm:ss')) UTC"; Make 'eins'; Refresh; Start-Sleep 4; Up; Start-Sleep 4; Wheel 190 1000 -6; Start-Sleep 1; Shot '1-pushed'; "1 $((Get-Date).ToUniversalTime().ToString('HH:mm:ss'))"; Wheel 190 1000 30; Start-Sleep 1; Shot '2-top'; Down
Mine; Rename-Item C:\out\self-now.json self-gone.json; while ((Get-Date).Second -gt 8) { Start-Sleep 1 }; Up; Start-Sleep 4; Wheel 190 1000 -6; Start-Sleep 1; Shot '3-minute-later-no-update'; "3 $((Get-Date).ToUniversalTime().ToString('HH:mm:ss'))"; Wheel 190 1000 30; Start-Sleep 1; Shot '4-top'; Down; Rename-Item C:\out\self-gone.json self-now.json
