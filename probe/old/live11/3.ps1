param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; . "$Probe\uac.ps1"; Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force; Close-App; Restart-WithUac
