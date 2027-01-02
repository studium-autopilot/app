# Can a process beside the app open Windows' share window with two files? For the app's window, then for a window of its own.
param([string]$Package, [string]$Out)
'{"task":0,"reminders":[]}' | Set-Content "$Package\plan.json" -Encoding ascii
New-Item -ItemType Directory -Force $Out | Out-Null
& "$Package\setup.ps1" -From $Package; Start-Sleep 8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") }
$d = "$([Environment]::GetFolderPath('MyDocuments'))\Probe"; New-Item -ItemType Directory -Force $d | Out-Null
$files = 'Skript 1.txt', 'Skript 2.txt' | % { Set-Content "$d\$_" 'Invented text'; "$d\$_" }
Start-Process explorer.exe "shell:AppsFolder\$((Get-AppxPackage Probe.ClosedReminders).PackageFamilyName)!App"; Start-Sleep 8
# What GitHub's Windows 11 opens by itself, over everything else.
"$((Get-CimInstance Win32_OperatingSystem).Caption) $([Environment]::OSVersion.Version)"; Get-Process WWAHost, wsl, WindowsTerminal -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2; Shot 'before'
foreach ($mode in 'app', 'own') {
  @{ mode = $mode; files = $files } | ConvertTo-Json | Set-Content C:\ProgramData\sa-probe\share.json -Encoding ascii
  Start-Sleep 9; Shot "share-$mode"; Start-Sleep 20 }
Get-ChildItem C:\ProgramData\sa-probe\*.log | % { "--- $($_.Name)"; Get-Content $_ }; Copy-Item C:\ProgramData\sa-probe\*.log $Out
