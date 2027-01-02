# What the real app costs while it runs for a refresh: its demo, three starts of 60 s, memory of all its processes and CPU time.
npx electron --version; $exe = (node -p "require('electron')") | Select-Object -Last 1; "electron: $exe"
foreach ($run in 1..3) {
  $before = @(Get-Process electron -ErrorAction SilentlyContinue).Count; $began = Get-Date
  Start-Process $exe -ArgumentList 'apps\desktop', "--sa-profile=$env:TEMP\cost$run", '"--sa-query=?saDemo=1&saDate=2026-11-16"'
  $peak = 0; foreach ($s in 1..12) { Start-Sleep 5; $p = Get-Process electron -ErrorAction SilentlyContinue; $mb = [int](($p | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB); if ($mb -gt $peak) { $peak = $mb }
    if ($s -in 2, 6, 12) { "run $run, $($s * 5) s: $(@($p).Count) processes, $mb MB private, $([math]::Round(($p | Measure-Object CPU -Sum).Sum, 1)) s CPU" } }
  "run $run peak $peak MB, before it $before processes"; Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3
}
