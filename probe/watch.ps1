# Writes down every 3 s which reminders Windows still holds and has shown, and whether a process of the probe's runs. Not part of the app.
# A file "click" in the share presses the left mouse button on the notification.
param([int]$Seconds = 7200)
$d = 'C:\ProgramData\sa-probe'; $share = (Get-Content "$d\share.txt" -ErrorAction SilentlyContinue)
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$id = (Get-AppxPackage Probe.ClosedReminders).PackageFamilyName + '!App'
function Say($t) { "$((Get-Date).ToUniversalTime().ToString('HH:mm:ss')) $t" | Add-Content "$d\watch.log" -Encoding utf8 }
Say "watching; Windows started $((Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('HH:mm:ss'))"
$last = ''; $end = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $end) {
  try { $w = ([Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).GetScheduledToastNotifications() | % Tag) -join ',' } catch { $w = 'error ' + $_.Exception.Message.Trim() }
  try { $s = ([Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory($id) | % Tag | Sort-Object) -join ',' } catch { $s = 'error ' + $_.Exception.Message.Trim() }
  $p = (Get-Process Probe, reminders -ErrorAction SilentlyContinue | % ProcessName | Sort-Object -Unique) -join ','
  $now = "waiting [$w] shown [$s] running [$p]"; if ($now -ne $last) { Say $now; $last = $now }
  if ($share) { Copy-Item "$d\*.log" $share -ErrorAction SilentlyContinue
    if (Test-Path "$share\click") { Remove-Item "$share\click"; Say ((powershell -NoProfile -ExecutionPolicy Bypass -File C:\probe\click.ps1) -join ' ') } }
  Start-Sleep 3
}
