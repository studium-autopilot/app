# Compiles the helper with the compiler every Windows has.
$n='C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $m='C:\Windows\System32\WinMetadata'; $g='C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs=@("$n\System.Runtime.WindowsRuntime.dll") + @('System.Runtime','System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.UI','Windows.Data','Windows.Foundation','Windows.ApplicationModel','Windows.Storage' | % { "$m\$_.winmd" })
& "$n\csc.exe" /nologo /target:exe "/out:$PSScriptRoot\reminders.exe" ($refs | % { "/r:$_" }) "$PSScriptRoot\Reminders.cs"
if (Test-Path "$PSScriptRoot\Share.cs") { & "$n\csc.exe" /nologo /target:winexe "/out:$PSScriptRoot\share.exe" ($refs | % { "/r:$_" }) /r:System.Windows.Forms.dll /r:System.Drawing.dll "$PSScriptRoot\Share.cs" }
exit $LASTEXITCODE
