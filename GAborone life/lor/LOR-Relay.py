#!/usr/bin/env python3
"""LOR Live single-station relay. Run with Python 3.9+ on the host computer.
No dependencies. Only the loopback address is used for browser requests.
"""
import base64, hashlib, json, re, secrets, socket, ssl, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "link.zeno.fm"
PORT = 9756
PIN = secrets.token_hex(6)
slot = threading.Lock()

def exact(f, count):
    data = f.read(count)
    if len(data) != count:
        raise EOFError()
    return data

def read_frame(f):
    op, size = exact(f, 2)
    if op not in (129, 130, 136, 137, 138) or not size & 128:
        raise ValueError()
    size &= 127
    if size == 127:
        raise ValueError()
    if size == 126:
        size = int.from_bytes(exact(f, 2), "big")
    if size > 32768:
        raise ValueError()
    mask = exact(f, 4)
    return op, bytes(n ^ mask[i % 4] for i, n in enumerate(exact(f, size)))

def send(sock, text, op=129):
    payload = text.encode() if isinstance(text, str) else text
    sock.sendall(bytes((op, len(payload))) + payload)

def station(config):
    mount = config.get('mount','')
    if not re.fullmatch(r'[a-zA-Z0-9_.-]{1,150}',mount):
        raise ValueError()
    user, password = config['user'], config['pass']
    if not user or not password or ':' in user or len(user)>70 or len(password)>256:
        raise ValueError()
    tls = config.get('tls') is True
    port = 443 if tls else 80
    dest = socket.create_connection((HOST,port), timeout=9)
    try:
        if tls:
            dest = ssl.create_default_context().wrap_socket(dest,server_hostname=HOST)
        token = base64.b64encode((user+':'+password).encode()).decode()
        header = (f'SOURCE /{mount} ICE/1.0\r\nHost: {HOST}:{port}\r\n'
                  f'Authorization: Basic {token}\r\nUser-Agent: LOR/1.0\r\n'
                  'Content-Type: audio/mpeg\r\nIce-Name: Lobatse Radio\r\n'
                  'Ice-Bitrate: 128\r\nIce-Public: 0\r\n\r\n')
        dest.sendall(header.encode('ascii'))
        with dest.makefile('rb') as reader:
            response = reader.readline(1024)
        if not re.match(rb'^(HTTP/1\.[01]|ICE/1\.0|ICY) 200(?: |\r|\n)',response):
            raise PermissionError()
        return dest
    except Exception:
        dest.close()
        raise

class Relay(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_GET(self):
        self.close_connection = True
        if (self.headers.get('Host') != f'127.0.0.1:{PORT}' or
            self.headers.get('Origin') not in ('https://gabz.stream','https://www.gabz.stream') or
            self.path != '/lor' or self.headers.get('Upgrade','').lower() != 'websocket'):
            return self.send_error(403)
        key = self.headers.get('Sec-WebSocket-Key','')
        if not re.fullmatch('[a-zA-Z0-9+/]{22}==', key):
            return self.send_error(400)
        accept = hashlib.sha1((key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()
        self.protocol_version = 'HTTP/1.1'
        self.send_response(101,'Switching Protocols')
        self.send_header('Upgrade','websocket')
        self.send_header('Connection','Upgrade')
        self.send_header('Sec-WebSocket-Accept',base64.b64encode(accept).decode())
        self.end_headers()
        sock = self.connection
        sock.settimeout(12)
        if not slot.acquire(False):
            return send(sock,'Relay busy. Disconnect the other tab first.')
        try:
            op, data = read_frame(self.rfile)
            if op != 129 or not secrets.compare_digest(data,PIN.encode()):
                return send(sock,'Incorrect pairing code. Check the relay window.')
            send(sock,'paired')
            op, data = read_frame(self.rfile)
            if op != 129 or len(data)>2048:
                raise ValueError()
            with station(json.loads(data)) as out:
                del data
                send(sock,'ready')
                print('Zeno accepted the broadcast.',flush=True)
                while True:
                    op, data = read_frame(self.rfile)
                    if op == 136:
                        send(sock,b'',136)
                        break
                    if op==137 and len(data)<=125:
                        send(sock,data,138)
                    elif op==130:
                        out.sendall(data)
                    else:
                        raise ValueError()
        except PermissionError:
            send(sock,'Zeno declined the source. Check mount, username, password and other encoders.')
        except (ValueError,KeyError,TypeError,AttributeError):
            send(sock,'Invalid broadcast settings.')
        except (EOFError,OSError):
            try:
                send(sock,'Station connection failed. Check network and port settings.')
            except OSError:
                pass
        finally:
            slot.release()
            print('Disconnected. Ready for another connection.',flush=True)

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',PORT),Relay) as server:
        print('LOR Live – keep this window open. Press Ctrl+C to quit.')
        print('Open https://gabz.stream/lor/ and click Broadcast.')
        print('Pairing code:', PIN,flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
