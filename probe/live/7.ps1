# Round 7: light again, for the verifier.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $k AppsUseLightTheme 1; Set-ItemProperty $k SystemUsesLightTheme 1; Down; Shot '1'; "$(Get-Date)"; Names (App) | Select-Object -First 3
