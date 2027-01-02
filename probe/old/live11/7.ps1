param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; . "$Probe\cases.ps1"; App-Again; Clear-Desk; Tall; $a = Make 'Folien eins.pdf'; $b = Make 'Folien zwei.pdf'
Case 'one file' @($a) 'Folien eins.pdf'
Case 'one file no identity' @($a) 'Folien eins.pdf' $false
Case 'no identity Esc' @($a) 'Folien eins.pdf' $false { [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 2; State 'after Esc' }
Case '30 files' @(1..30 | % { Make "Blatt $_.pdf" }) '30 Dateien'
$held = Make 'Gehalten.pdf'; $lock = [IO.File]::Open($held, 'Open', 'ReadWrite', 'None'); Case 'held open by another program' @($held) 'Gehalten.pdf'; Case 'held and a free one' @($held, $a) '2 Dateien'; $lock.Close()
$long = Make (('Sehr langer Name ' * 12).Trim() + '.pdf'); "path $($long.Length)"; Case 'name of 207 characters' @($long) (Split-Path $long -Leaf)
$deep = Make (('Langer Name ' * 10).Trim() + '.pdf') 50000 ('C:\t\files\' + ('Modul mit langem Namen ' * 4).Trim() + '\' + ('Ordner mit langem Namen ' * 4).Trim()); "path $($deep.Length)"; Case 'path over 260' @($deep) 'lang.pdf'; Case 'path over 260 and a short one' @($a, $deep) '2 Dateien'
Case 'a file that is gone' @('C:\t\files\weg.pdf') 'weg.pdf'
$m = (AppWin).MainWindowHandle; [void][Probe.Move]::ShowWindow($m, 6); Start-Sleep 2; Case 'app minimised before' @($a) 'Folien eins.pdf' $true $null $m; [void][Probe.Move]::ShowWindow($m, 9); Start-Sleep 1
Case 'app minimised while open' @($a) 'Folien eins.pdf' $true { [void][Probe.Move]::ShowWindow($m, 6); Start-Sleep 2; State 'minimised'; Shot 'minimised-open'; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 2; State 'after Esc'; [void][Probe.Move]::ShowWindow($m, 9); Start-Sleep 1; State 'app back' } $m
Set-Content C:\t\hold 1; Case 'a slow program' @($a) 'Folien eins.pdf' $true { PressSheet 'Probe Empfang'; foreach ($i in 1..4) { Start-Sleep 3; State "$($i * 3) s" }; Start-Sleep 14; State '26 s' }; Remove-Item C:\t\hold
