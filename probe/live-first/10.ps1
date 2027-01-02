# Round 10: does Windows start the program at all, and what does it say?
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Ours { Get-CimInstance Win32_Process | ? { $_.ExecutablePath -like 'C:\real*' } | % { "$($_.Name) $($_.ProcessId) $($_.CommandLine)" } }
'== the class asked from here'; try { $t = [Type]::GetTypeFromCLSID('3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036', $true); $o = [Activator]::CreateInstance($t); "made: $($o.GetType())" } catch { "$($_.Exception.InnerException) $($_.Exception.Message)" }; Ours
'== started by hand in the package'; $p = Get-AppxPackage Probe.Real
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command 'C:\real\app\widgets.exe' -Args '-Embedding'; Start-Sleep 3; Ours
try { $o = [Activator]::CreateInstance($t); "made: $($o.GetType())"; $i = [Runtime.InteropServices.Marshal]::GetIUnknownForObject($o); foreach ($g in '5c5774cc-72a0-452d-b9ed-075c0dd25eed', 'AF86E2E0-B12D-4c6a-9C5A-D7AA65101E90') { $q = [IntPtr]::Zero; "{0} {1:x8}" -f $g, [Runtime.InteropServices.Marshal]::QueryInterface($i, [ref][Guid]$g, [ref]$q) } } catch { "$($_.Exception.InnerException) $($_.Exception.Message)" }
'== exit code outside the package'; $x = Start-Process C:\real\app\widgets.exe '-Embedding' -PassThru; if ($x.WaitForExit(3000)) { "ended with $($x.ExitCode)" } else { 'runs'; $x.Kill() }
'== events'; foreach ($l in 'Application', 'System') { Get-WinEvent -FilterHashtable @{ LogName = $l; Level = 1, 2, 3; StartTime = (Get-Date).AddMinutes(-8) } -ErrorAction SilentlyContinue | Select-Object -First 8 | % { "$($_.TimeCreated.ToString('HH:mm:ss')) $($_.ProviderName) $($_.Id) $(($_.Message -replace '\s+', ' ').Substring(0, [Math]::Min(700, ($_.Message -replace '\s+', ' ').Length)))" } }
