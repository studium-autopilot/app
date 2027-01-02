# Packs and signs with a certificate made here; its private key never leaves this machine, only the .cer travels with the package.
param([string]$Folder, [string]$Out)
$ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force $Out, "$Folder\Public" | Out-Null; 'x' | Set-Content "$Folder\Public\x.txt"
$sdk = (Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\makeappx.exe' | Sort-Object FullName | Select-Object -Last 1).DirectoryName
& "$sdk\makeappx.exe" pack /o /d $Folder /p "$Out\probe.msix" | Select-Object -Last 3; if ($LASTEXITCODE) { exit 1 }
$c = New-SelfSignedCertificate -Type Custom -Subject 'CN=Probe' -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension '2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}'
Export-Certificate -Cert $c -FilePath "$Out\probe.cer" | Out-Null
& "$sdk\signtool.exe" sign /fd SHA256 /sha1 $c.Thumbprint "$Out\probe.msix"; if ($LASTEXITCODE) { exit 1 }
Remove-Item "Cert:\CurrentUser\My\$($c.Thumbprint)" -DeleteKey
Get-ChildItem $Folder -Recurse -File | % { "$($_.Length) $($_.Name)" }; "package $((Get-Item "$Out\probe.msix").Length)"
