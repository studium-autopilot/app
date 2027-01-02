# Round 11: the second capture, whole weeks in the cards: what it has so far.
param([string]$Out, [string]$Probe)
Copy-Item C:\net\connections.tsv, C:\net\marks.txt $Out; Get-Content C:\net\marks.txt -Tail 25
foreach ($x in '', '-wal') { $from = "C:\ProgramData\Microsoft\Diagnosis\EventTranscript\EventTranscript.db$x"; try { $r = [IO.File]::Open($from, 'Open', 'Read', 'ReadWrite, Delete'); $w = [IO.File]::Create("$Out\EventTranscript.db$x"); $r.CopyTo($w); $w.Close(); $r.Close() } catch { "$from $_" } }
