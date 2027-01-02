# Round 4: what round 1 saw; then the board's update from the Store, the real package with the demo's cards, and the picker.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
'== round 1'; Get-Content C:\out\1\log.txt -ErrorAction SilentlyContinue | Select-Object -First 60; Get-Content C:\out\1\limit.txt -ErrorAction SilentlyContinue; Copy-Item C:\out\1\*.png $Out -ErrorAction SilentlyContinue
'== now'; function Now { ('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', ' }; Now
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
$as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
$old = (Get-AppxPackage *WebExperience*).Version; $w = [Diagnostics.Stopwatch]::StartNew()
$task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync('9MSSGKG348SP', '', $true, $false))); [void]$task.Wait(30000)
while ($w.Elapsed.TotalSeconds -lt 75 -and (Get-AppxPackage *WebExperience*).Version -eq $old) { Start-Sleep 2 }; "after $([int]$w.Elapsed.TotalSeconds) s: $(Now)"
& "$Probe\real\install.ps1" -Probe $Probe
Clear-Desk; if (Board) { 'a board is open' } else { Keys 0x5B, 0x57; Start-Sleep 8 }; Shot 'a-board'; Click 255 135; Start-Sleep 5; Shot 'b-picker'; Names (Board) | Select-Object -First 30
