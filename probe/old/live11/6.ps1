param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; App-Again; "UAC $((Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System).EnableLUA), share host $(@(Get-Process ShellExperienceHost -ErrorAction SilentlyContinue).Count)"; "screen $([Disp]::Set(1920, 1440))"; Get-Process reminders, ctl -ErrorAction SilentlyContinue | Stop-Process -Force; Clear-Desk; Clear-Recv; To-New
'--- a whole group'; State 'before'; Press $group (App); Start-Sleep 6; Shot '2-sheet'; State 'sheet'; Sheet
PressSheet 'Probe Empfang'; Start-Sleep 1; State 'picked'; Start-Sleep 5; Shot '3-after'; State 'after 6 s'; Recv
'--- Esc'; Press $group (App); Start-Sleep 5; State 'sheet'; [Windows.Forms.SendKeys]::SendWait('{ESC}'); foreach ($i in 1..4) { Start-Sleep 1; State "$i s after Esc" }; Shot '4-after-esc'
'--- click beside it'; Press $group (App); Start-Sleep 5; State 'sheet'; Click 340 1320; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '6-after-click'
'--- click on the desktop'; Press $group (App); Start-Sleep 5; State 'sheet'; Click 1750 300; foreach ($i in 1..4) { Start-Sleep 1; State "$i s after the click" }; Shot '7-after-desktop'; Press '^Ausw' (App); Start-Sleep 2; Shot '8-usable'; (Names (App)) -match 'Fertig|Abbrechen|ausgew'
Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force
'--- control: a seen window of my own'; Ctl-Build; $q = (Docs | Select-Object -First 2 | % { "`"$_`"" }) -join ' '; Start-Process C:\t\ctl.exe "1 C:\t\c3.log $q"; Start-Sleep 7; Shot '9-control'; State 'control'; Get-Content C:\t\c3.log; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 3; Get-Content C:\t\c3.log; Get-Process ctl -ErrorAction SilentlyContinue | Stop-Process -Force
