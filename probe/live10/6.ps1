param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; Start-Sleep 15; "UAC $((Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System).EnableLUA)"; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; Start-App; Start-Sleep 5; "share host $(@(Get-Process ShellExperienceHost -ErrorAction SilentlyContinue).Count)"; Tall; Front; Clear-Recv; Press 'neue Unterlagen$' (App); Start-Sleep 4; Shot '1-new'; (Names (App)) -match 'Button'
'--- a whole group'; State 'before'; Press $group (App); Start-Sleep 5; Shot '2-sheet'; State 'sheet'; Sheet
PressSheet 'Probe Empfang'; Start-Sleep 1; State 'picked'; Start-Sleep 5; Shot '3-after'; State 'after 6 s'; Recv
'--- Esc'; Press $group (App); Start-Sleep 4; State 'sheet'; [Windows.Forms.SendKeys]::SendWait('{ESC}'); foreach ($i in 1..4) { Start-Sleep 1; State "$i s after Esc" }; Shot '4-after-esc'
'--- click beside it'; Press $group (App); Start-Sleep 4; State 'sheet'; Shot '5-sheet'; Click 340 1320; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '6-after-click'
'--- click on the desktop'; Press $group (App); Start-Sleep 4; State 'sheet'; Click 1750 300; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '7-after-desktop'; Press '^Ausw' (App); Start-Sleep 2; Shot '8-usable'
