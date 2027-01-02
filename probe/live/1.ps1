# Round 1: a fresh Windows 11: does it bring the widget board and the widget runtime up to date by itself?
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "Windows $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR), up $([int]((Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime).TotalMinutes) min"
function Now { ('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', ' }
"before: $(Now)"; Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 8; Shot '1-fresh-board'; Names | Select-Object -First 15; Keys 0x5B, 0x57
Get-ScheduledTask -TaskPath '\Microsoft\Windows\InstallService\' | % { $i = $_ | Get-ScheduledTaskInfo; "$($_.TaskName) $($_.State) last $($i.LastRunTime) next $($i.NextRunTime) triggers $(($_.Triggers | % { $_.CimClass.CimClassName + ' ' + $_.Repetition.Interval }) -join '; ')" }
Start-ScheduledTask -TaskPath '\Microsoft\Windows\InstallService\' -TaskName 'ScanForUpdates'; $was = Now; $t = [Diagnostics.Stopwatch]::StartNew()
while ($t.Elapsed.TotalSeconds -lt 270) { Start-Sleep 5; $is = Now; if ($is -ne $was) { "after $([int]$t.Elapsed.TotalSeconds) s: $is"; $was = $is } }
Keys 0x5B, 0x57; Start-Sleep 8; Shot '2-board-after'
