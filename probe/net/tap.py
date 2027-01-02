# Stands between the virtual Windows and the internet: writes every request, readable, and marks the ones that carry a word from the cards. What can't be opened is listed as unread.
import base64, gzip, json, os, re, time, urllib.parse, zlib
WORDS = ['quarzlibelle', 'nebelkrokodil', 'zimtfagott', 'tintenwombat', 'mondgurke', '7731998244', 'probe.real', 'studiumautopilot', 'studium autopilot', '3e9c1f52']
out = open(os.environ['FLOWS'], 'a', encoding='utf-8'); closed = set()
def log(**k): out.write(json.dumps({'t': round(time.time(), 1), **k}) + '\n'); out.flush()
def texts(b, deep=2):
    s = b.decode('latin1'); yield 'plain', s; yield 'utf16', s.replace('\0', ''); yield 'url', urllib.parse.unquote(urllib.parse.unquote(s))
    for open_ in (gzip.decompress, zlib.decompress, lambda x: zlib.decompress(x, -15)):
        try: yield from (('packed ' + k, v) for k, v in texts(open_(b), 0)); break
        except Exception: pass
    if deep:
        for m in re.findall(r'[A-Za-z0-9+/_-]{16,}', urllib.parse.unquote(s)):
            for cut in range(4):
                try: d = base64.b64decode(m[cut:].replace('-', '+').replace('_', '/') + '===')
                except Exception: continue
                yield from (('base64 ' + k, v) for k, v in texts(d, 0))
def hits(b): return sorted({f'{w} ({k})' for k, v in texts(b) for w in WORDS if w in v.lower()})
def body(r):
    try: return r.content or b''
    except Exception: return r.raw_content or b''
def request(f):
    b = body(f.request); head = (f.request.pretty_url + '\n' + '\n'.join(f'{k}: {v}' for k, v in f.request.headers.items())).encode()
    log(kind='http', port=f.client_conn.peername[1], host=f.request.pretty_host, method=f.request.method, head=head.decode('latin1'), size=len(b), body=base64.b64encode(b[:2_000_000]).decode(), hits=hits(head) + hits(b))
def websocket_message(f):
    m = f.websocket.messages[-1]
    if m.from_client: log(kind='socket', port=f.client_conn.peername[1], host=f.request.pretty_host, size=len(m.content), body=base64.b64encode(m.content).decode(), hits=hits(m.content))
def name(d): return (d.client_hello.sni if hasattr(d, 'client_hello') else d.conn.sni) or str((d.context.server.address or ['?'])[0])
def tls_clienthello(d):
    if name(d) in closed: d.ignore_connection = True
def tls_failed_client(d): closed.add(name(d)); log(kind='unread', port=d.context.client.peername[1], host=name(d), why=str(d.conn.error))
def tcp_end(f): log(kind='tcp', port=f.client_conn.peername[1], host=f.client_conn.sni or str(f.server_conn.address), sent=sum(len(m.content) for m in f.messages if m.from_client), got=sum(len(m.content) for m in f.messages if not m.from_client), hits=hits(b''.join(m.content for m in f.messages if m.from_client)))
def udp_end(f): tcp_end(f)
