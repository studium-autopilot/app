# Every 2 s: which reminders Windows holds and shows, whether a process of the app runs, and our timed task. "do.ps1" in the share is run once.
$d = 'C:\ProgramData\sa-probe'; $share = Get-Content "$d\share.txt"
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$id = '00000Platzhalter.StudiumAutopilot_m8z88z54g2w36!StudiumAutopilot'
function Say($t) { "$((Get-Date).ToUniversalTime().ToString('HH:mm:ss')) $t" | Add-Content "$d\watch.log" -Encoding utf8 }
Say "watching; Windows started $((Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('HH:mm:ss'))"
function Words($t) { $x = $t.Content.GetElementsByTagName('text'); $x.Item(0).InnerText + ' / ' + ($x.Item(1).InnerText -replace "`n", ' / ') }
$last = @('', '', '')
while ($true) {
  try { $w = @([Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).GetScheduledToastNotifications() | Sort-Object DeliveryTime | % { $_.DeliveryTime.UtcDateTime.ToString('HH:mm:ss') + ' ' + (Words $_) }) } catch { $w = @('error ' + $_.Exception.Message.Trim()) }
  try { $s = @([Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory($id) | % { Words $_ } | Sort-Object) } catch { $s = @('error ' + $_.Exception.Message.Trim()) }
  $p = (Get-Process 'Studium Autopilot', reminders -ErrorAction SilentlyContinue | % ProcessName | Sort-Object -Unique) -join ', '
  $now = @("WAITING $($w.Count): $(($w | Select-Object -First 8) -join ' | ')", "SHOWN $($s.Count): $($s -join ' | ')", "RUNNING $p")
  for ($i = 0; $i -lt 3; $i++) { if ($now[$i] -ne $last[$i]) { Say $now[$i] } }; $last = $now
  if (Test-Path "$share\do.ps1") { Move-Item "$share\do.ps1" "$d\do.ps1" -Force; Say "doing: $((Get-Content "$d\do.ps1" -Raw).Trim())"; Say ((powershell -NoProfile -ExecutionPolicy Bypass -File "$d\do.ps1" 2>&1) -join ' ; ') }
  Copy-Item "$d\*.log" $share -ErrorAction SilentlyContinue
  Start-Sleep 2
}
