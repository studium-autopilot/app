param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; Close-App; Get-AppxPackage *StudiumAutopilot* | Remove-AppxPackage
# A student whose documents lie deep: the folder Windows calls "Documents" gets a long path, so the app's files pass 260 characters.
$deep = 'C:\t\' + ('Meine sehr tief abgelegten Dokumente ' * 2).Trim() + '\' + ('Noch ein Ordner mit langem Namen ' * 3).Trim(); [void][IO.Directory]::CreateDirectory($deep); foreach ($k in 'User Shell Folders', 'Shell Folders') { Set-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\$k" Personal $deep }; Get-Process explorer | Stop-Process -Force; Start-Sleep 6; "documents: $($deep.Length) characters, Windows says $(([Environment]::GetFolderPath('MyDocuments')).Length)"
Install; $script:p = Get-AppxPackage *StudiumAutopilot*; Start-App; foreach ($i in 1..15) { if (There 'Studiengang suchen') { break }; Press '^Los geht' (App); Start-Sleep 3 }; Steps; Start-Sleep 12; Clear-Desk
& cmd.exe /c "dir /s /b `"\\?\$deep`"" 2>$null | ? { $_ -match '\.pdf$' } | % { "$($_.Length - 4) $(Split-Path $_ -Leaf)" }
To-New; Clear-Recv; Share-It; Start-Sleep 6; State 'open'; Front-Is; Shot '1-long'; PressSheet 'Probe Empfang'; Start-Sleep 5; State 'after'; Recv; Explorers; Shot '2-after'
"copies left: $(@(Get-ChildItem $env:TEMP, $env:LOCALAPPDATA\Packages -Recurse -Filter 'E230*.pdf' -ErrorAction SilentlyContinue | % { $_.FullName }) -join ' | ')"
