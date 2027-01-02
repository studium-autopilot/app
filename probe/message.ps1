# Answers the main process's message window with a real click: says its text, then presses the named button. "none": says whether one is open.
param([string]$Button, [string]$Shot, [int]$Tries = 30)
. $PSScriptRoot\common.ps1
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $S = [Windows.Automation.TreeScope]
$want = if ($Button -eq 'none') { 'Abbrechen' } else { $Button }
$named = New-Object Windows.Automation.PropertyCondition($A::NameProperty, $want); $isButton = New-Object Windows.Automation.PropertyCondition($A::ClassNameProperty, 'Button')
$both = New-Object Windows.Automation.AndCondition($named, $isButton)
$b = $null
foreach ($i in 1..$Tries) { foreach ($w in $A::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) { if ($w.Current.Name -match 'Studium|Electron|desktop') { $b = $w.FindFirst('Descendants', $both); if ($b) { break } } }; if ($b) { break }; Start-Sleep -Milliseconds 500 }
if (-not $b) { 'no window'; exit }
$walk = [Windows.Automation.TreeWalker]::ControlViewWalker; $d = $b; while (($p = $walk.GetParent($d)) -and $d.Current.ClassName -ne '#32770') { $d = $p }
$texts = $d.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Text))) | % { $_.Current.Name }
"window: $($texts -join ' | ')"
if ($Shot) { Start-Sleep 1; Shot $Shot }
if ($Button -ne 'none') { $r = $b.Current.BoundingRectangle; powershell -NoProfile -ExecutionPolicy Bypass -File $PSScriptRoot\input.ps1 -What click -X ([int]($r.X + $r.Width / 2)) -Y ([int]($r.Y + $r.Height / 2)) }
