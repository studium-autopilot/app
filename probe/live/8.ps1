# Verifier round 8: taps on all four with the app open, each page's picture; renew check; the Darstellung row.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date)"; Down; $from = Get-Date
"app open: $([bool](App))"; if (-not (App)) { Start-App }
Up; Start-Sleep 3; Shot '0-board-light'; Names (Board) | Select-Object -First 60
$n = 1
foreach ($w in @(@('next',180,490), @('today',500,640), @('week',500,310), @('learn',180,200), @('later2',180,620), @('todaydue',500,800))) {
  Up; Start-Sleep 2; Tap $w[1] $w[2]; Start-Sleep 5; "$($w[0]) front '$([Fg]::Title())' board $(Seen)"; Shot "$n-$($w[0])"; $n++ }
'== starts'; Starts $from
Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '7-row'; Names (App) | ? { $_ -match 'Widget|Board' }
