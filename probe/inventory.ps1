# What this machine has of the widget board, and whether it opens.
param([string]$Out)
New-Item -ItemType Directory -Force $Out | Out-Null
. "$PSScriptRoot\screen.ps1"
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "$($v.ProductName) $($v.EditionID) $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR) $env:PROCESSOR_ARCHITECTURE"
"session $((Get-Process -Id $PID).SessionId), explorer $(@(Get-Process explorer -ErrorAction SilentlyContinue).Count), user $(whoami)"
Get-AppxPackage -AllUsers *WebExperience*, *WidgetsPlatform*, *StartExperiences* -ErrorAction SilentlyContinue | % { "$($_.Name) $($_.Version) $($_.Architecture) $($_.PackageUserInformation)" }
Get-AppxPackage | ? Name -match 'WebExperience|Widget|StartExp|WindowsAppRuntime|WindowsStore|DesktopAppInstaller|Edge' | % { "mine: $($_.Name) $($_.Version)" }
Get-AppxProvisionedPackage -Online | ? DisplayName -match 'WebExperience|Widget|StartExp|Store' | % { "provisioned: $($_.DisplayName) $($_.Version)" }
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Dsh', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -ErrorAction SilentlyContinue | Select-Object AllowNewsAndInterests, TaskbarDa | Format-List | Out-String
"region $((Get-WinHomeLocation).HomeLocation)"; "dotnet $(dotnet --list-sdks)"; "winget $(winget --version)"
Shot '1-desktop'; Keys 0x5B, 0x57; Start-Sleep 15; Shot '2-after-win-w'; Windows
Get-Process | ? ProcessName -match 'widget' | % { "process $($_.ProcessName) $($_.Path)" }
