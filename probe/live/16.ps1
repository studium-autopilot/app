# Round 16: settled pictures of the four widgets, light and dark, on a larger screen.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Get-AppxPackage Probe.Widgets | Remove-AppxPackage
Add-Type 'using System; using System.Runtime.InteropServices; public class Disp { [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)] public struct D { [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string n; public short a,b,size,extra; public int fields; public int x,y,o,fo; public short c,du,yr,tt,co; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string f; public short lp; public int bpp,w,h,fl,fr,i1,i2,i3,i4,i5,i6,i7,i8; } [DllImport("user32.dll")] static extern int EnumDisplaySettings(string n, int i, ref D d); [DllImport("user32.dll")] static extern int ChangeDisplaySettings(ref D d, int f); public static string Set(int w, int h) { var d = new D(); d.size = (short)Marshal.SizeOf(d); EnumDisplaySettings(null, -1, ref d); d.w = w; d.h = h; d.fields = 0x180000; return "" + ChangeDisplaySettings(ref d, 0); } }'
"screen $([Disp]::Set(1920, 1440))"; Start-Sleep 2; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; "$($b.Width) x $($b.Height)"
Clear-Desk; if (Board) { Keys 0x5B, 0x57; Start-Sleep 3 }; Up; Start-Sleep 6; Wheel 150 500 20; Start-Sleep 4; Shot '1-light'; Wheel 150 700 -6; Start-Sleep 4; Shot '2-light'
$t = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme 0 -Type DWord; Set-ItemProperty $t SystemUsesLightTheme 0 -Type DWord
Add-Type -Namespace Probe -Name Set -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr w, uint m, System.IntPtr a, string b, uint f, uint t, out System.IntPtr r);'
$r = [IntPtr]::Zero; [void][Probe.Set]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r); Start-Sleep 3
Up; Start-Sleep 5; Shot '3-dark'; Wheel 150 700 20; Start-Sleep 4; Shot '4-dark'
Get-Content C:\ProgramData\sa-probe\real.log | Select-Object -Last 8; (Get-Content C:\ProgramData\sa-probe\real.log) -match 'ERROR' | Select-Object -First 5
