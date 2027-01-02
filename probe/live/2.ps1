# Round 2: the real program, without the metadata file in the package's root and without a package-level entry.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
& "$Probe\real\install.ps1" -Probe $Probe; '*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }
Clear-Desk
foreach ($page in 1, 2, 3, 4) { if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 5 }
  Click 255 150; Start-Sleep 3; if ($page -eq 1) { Shot '1-picker' }; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; (Names (Board)) -match "^  Group"; Press '^Pin$' (Board); Start-Sleep 2 }
Start-Sleep 3; Shot '2-board'; Get-Process widgets -ErrorAction SilentlyContinue | % { "$($_.Path) $([int]($_.WorkingSet64/1MB)) MB" }
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-3) } -ErrorAction SilentlyContinue | Select-Object -First 4 | % { "$($_.ProviderName) $($_.Message.Substring(0, [Math]::Min(600, $_.Message.Length)))" }
