# Store package, round 8: why the week's card stayed; whether the board itself opens a link and brings the app to the front.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; "screen $([Disp]::Set(1920, 1440))"; Start-Sleep 3; Up; Start-Sleep 8; Shot '1-again'
'== a tap as it is'; Click 150 1000; Start-Sleep 4; "in front: $([Fg]::Title())"; Shot '2-tap'; Down
'== a link the board opens itself'; $json = [IO.File]::ReadAllText($file); $json = $json -replace '"selectAction":\{"type":"Action.Execute","verb":"open","title":"\$\{opens\}","data":\{"link":"\$\{link\}"\}\}', '"selectAction":{"type":"Action.OpenUrl","title":"${opens}","url":"${link}"}'; "changed: $($json -match 'OpenUrl')"; [IO.File]::WriteAllText($file, $json)
Start-Sleep 33; Up; Start-Sleep 5; Shot '3-openurl'; Click 150 560; Start-Sleep 5; "in front: $([Fg]::Title())"; Shot '4-openurl-tapped'
