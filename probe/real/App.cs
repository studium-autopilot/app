// Stands for the Electron app: writes the app's file, and notes how it was started.
using System; using System.IO;
static class App { static void Main(string[] a) {
  Directory.CreateDirectory(@"C:\ProgramData\sa-probe"); string log = @"C:\ProgramData\sa-probe\app.log";
  if (a.Length == 2 && a[0] == "write") { string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Studium Autopilot", "data"); Directory.CreateDirectory(d); File.Copy(a[1], Path.Combine(d, "windows-widgets.json"), true); }
  File.AppendAllText(log, DateTime.UtcNow.ToString("HH:mm:ss") + " app started: " + string.Join(" ", a) + "\r\n"); } }
