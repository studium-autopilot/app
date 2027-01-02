# Verifier round 13: real time passes an entry's change (12:00, the first session ends) while the board is closed.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "$(Get-Date)"; Down; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew()
Copy-Item $file "$Out\cards.json"; $c = Get-Content -Raw -Encoding UTF8 $file | ConvertFrom-Json; 'today: ' + (($c.today.data.entries | % { "$($_.at) $($_.sessions.Count)" }) -join '; '); 'next: ' + (($c.next.data.entries | % { $_.at }) -join ' ')
Close-App
Set-Date ($real.Date.AddHours(11).AddMinutes(59).AddSeconds(15)) | Out-Null; $from = Get-Date; Up; Start-Sleep 3; "$(Get-Date)"; Shot '1-before'; Down
while ((Get-Date) -lt $real.Date.AddHours(12).AddSeconds(20)) { Start-Sleep 1 }; "ours running: $(@(Get-Process widgets | ? { $_.Path -like 'C:\store*' }).Count)"
Keys 0x5B, 0x57; Start-Sleep 2; "$(Get-Date) $(Seen)"; Shot '2-after-2s'; Start-Sleep 8; Shot '3-after-10s'; Start-Sleep 20; "$(Get-Date) $(Seen)"; Shot '4-after-30s'; '== starts'; Starts $from
Down; Set-Date ($real.Add($sw.Elapsed)) | Out-Null; "$(Get-Date)"
