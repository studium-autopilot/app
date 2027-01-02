# Answers Windows' own folder dialog: types the folder into its field and presses its button. Says what the dialog shows.
param([string]$Folder, [string]$Shot)
. $PSScriptRoot\common.ps1
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $T = [Windows.Automation.Condition]::TrueCondition
$d = $null
foreach ($i in 1..60) {
  foreach ($w in $A::RootElement.FindAll('Children', $T)) {
    if ($w.Current.Name -match 'Ordner f') { $d = $w }
    if (-not $d) { $d = $w.FindAll('Children', $T) | ? { $_.Current.Name -match 'Ordner f' } | Select-Object -First 1 } }
  if ($d) { break }; Start-Sleep -Milliseconds 500 }
if (-not $d) { 'no dialog'; exit 1 }
Start-Sleep 1
# The dialog opens with its field focused, so the folder is typed as a student would.
$keys = [regex]::Replace($Folder, '[+^%~(){}\[\]]', '{$0}')
[Windows.Forms.SendKeys]::SendWait($keys); Start-Sleep 1
if ($Shot) { Shot $Shot }
$buttons = $d.FindAll('Children', (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Button)))
"'$($d.Current.Name)' with $(($buttons | % { $_.Current.Name }) -join ', ')"
if (-not $buttons.Count) { $buttons = $d.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition($A::NameProperty, 'Hierhin verschieben'))) }
$go = $buttons | ? { $_.Current.Name -eq 'Hierhin verschieben' } | Select-Object -First 1
if ($go) { $r = $go.Current.BoundingRectangle; powershell -NoProfile -ExecutionPolicy Bypass -File $PSScriptRoot\input.ps1 -What click -X ([int]($r.X + $r.Width / 2)) -Y ([int]($r.Y + $r.Height / 2)) } else { [Windows.Forms.SendKeys]::SendWait('{ENTER}'); 'Enter' }
