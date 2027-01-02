# Answers the main process's message window with a real click: says its text, then presses the named button. "none": says whether one is open.
param([string]$Button, [string]$Shot, [int]$Tries = 30)
. $PSScriptRoot\common.ps1
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type 'using System; using System.Runtime.InteropServices; public static class W { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t); }'
$h = [IntPtr]::Zero
foreach ($i in 1..$Tries) { $h = [W]::FindWindow('#32770', 'Studium Autopilot'); if ($h -ne [IntPtr]::Zero) { break }; Start-Sleep -Milliseconds 500 }
if ($h -eq [IntPtr]::Zero) { 'no window'; exit }
Start-Sleep -Milliseconds 700
$all = [Windows.Automation.AutomationElement]::FromHandle($h).FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)
"window: $(($all | % { $_.Current.Name } | ? { $_ } | Select-Object -Unique) -join ' | ')"
if ($Shot) { Shot $Shot }
$b = $all | ? { $_.Current.Name -eq $Button } | Select-Object -First 1
if ($b) { $r = $b.Current.BoundingRectangle; powershell -NoProfile -ExecutionPolicy Bypass -File $PSScriptRoot\input.ps1 -What click -X ([int]($r.X + $r.Width / 2)) -Y ([int]($r.Y + $r.Height / 2)) } elseif ($Button -ne 'none') { "no button $Button" }
