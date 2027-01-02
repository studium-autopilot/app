param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; Clear-Desk; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1; Clear-Recv; Press 'neue Unterlagen$' (App); Start-Sleep 4; Shot '1-new'; Names (App)
'--- one sheet, whole group'; State 'before'; Press '^Alle teilen' (App); Start-Sleep 5; Shot '2-sheet'; State 'sheet'; Sheet
PressSheet 'Probe Empfang'; Start-Sleep 1; State 'picked'; Start-Sleep 5; Shot '3-after'; State 'after 6 s'; Recv
'--- Esc'; Press '^Alle teilen' (App); Start-Sleep 4; State 'sheet'; [Windows.Forms.SendKeys]::SendWait('{ESC}'); foreach ($i in 1..4) { Start-Sleep 1; State "$i s after Esc" }; Shot '4-after-esc'
'--- click beside it'; Press '^Alle teilen' (App); Start-Sleep 4; State 'sheet'; Shot '5-sheet'; Click 420 1060; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '6-after-click'
'--- click on the desktop'; Press '^Alle teilen' (App); Start-Sleep 4; State 'sheet'; Click 1750 300; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '7-after-desktop'; Press '^Ausw' (App); Start-Sleep 2; Shot '8-usable'
