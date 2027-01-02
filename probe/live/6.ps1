# Round 6: the bar about the missing runtime: its words, its button, and how long it takes; then our widgets.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Clear-Desk
function Now { ('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', ' }
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 5 } }
Up; Keys 0x1B; Start-Sleep 2; Up; Shot '1-bar'; Names (Board) | ? { $_ -match 'einstall|untime|idgets? ' } | Select-Object -First 12
Now; $w = [Diagnostics.Stopwatch]::StartNew(); Press '^Reinstall$' (Board); Start-Sleep 3; Shot '2-pressed'
while ($w.Elapsed.TotalSeconds -lt 60 -and -not (Get-AppxPackage *WidgetsPlatformRuntime*)) { Start-Sleep 2 }; "after $([int]$w.Elapsed.TotalSeconds) s: $(Now)"; Shot '3-after'
Keys 0x5B, 0x57; Start-Sleep 2; Up; Start-Sleep 2; Shot '4-board'; $y = if ((Names (Board)) -match "Text '.*(einstall|untime)") { 151 } else { 135 }
Click 255 $y; Start-Sleep 5; Shot '5-picker'; Names (Board) | ? { $_ -match 'ListItem|Button|Tab' } | Select-Object -First 40
