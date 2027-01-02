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
Add-Type 'using System; using System.Text; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr w, StringBuilder t, int n); }'
function Front { $t = New-Object Text.StringBuilder 200; [void][Hand]::GetWindowText([Hand]::GetForegroundWindow(), $t, 200); "$t" }
# Like a student: the app is in front because its window was just clicked (it lies in the middle of the screen).
function ClickApp { Get-Process WWAHost, wsl, WindowsTerminal, OpenConsole -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  foreach ($try in 1..4) { if ((Front) -match '^Start|Search') { [Hand]::keybd_event(0x1B, 0, 0, [IntPtr]::Zero); [Hand]::keybd_event(0x1B, 0, 2, [IntPtr]::Zero); Start-Sleep 1 }
    [void][Hand]::SetCursorPos(512, 420); Start-Sleep -Milliseconds 300; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); Start-Sleep 1; if ((Front) -eq 'probe') { break } }
  "in front: $(Front)" }
foreach ($mode in 'app', 'own') {
  ClickApp
  @{ mode = $mode; files = $files } | ConvertTo-Json | Set-Content C:\ProgramData\sa-probe\share.json -Encoding ascii
  Start-Sleep 5; Shot "share-$mode-1"; Start-Sleep 5; Shot "share-$mode-2"; "then in front: $(Front)"; Start-Sleep 18 }
Get-ChildItem C:\ProgramData\sa-probe\*.log | % { "--- $($_.Name)"; Get-Content $_ }; Copy-Item C:\ProgramData\sa-probe\*.log $Out
