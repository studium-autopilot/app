# Store package, round 5: programme, the further steps, the login of the demo.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"; function App { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | ? { $_.Current.Name -match 'Studium Autopilot' } | Select-Object -First 1 }
function Has($p) { [bool](@(Names (App)) -match $p) }
Press '^Studiengang suchen' (App); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('Economics and Business'); Start-Sleep 2; Press "^B\.Sc\. Economics and Busi" (App); Start-Sleep 1; Shot '1'
foreach ($i in 1..7) { if (Has 'Edit .*([Uu]ni-?[Kk]ennung|[Bb]enutzername|[Nn]utzername|ZDV)') { 'login step'; break }
  Press '^Weiter$' (App); Start-Sleep 3; "== after Weiter $i"; (Names (App)) -match 'Text|Edit|Button|Radio|Tab' | Select-Object -Skip 2 -First 14; Shot "step-$i" }
Names (App) | Select-Object -First 30
