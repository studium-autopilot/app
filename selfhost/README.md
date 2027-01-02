# Self-hosted document mirror

The Studium Autopilot app can copy ("mirror") the ILIAS documents a student downloaded to a WebDAV server the
student owns, for example a small VPS. On that server, a read-only MCP server hands the documents to the student's
AI agent (Claude Code or any other MCP client): "get me the slides of chapter 3", "where did the lecture define a
Nash equilibrium?".

```
iPhone/iPad app ──(HTTPS, WebDAV, Basic auth)──▶ the student's server ◀──(SSH, MCP over stdio)── AI agent
   the only ILIAS client                       blobs/ + manifest.json        read-only tools
```

The phone stays the only ILIAS client. The server never talks to the university; it only receives copies.

## Trust model

- **The student's own server holds plaintext copies** of their course files. Whoever controls that server can read
  them. The app uploads only to the address the student entered, over HTTPS, with the student's own WebDAV password.
- **The MCP server is read-only.** It never writes to the mirror, never opens a file by a name from the manifest
  (only `blobs/<sha256>` after checking the hash is 64 hex digits, the resolved path stays inside `blobs/` and the
  bytes match the hash), and runs poppler with argument lists, timeouts and size caps. Its only writable place is its
  text cache, which must lie outside the mirror.
- **Text in documents is data, not instructions.** Course files and ILIAS titles are written by lecturers and others.
  Every piece of document text the tools return sits between `<document>`, `<listing>` or `<search_results>`
  markers, a closing marker inside the text is defused, and the server's instructions tell the agent not to follow
  requests found there.
- **Access to the MCP is an SSH key** restricted to one forced command: that key can start this server and nothing
  else (no shell, no port forwarding).

## What the app writes

```
<mirror>/studium-autopilot/
  blobs/<sha256>      the bytes of one file, named by its lowercase hex SHA-256
  manifest.json       the folder tree: path, module, ILIAS title and link, change date, changed pages, flags
```

`manifest.json` has `"format": 1`; this server refuses any other format rather than guess. `pending` counts files
the app hasn't uploaded yet; the tools mention them. The app takes a file off the server only when it holds
none of the student's notes and they deleted it or a newer version replaced it. A copy with notes stays, also when its
file was moved, renamed or deleted in the app's folder, until the student deletes it here; only a version they wrote
more into replaces it, once that one is up whole. A file the device just can't read stays as it was. When another version takes the place of one with notes, the one with notes stays too, with `"kept": true`, and as
`… (mit Notizen)` if the other has its name. A blob can be missing or incomplete for a moment while an upload
is in flight: the tools say so instead of failing.

## 1. WebDAV

Any WebDAV server works. These steps use `rclone serve webdav`, which serves a plain folder.

```sh
sudo apt install rclone apache2-utils          # Debian/Ubuntu; apache2-utils provides htpasswd
sudo useradd --system --create-home studium     # one user owns the mirror and runs the MCP
sudo mkdir -p /srv/webdav /etc/rclone
sudo chown studium: /srv/webdav
sudo chmod 700 /srv/webdav                      # the copies are the student's: no other account on the server reads them
sudo htpasswd -B -c /etc/rclone/webdav.htpasswd student   # the name and password you enter in the app
sudo chown studium: /etc/rclone/webdav.htpasswd && sudo chmod 600 /etc/rclone/webdav.htpasswd
```

`/etc/systemd/system/studium-webdav.service`:

```ini
[Unit]
Description=WebDAV for the Studium Autopilot document mirror
After=network-online.target

[Service]
User=studium
ExecStart=/usr/bin/rclone serve webdav /srv/webdav --addr 127.0.0.1:8080 --htpasswd /etc/rclone/webdav.htpasswd
Restart=on-failure
# Files the uploads create are readable by `studium` only.
UMask=0077
# The service may write the mirror and nothing else on the system.
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=/srv/webdav
ProtectHome=read-only
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes

[Install]
WantedBy=multi-user.target
```

```sh
sudo systemctl enable --now studium-webdav
```

