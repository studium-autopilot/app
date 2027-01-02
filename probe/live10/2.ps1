param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; Start-Sleep 10; "UAC $((Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System).EnableLUA), screen $([Disp]::Set(1920, 1440))"; App-Again; Clear-Desk; $esc = { [Windows.Forms.SendKeys]::SendWait('{ESC}') }
'--- 1 Alle teilen'; To-New; Clear-Recv; Share-It; Start-Sleep 5; State 'open'; Front-Is; Shot '1-open'
'--- 2a Esc'; & $esc; foreach ($i in 1, 2) { Start-Sleep 1; State "+$i s" }; Alive
'--- 2b again, a click on the app beside it'; To-New; Share-It; Start-Sleep 5; State 'open'; Shot '2-again'; Click 380 1250; foreach ($i in 1, 2) { Start-Sleep 1; State "+$i s" }; Alive
'--- 2c again, a click on the desktop'; To-New; Share-It; Start-Sleep 5; State 'open'; Click 100 600; foreach ($i in 1, 2) { Start-Sleep 1; State "+$i s" }; Alive
'--- 2d again, picked'; To-New; Share-It; Start-Sleep 5; State 'open'; PressSheet 'Probe Empfang'; Start-Sleep 4; State 'after'; Recv; Alive
'--- 3a a second press while the first is open'; To-New; Share-It; Start-Sleep 5; State 'first'; Click $gx $gy; Start-Sleep 4; State 'pressed on the same place, +4 s'; Shot '3-second'; Front-Is; Click $gx $gy; Start-Sleep 5; State 'pressed once more, +5 s'; Shot '4-third'; Front-Is; & $esc; Start-Sleep 2; State 'after Esc'
'--- 3b two quick presses'; To-New; Share-It; Start-Sleep -Milliseconds 250; Click $gx $gy; foreach ($i in 3, 4, 12) { Start-Sleep $i; State "+$i s" }; Front-Is; Shot '5-quick'; Explorers; & $esc; Start-Sleep 2; State 'after Esc'; Alive; Explorers
