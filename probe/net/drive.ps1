# Uses the board as a student would: open for some minutes, scrolled, a card tapped, closed again. Waits while C:\net\hold exists. Lists every connection with its program.
$Out = 'C:\net'; . C:\net\probe\boardlib.ps1
function Note($t) { Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $t" }
function Connections { $last = if (Test-Path C:\net\last) { [long](Get-Content C:\net\last) } else { 0 }
  $e = @(Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=5156 and EventRecordID>$last] and EventData[Data[@Name='Direction']='%%14593']]" -Oldest -ErrorAction SilentlyContinue)
  $e | % { $p = $_.Properties; "$([DateTimeOffset]::new($_.TimeCreated).ToUnixTimeSeconds())`t$($p[0].Value)`t$($p[1].Value)`t$($p[4].Value)`t$($p[5].Value)`t$($p[6].Value)`t$($p[7].Value)" } | Add-Content C:\net\connections.tsv
  if ($e.Count) { $e[-1].RecordId | Set-Content C:\net\last } }
# A board's window can be there without being seen: only its place tells.
function Seen { $b = Board; [bool]($b -and $b.Current.BoundingRectangle.Y -ge 0 -and $b.Current.BoundingRectangle.Y -lt 100) }
$i = 0
while ($true) {
  while (Test-Path C:\net\hold) { Start-Sleep 1 }
  $i++; Clear-Desk; foreach ($try in 1..3) { if (Seen) { break }; Keys 0x5B, 0x57; Start-Sleep 5 }; Note "open $i, seen: $(Seen)"; Shot "drive-$i"
  foreach ($k in 1..3) { if (Test-Path C:\net\hold) { break }; Wheel 190 700 -6; Start-Sleep 12; Wheel 190 700 20; Start-Sleep 12 }
  if (Test-Path C:\net\ours) { $f = (Get-AppxPackage Probe.Real).PackageFamilyName; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\real\app\app.exe -Args "write C:\net\whole-$($i % 2).json"; Start-Sleep 2; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\real\app\widgets.exe -Args 'renew'; Start-Sleep 20
    if (-not (Test-Path C:\net\hold)) { if (-not (Seen)) { Keys 0x5B, 0x57; Start-Sleep 5 }; Wheel 190 700 30; $at = @(770, 400, 1100)[$i % 3]; Note "tap at $at, seen: $(Seen)"; Click 190 $at; Start-Sleep 5; Note "app: $((Get-Content C:\ProgramData\sa-probe\app.log -Tail 1))"; Shot "drive-$i-tapped" } }
  if (Test-Path C:\net\hold) { continue }
  Note "before closing, seen: $(Seen)"; if (Seen) { Keys 0x5B, 0x57 }; Note "closed $i"; Connections; Start-Sleep 25 }
