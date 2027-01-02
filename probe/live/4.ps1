# Round 4: the DLL alone (our program without an open board), then our four widgets pinned, with the made-up words in them, for an hour.
param([string]$Out, [string]$Probe)
'x' | Set-Content C:\net\hold; . "$Probe\boardlib.ps1"; Copy-Item "$Probe\net\*.json" C:\net -Force
function Note($t) { Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $t" }
function Up { for ($i = 0; $i -lt 3; $i++) { if (Seen) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Seen { $b = Board; [bool]($b -and $b.Current.BoundingRectangle.Y -ge 0 -and $b.Current.BoundingRectangle.Y -lt 100) }; Start-Sleep 12; if (Seen) { Keys 0x5B, 0x57; Start-Sleep 2 }
Add-Type 'using System; using System.Runtime.InteropServices; public class Disp { [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)] public struct D { [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string n; public short a,b,size,extra; public int fields; public int x,y,o,fo; public short c,du,yr,tt,co; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string f; public short lp; public int bpp,w,h,fl,fr,i1,i2,i3,i4,i5,i6,i7,i8; } [DllImport("user32.dll")] static extern int EnumDisplaySettings(string n, int i, ref D d); [DllImport("user32.dll")] static extern int ChangeDisplaySettings(ref D d, int f); public static string Set(int w, int h) { var d = new D(); d.size = (short)Marshal.SizeOf(d); EnumDisplaySettings(null, -1, ref d); d.w = w; d.h = h; d.fields = 0x180000; return "" + ChangeDisplaySettings(ref d, 0); } }'
"screen $([Disp]::Set(1920, 1440))"; Start-Sleep 2; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; "$($b.Width) x $($b.Height)"
Copy-Item C:\net\words-0.json "$Probe\real\package\cards.json" -Force
Note 'package installed'; & "$Probe\real\install.ps1" -Probe $Probe -Source debug2 -Manifest "$Probe\real\classes.xml"
$f = (Get-AppxPackage Probe.Real).PackageFamilyName
Note 'DLL alone'; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\real\app\widgets.exe -Args '-Embedding'; Start-Sleep 12; "our program without a board: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' }).Count), DLL loaded: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' } | % { $_.Modules } | ? { $_.ModuleName -eq 'Microsoft.Windows.Widgets.dll' }).Count)"
Note 'pinning'; Clear-Desk; Up; Start-Sleep 3; foreach ($page in 1, 2, 3, 4) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 3; Shot '1-pinned'; Wheel 190 900 -8; Start-Sleep 2; Shot '2-below'; Wheel 190 900 20; (Names (Board)) -match 'Quarz|Nebel|Mondgurke' | Select-Object -First 8
'x' | Set-Content C:\net\ours; Note 'ours pinned'; Remove-Item C:\net\hold
Get-Content C:\net\marks.txt -Tail 12
