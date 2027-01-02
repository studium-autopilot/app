"""The test's servers on this machine: HTTPS/WebDAV on 443, IMAP on 993, SMTP with STARTTLS on 587. The certificate follows the
name asked for. One line per connection: which name, whether the handshake was finished, what was asked."""
import os, socket, ssl, sys, threading

certs, log_path = sys.argv[1], sys.argv[2]
ports = [int(p) for p in sys.argv[3:6]] or [443, 993, 587]
lock = threading.Lock()

def log(line):
    with lock, open(log_path, "a") as f: f.write(line + "\n")

def context(name):
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    path = f"{certs}/{name}.pem"
    c.load_cert_chain(path if os.path.exists(path) else f"{certs}/fallback.pem")
    return c

def secure(raw, default):
    asked = {"name": default}
    def pick(sock, name, _):
        if name: asked["name"] = name; sock.context = context(name)
    c = context(default); c.sni_callback = pick
    try:
        tls = c.wrap_socket(raw, server_side=True)
        tls.settimeout(8)
        return tls, asked["name"]
    except Exception as e:
        log(f"{asked['name']} REFUSED {getattr(e, 'reason', None) or type(e).__name__}")
        return None, asked["name"]

def https(raw):
    tls, name = secure(raw, "fallback")
    if not tls: return
    asked, f = False, tls.makefile("rb")
    try:
        while True:
            head = f.readline().decode().split()
            if len(head) < 2:
                if not asked: log(f"{name} LEFT-WITHOUT-A-REQUEST")
                break
            asked = True
            length = 0
            while (line := f.readline().decode().strip()):
                k, _, v = line.partition(":")
                if k.lower() == "content-length": length = int(v)
            body = f.read(length) if length else b""
            method, path = head[0], head[1]
            log(f"{name} ACCEPTED {method} {path.split('?')[0]}")
            answer = b""
            if method == "MKCOL": status = "201 Created"
            elif method == "PUT": STORE[name + path] = body; status = "201 Created"
            elif method == "GET" and name + path in STORE: status, answer = "200 OK", STORE[name + path]
            elif method == "DELETE" and STORE.pop(name + path, None) is not None: status = "204 No Content"
            else: status = "404 Not Found"
            size = "" if status.startswith("204") else f"Content-Length: {len(answer)}\r\n"
            tls.sendall(f"HTTP/1.1 {status}\r\n{size}\r\n".encode() + answer)
    except Exception as e:
        # TLS 1.3: a client that refuses the certificate says so only after the server's side of the handshake.
        log(f"{name} REFUSED {getattr(e, 'reason', None) or type(e).__name__}")
STORE = {}

def imap(raw):
    tls, name = secure(raw, "mailserv.uni-tuebingen.de")
    if not tls: return
    try:
        tls.sendall(b"* OK probe ready\r\n")
        for line in tls.makefile("rb"):
            tag, command = (line.decode().split() + ["", ""])[:2]
            log(f"{name}:993 ACCEPTED {command}")
            tls.sendall((b"* CAPABILITY IMAP4rev1 IDLE\r\n" if command == "CAPABILITY" else b"* BYE\r\n") + f"{tag} OK done\r\n".encode())
            if command == "LOGOUT": break
    except Exception as e: log(f"{name}:993 REFUSED {getattr(e, 'reason', None) or type(e).__name__}")

def smtp(raw):
    raw.sendall(b"220 probe\r\n"); raw.recv(500); raw.sendall(b"250-probe\r\n250 STARTTLS\r\n"); raw.recv(500); raw.sendall(b"220 go\r\n")
    tls, name = secure(raw, "smtpserv.uni-tuebingen.de")
    if not tls: return
    try:
        for line in tls.makefile("rb"):
            log(f"{name}:587 ACCEPTED {line.decode().split()[0]}")
            tls.sendall(b"221 bye\r\n" if line.startswith(b"QUIT") else b"250-probe\r\n250 AUTH PLAIN\r\n")
    except Exception as e: log(f"{name}:587 REFUSED {getattr(e, 'reason', None) or type(e).__name__}")

def listen(port, handle):
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", port)); s.listen(20)
    while True:
        c, _ = s.accept(); c.settimeout(15)
        threading.Thread(target=handle, args=(c,), daemon=True).start()
for p, h in zip(ports[1:], (imap, smtp)): threading.Thread(target=listen, args=(p, h), daemon=True).start()
listen(ports[0], https)
