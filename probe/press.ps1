# Presses the first button whose name matches, in any window on the screen.
param([string]$Name)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$is = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Button)
foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) {
  foreach ($b in $w.FindAll('Descendants', $is)) {
    if ($b.Current.Name -match $Name) { "pressed '$($b.Current.Name)'"; $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); exit 0 } } }
'no such button'; exit 0
