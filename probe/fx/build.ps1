# Microsoft's DLL and its description from NuGet, then the compiler every Windows has.
param([string]$Out)
$ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force $Out, "$env:TEMP\w" | Out-Null
Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.windowsappsdk.widgets/2.7.2/microsoft.windowsappsdk.widgets.2.7.2.nupkg' -OutFile "$env:TEMP\w.zip" -UseBasicParsing
"sha256 $((Get-FileHash "$env:TEMP\w.zip").Hash)"; Expand-Archive "$env:TEMP\w.zip" "$env:TEMP\w" -Force
Copy-Item "$env:TEMP\w\runtimes-framework\win-x64\native\Microsoft.Windows.Widgets.dll" $Out
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $m = 'C:\Windows\System32\WinMetadata'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", "$env:TEMP\w\metadata\Microsoft.Windows.Widgets.winmd") + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation', 'Windows.Storage' | % { "$m\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:$Out\widgets.exe" ($refs | % { "/r:$_" }) "$PSScriptRoot\Widgets.cs"; exit $LASTEXITCODE
