param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; App-Again; Get-Process reminders, ctl, ctl2 -ErrorAction SilentlyContinue | Stop-Process -Force; Clear-Desk; Tall; Front; Ctl-Build; $q = (Docs | Select-Object -First 2 | % { "`"$_`"" }) -join ' '; $n = 0
function Look($how, $what) { $script:n++; "--- $what"; Start-Process C:\t\ctl2.exe "$how C:\t\v$n.log $q"; Start-Sleep 6; Shot "$n-$($what -replace '\W+', '-')"; State "open"; (Tops | ? { $_.Current.Name -eq "Share" -or $_.Current.ClassName -match "CoreWindow|ApplicationFrame" } | % { "share window $($_.Current.ClassName) $($_.Current.BoundingRectangle)" }); [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 2; (Get-Content "C:\t\v$n.log") -replace '^\S+ ' -join ', '; Get-Process ctl2 -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1 }
Look '1@300,20,1300,1340' 'opaque'; Look '0.01@300,20,1300,1340' 'opacity 0.01 as in Share.cs'; Look '0.5@300,20,1300,1340' 'opacity 0.5'; Look '0.99@300,20,1300,1340' 'opacity 0.99'; Look '0@300,20,1300,1340' 'opacity 0'
Look '1.0@950,690,1,1' 'opaque, 1 x 1'; Look '1.0@300,20,1300,1340@cut' 'opaque, region 1 x 1'

"ctl2: $(Test-Path C:\t\ctl2.exe)"
