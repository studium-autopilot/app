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
$edit = $d.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Edit))) | ? { $_.Current.AutomationId -eq '1152' } | Select-Object -First 1
if (-not $edit) { 'no field'; exit 1 }
$edit.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue($Folder); Start-Sleep 1
if ($Shot) { Shot $Shot }
$buttons = $d.FindAll('Children', (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Button)))
"'$($d.Current.Name)' with $(($buttons | % { $_.Current.Name }) -join ', ')"
$go = $buttons | ? { $_.Current.AutomationId -eq '1' } | Select-Object -First 1
$go.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
