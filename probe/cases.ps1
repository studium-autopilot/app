# One share by the helper itself over the app's window: opens, is looked at, goes to the receiver or is ended by $do, and what came of it.
function Case($label, $files, $title, $identity = $true, $do = $null, $window = $null) { "--- $label"; Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force; Clear-Recv; Front
  Helper $files $title $identity $(if ($window) { $window } else { (AppWin).MainWindowHandle }); Start-Sleep 5; State 'open'; $k = $label -replace '\W+', '-'; Shot $k
  Sheet | Select-Object -First 9 | % { "$_".Substring(0, [Math]::Min(150, "$_".Length)) }
  if ($do) { & $do } else { PressSheet 'Probe Empfang'; Start-Sleep 5; State 'after' }; $r = @(Recv); $r | Select-Object -First 5; if ($r.Count -gt 5) { "... $($r.Count) lines, last: $($r[-1])" }; Ended }
function Make($name, $bytes = 50000, $dir = 'C:\t\files') { New-Item -ItemType Directory -Force "\\?\$dir" -ErrorAction SilentlyContinue | Out-Null; [IO.Directory]::CreateDirectory("\\?\$dir") | Out-Null; $path = "$dir\$name"; $s = [IO.File]::Create("\\?\$path"); $s.Write((New-Object byte[] $bytes), 0, $bytes); $s.Close(); $path }
