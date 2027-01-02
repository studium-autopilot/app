$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force out | Out-Null
$script:failed = @()
function Say($t) { Write-Host "probe: $t"; Add-Content out\log.txt $t }
function Check($what, $ok) { Say "$(if ($ok) { 'ok    ' } else { 'FAILED' }) $what"; if (-not $ok) { $script:failed += $what } }
function Done { if ($script:failed.Count) { Say "$($script:failed.Count) failed"; exit 1 }; Say 'all held'; exit 0 }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$PWD\out\$n.png") } catch { Say "no picture: $_" } }
function Main { @(Get-CimInstance Win32_Process -Filter "Name='Studium Autopilot.exe'" | ? { $_.CommandLine -notmatch '--type=' }) }
function StopApp { Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3 }
# As a browser or any other program hands a link to Windows.
function Follow($link) { try { Start-Process $link -ErrorAction Stop } catch { Say "Windows refused ${link}: $_" } }
function Listens($port) { [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) }
# The same for both packages: a start by link, one to the running app, and links that must not start anything.
function CheckLinks {
  Follow 'studiumautopilot://termine'; Start-Sleep 15
  $m = @(Main); $m | % { Say "started as: $($_.CommandLine)" }; Shot 'started-by-link'
  Check 'a link starts the app' ($m.Count -eq 1)
  $first = $m[0].ProcessId
  Follow 'studiumautopilot://studium/B180'; Start-Sleep 6; $m = @(Main)
  Check 'a second link stays with the running app' ($m.Count -eq 1 -and $m[0].ProcessId -eq $first)
  StopApp
  foreach ($bad in 'studiumautopilot://termine" --remote-debugging-port=9333 "', 'studiumautopilot://termine --remote-debugging-port=9333', 'studiumautopilot:--remote-debugging-port=9333', 'studiumautopilot://abgleich?code=1', 'studiumautopilot://evil.example/x', 'studiumautopilot://termine/..%2Fabgleich') {
    Follow $bad; $port = $false; $seen = 0
    foreach ($s in 1..16) { Start-Sleep -Milliseconds 500; $port = $port -or (Listens 9333); $m = @(Main); if ($m.Count) { $seen++; if ($seen -eq 1) { Say "  as: $($m[0].CommandLine)" } } }
    Check "nothing stays open after: $bad" (@(Main).Count -eq 0 -and -not $port)
    StopApp
  }
}
