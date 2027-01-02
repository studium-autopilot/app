# What the run does on the throwaway Windows. Dot-sourced by do.ps1.
$d = 'C:\ProgramData\sa-probe'; $family = '00000Platzhalter.StudiumAutopilot_m8z88z54g2w36'; $id = "$family!StudiumAutopilot"
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
Add-Type @'
using System; using System.Runtime.InteropServices;
[ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IActivate { int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int options, out uint pid); }
public class Start { public static uint App(string id, string args) { uint pid; int r = ((IActivate)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")))).ActivateApplication(id, args, 0, out pid); if (r < 0) Marshal.ThrowExceptionForHR(r); return pid; } }
'@
# The demo on its first start; its account stays, so a later start without words is the demo too.
function Open-App($route = '/') { "started as $([Start]::App($id, "--remote-debugging-port=9222 --sa-query=?saDemo=1&saRoute=$([uri]::EscapeDataString($route))"))" }
function Drive { & C:\probe\node.exe C:\probe\drive.mjs @args }
# The student wipes a notification away.
function Wipe { [Windows.UI.Notifications.ToastNotificationManager]::History.Clear($id); 'wiped away' }
