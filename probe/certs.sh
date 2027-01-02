#!/bin/bash
# The student's own authority (ca), one nobody knows (other), and a certificate per name.
set -euo pipefail
mkdir -p "$1"; cd "$1"
for ca in ca other; do
  openssl req -x509 -newkey rsa:2048 -nodes -keyout $ca.key -out $ca.crt -days 400 -subj "/CN=Probe authority $ca" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null
done
leaf() { # file, name in the certificate, authority, days, a command in front
  openssl req -newkey rsa:2048 -nodes -keyout k.pem -out r.pem -subj "/CN=$2" 2>/dev/null
  ${@:5} openssl x509 -req -in r.pem -CA $3.crt -CAkey $3.key -CAcreateserial -days "$4" -out c.pem \
    -extfile <(printf 'subjectAltName=DNS:%s\nextendedKeyUsage=serverAuth\n' "$2") 2>/dev/null
  cat c.pem k.pem > "$1.pem"
}
for name in dav.example.test ovidius.uni-tuebingen.de idp.uni-tuebingen.de alma.uni-tuebingen.de uni-tuebingen.de mailserv.uni-tuebingen.de smtpserv.uni-tuebingen.de \
  www.my-stuwe.de mcp.studium-autopilot.de updates.studium-autopilot.de studium-autopilot.github.io studium.tail32828b.ts.net other.tail32828b.ts.net; do leaf "$name" "$name" ca 90; done
leaf wrongname.example.test another.example.test ca 90
leaf expired.example.test expired.example.test ca 87 faketime -f -90d
leaf unknown.example.test unknown.example.test other 90
leaf fallback fallback.invalid ca 90
