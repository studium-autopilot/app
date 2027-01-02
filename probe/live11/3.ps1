param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; App-Again; Clear-Desk; $esc = { Away }; function Put($x, $y, $w, $h) { [void][Probe.Move]::SetWindowPos((AppWin).MainWindowHandle, [IntPtr]::Zero, $x, $y, $w, $h, 0x40); Start-Sleep 3 }
function Share-At($label) { "--- $label"; Clear-Recv; Front; Share-It; Start-Sleep 5; State 'open'; Front-Is; Shot ($label -replace '\W+', '-'); PressSheet 'Probe Empfang'; Start-Sleep 4; State 'after'; Recv; Explorers }
To-New; Put 700 300 1 1; Share-At 'smallest size'; To-New; Put 700 820 1 1; Share-At 'smallest at the bottom edge'; To-New; Put 1300 20 1300 1340; Share-At 'half off to the right'; To-New; Put -700 20 1300 1340; Share-At 'half off to the left'
To-New; [void][Probe.Move]::ShowWindow((AppWin).MainWindowHandle, 3); Start-Sleep 3; Share-At 'maximised'; [void][Probe.Move]::ShowWindow((AppWin).MainWindowHandle, 9); Start-Sleep 2
'--- minimised while open'; To-New; Share-It; Start-Sleep 5; State 'open'; [void][Probe.Move]::ShowWindow((AppWin).MainWindowHandle, 6); Start-Sleep 3; State 'minimised'; Shot 'minimised'; & $esc; Start-Sleep 2; State 'after Esc'; [void][Probe.Move]::ShowWindow((AppWin).MainWindowHandle, 9); Start-Sleep 2; Alive
'--- app closed while open'; To-New; Share-It; Start-Sleep 5; State 'open'; [void](AppWin).CloseMainWindow(); foreach ($i in 2, 4) { Start-Sleep $i; State "+$i s" }; Shot 'closed'
