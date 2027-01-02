# Verifier round 9: processes and crashes of widgets.exe; taps on all four with the app closed; a tick renews the cards.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date)"; Down
'== processes'; Get-Process widgets, WidgetBoard, WidgetService -ErrorAction SilentlyContinue | % { "$($_.Id) $($_.Path) $($_.StartTime)" }
'== crashes'; Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = '.NET Runtime', 'Application Error', 'Windows Error Reporting' } -ErrorAction SilentlyContinue | ? { $_.Message -match 'widgets\.exe|Studium|store' } | Select-Object -First 8 | % { "$($_.TimeCreated) $($_.ProviderName) $($_.Message -replace '\s+', ' ')".Substring(0, 400) }
'== all starts since 09:38'; Starts (Get-Date '2026-11-16 09:38')
$n = 1
foreach ($w in @(@('week',500,310), @('learn',180,200), @('today',500,640), @('next',180,490))) {
  $a = App; if ($a) { $r = $a.Current.BoundingRectangle; Tap ([int]($r.Right - 24)) ([int]($r.Y + 14)); Start-Sleep 3 }; "closed: $(-not (App))"
  Up; Start-Sleep 1; Tap $w[1] $w[2]; Start-Sleep 9; "$($w[0]) front '$([Fg]::Title())' board $(Seen)"; Shot "$n-$($w[0])"; $n++ }
$from = Get-Date; Click 1476 547; Start-Sleep 4; '== starts after the tick'; Starts $from; Up; Shot '5-after-tick'; Down; Shot '6-ticked'; Click 1476 547; Start-Sleep 3; '== and back'; Starts $from