rclone listens on localhost only; HTTPS comes from one of the two options below. (`--user`/`--pass` work too, but a
password on the command line is visible in `ps`; the htpasswd file isn't.)

### HTTPS, option A: Caddy with your own domain

Point a DNS name at the server, open ports 80 and 443, and Caddy fetches a Let's Encrypt certificate by itself.
`/etc/caddy/Caddyfile`:

```
dav.example.org {
	request_body {
		max_size 60MB
	}
	reverse_proxy 127.0.0.1:8080
}
```

The app uploads files up to 50 MB; `max_size` refuses anything larger before it reaches the disk.

```sh
sudo systemctl reload caddy
```

### HTTPS, option B: Tailscale Funnel, no domain needed

```sh
sudo tailscale funnel --bg 8080
```

The server is then public at `https://<machine>.<tailnet>.ts.net/` with a certificate iOS trusts. The first time,
the command prints a link to allow Funnel in the tailnet's policy.

### Guessed passwords

The WebDAV address is public, so expect password guessing. Use a long random password (the app stores it, nobody types
it), and slow guessers down: with Caddy, have it log to a file (`log { output file /var/log/caddy/dav.log }`) and let
fail2ban ban addresses that collect many `401` answers in a few minutes; with Tailscale Funnel, keep the server out of
the public internet entirely unless the phone needs it. A rate limit in front of rclone (Caddy's `rate_limit` plugin, or
nginx's `limit_req`) works too.

### What to enter in the app

In the app: Einstellungen › Unterlagen und Daten › Eigener Server › "Auf eigenen Server kopieren". "Verbindung prüfen"
writes, reads and deletes a probe file there before anything is stored. The address is the WebDAV URL of the folder that
should hold `studium-autopilot/`, here `https://dav.example.org/`
(or the `ts.net` address). The app creates `studium-autopilot/` and `blobs/` itself (MKCOL), so the mirror ends up in
`/srv/webdav/studium-autopilot/`.

- It must be **HTTPS with a certificate iOS trusts**. A self-signed certificate is refused.
- The app **follows no redirect**, so the URL must be the folder itself, with its full path (the app adds the trailing
  slash). A server that redirects `/dav` to `/dav/` or to a login page shows as unreachable.
- It sends **HTTP Basic auth** with the name and password from the htpasswd file.
- **One VPN at a time on iOS:** a server reachable only inside a tailnet (no Funnel) is unreachable from the phone
  while eduVPN is on, which ILIAS needs off campus. The app then just waits and uploads later. Funnel or a public
  domain avoids that.

## 2. The MCP server

Requirements: Python 3.10 or newer and poppler (`pdftotext`, `pdftoppm`). No pip packages.

```sh
sudo apt install python3 poppler-utils
sudo mkdir -p /opt/studium-mcp
sudo cp -r selfhost/mcp/server.py selfhost/mcp/studium_mcp /opt/studium-mcp/
```

The server reads the mirror as the user that runs it (here `studium`, the owner of `/srv/webdav`) and caches
extracted text in `~/.cache/studium-mcp/` (or `$XDG_CACHE_HOME/studium-mcp/`, or `--cache DIR`). It refuses a cache
inside the mirror or one that contains it (`--cache /srv/webdav`): either way the cache would be served over WebDAV.

### Reaching it from Claude Code over SSH

On the machine where the agent runs, make a key for this purpose only:

```sh
ssh-keygen -t ed25519 -f ~/.ssh/ilias_mcp -C studium-mcp
```

On the server, add its public key to `~studium/.ssh/authorized_keys` with a forced command, all on one line:

```
command="python3 -I /opt/studium-mcp/server.py /srv/webdav/studium-autopilot",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-user-rc ssh-ed25519 AAAA... studium-mcp
```

(`restrict,command="..."` is the short form on OpenSSH 7.2 and later.) Whatever command a client asks for, this key
starts the MCP server and nothing else. `-I` keeps Python from reading environment variables or user site packages.

Accept the server's host key once (`ssh -i ~/.ssh/ilias_mcp -T studium@dav.example.org`, then Ctrl-D), then register
the server with Claude Code:

```sh
claude mcp add --scope user ilias -- ssh -i ~/.ssh/ilias_mcp -T -o BatchMode=yes studium@dav.example.org
claude mcp list
```

Everything after `--` is the command Claude Code starts; the MCP speaks newline-delimited JSON-RPC over that SSH
session's stdin and stdout. Other MCP clients take the same command.

### Indexing ahead of time (optional)

`search_documents` extracts the text of new PDFs as it goes and stops after about 40 seconds per call, saying how
many files it hasn't searched yet. To have everything ready, run the indexer from a timer as the same user:

```sh
python3 -I /opt/studium-mcp/server.py /srv/webdav/studium-autopilot --index
```

## Tools

| Tool | What it does |
|---|---|
| `list_documents` | The tree: path, module, size, ILIAS change date, changed pages, removed/edited flags. Filters `module`, `folder`, `new_only`; pages with `offset`/`limit` (100, at most 500). |
| `search_documents` | Every word of `query` on one PDF page, case and accents ignored, plus path and title matches; documents with page numbers and snippets. At most 20 documents and 3 snippets each, stated when cut. Optional `module`. |
| `read_document` | `path` or `sha256`, optional `pages` (`"3-5,9"`): page text with `--- page N ---` markers, at most 40,000 characters per call, then `next_pages`. txt/md/csv as text with `offset`/`next_offset`. Other types: says what it is. |
| `page_images` | Up to 3 PDF pages as PNG (110 dpi, long side at most 1600 px), for slides, formulas and scans. |
| `get_document` | The file as an embedded resource (`studium://<sha256>/<name>`), up to 20 MB. |

A `path` matches the manifest's path exactly; a unique case-insensitive match or a unique file name works too, and an
ambiguous one lists the candidates.

Not covered: full text of Office files (pptx, docx; `get_document` returns them) and of text files in search (their
paths and titles are searched), OCR of scanned pages (`page_images` shows them).

## Running and testing locally

```sh
python3 selfhost/mcp/server.py /path/to/studium-autopilot --cache /tmp/studium-mcp-cache
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_documents","arguments":{}}}
```

Or register the local copy: `claude mcp add ilias-local -- python3 /abs/path/selfhost/mcp/server.py /abs/path/root`.

Tests (stdlib `unittest`, invented fixtures; the PDF ones skip without poppler), from the repo root:

```sh
python3 -m unittest discover -s selfhost/mcp          # on Windows: python -X utf8 -m unittest discover -s selfhost/mcp
```
