# Runs \\host.lan\Data\in\<n>\probe\live\<n>.ps1 as each arrives, in the signed-in session, and hands back its log and pictures.
$s = '\\host.lan\Data'; $n = 1
while (-not (Test-Path "$s\stop")) {
  if (Test-Path "$s\in\$n.ready") {
    $Out = "C:\out\$n"; New-Item -ItemType Directory -Force $Out, "C:\in\$n" | Out-Null; Copy-Item "$s\in\$n\*" "C:\in\$n" -Recurse -Force
    # A round that hangs is ended after its limit, and what it has by then is handed back.
    $r = Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File C:\in\$n\probe\live\$n.ps1 -Out $Out -Probe C:\in\$n\probe" -RedirectStandardOutput "$Out\log.txt" -RedirectStandardError "$Out\errors.txt" -WindowStyle Hidden -PassThru
    if (-not $r.WaitForExit($(if ($n -eq 1) { 600000 } else { 420000 }))) { & taskkill /T /F /PID $r.Id | Out-Null; 'stopped at the limit' | Set-Content "$Out\limit.txt" }
    New-Item -ItemType Directory -Force "$s\out\$n" | Out-Null; Copy-Item "$Out\*" "$s\out\$n" -Recurse -Force; 'x' | Set-Content "$s\out\$n.done"; $n++ }
  Start-Sleep 1 }
