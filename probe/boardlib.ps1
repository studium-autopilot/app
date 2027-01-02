. "$PSScriptRoot\screen.ps1"
$all = [Windows.Automation.Condition]::TrueCondition
function Board { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { $p = (Get-Process -Id $w.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName; if (($p -match 'widget' -or ($p -eq 'msedgewebview2' -and $w.Current.Name -match 'Widget')) -and $w.Current.BoundingRectangle.Width -gt 200) { return $w } } }
function Elements($in) { if ($in) { foreach ($e in $in.FindAll('Descendants', $all)) { if ($e.Current.Name -and -not $e.Current.BoundingRectangle.IsEmpty) { $e } } } }
function Names($in = (Board)) { if (-not $in) { 'no board window' }; Elements $in | % { "  $($_.Current.ControlType.ProgrammaticName -replace 'ControlType.') '$($_.Current.Name)' $($_.Current.BoundingRectangle)" } }
function Press($pattern, $in = (Board)) { foreach ($e in (Elements $in)) { if ($e.Current.Name -match $pattern) { $r = $e.Current.BoundingRectangle; "press '$($e.Current.Name)' $r"; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); return } }; "nothing matches $pattern" }
function Until($pattern, $seconds = 20) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt $seconds) { if ((Names) -match $pattern) { return "'$pattern' after $([int]$t.Elapsed.TotalSeconds) s" }; Start-Sleep 1 }; "no '$pattern' in $seconds s" }
function Open { if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 3 } }
function Log { Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue | % { $_.Substring(0, [Math]::Min(300, $_.Length)) } }
