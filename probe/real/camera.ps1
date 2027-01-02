# Films the throwaway Windows: a picture every 250 ms, and a caption that says what happens and whether the app runs. Ends when the file "stop" appears.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$f = New-Object Windows.Forms.Form; $f.FormBorderStyle = 'None'; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.StartPosition = 'Manual'; $f.BackColor = 'Black'
$f.SetBounds(8, $b.Height - 118, 600, 62)
$l = New-Object Windows.Forms.Label; $l.Dock = 'Fill'; $l.ForeColor = 'White'; $l.Font = New-Object Drawing.Font 'Segoe UI', 11; $l.TextAlign = 'MiddleLeft'; $f.Controls.Add($l); $f.Show()
while (-not (Test-Path C:\film\stop)) {
  Stop-Process -Name wsl -Force -ErrorAction SilentlyContinue
  $n = @(Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue).Count
  $l.Text = "$(Get-Content C:\film\caption.txt -ErrorAction SilentlyContinue)`n$(Get-Date -Format HH:mm:ss)   Studium Autopilot: $(if ($n) { 'running' } else { 'not running' })"
  [Windows.Forms.Application]::DoEvents()
  $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i)
  try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("C:\film\$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()).jpg", [Drawing.Imaging.ImageFormat]::Jpeg) } catch { }
  $g.Dispose(); $i.Dispose(); Start-Sleep -Milliseconds 150 }
