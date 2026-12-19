"""Runs the simulator on this computer: python tools/serve.py [port], then open http://localhost:8790
   python tools/serve.py --lan   also lets phones and tablets on the same Wi-Fi open it"""
import functools
import http.server
import os
import socket
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAN = '--lan' in sys.argv
ARGS = [a for a in sys.argv[1:] if a != '--lan']
PORT = int(ARGS[0]) if ARGS else int(os.environ.get('PORT', 8790))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.lua': 'text/plain', '.json': 'application/json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


print(f'Duel Simulator: http://localhost:{PORT}')
if LAN:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1)); ip = s.getsockname()[0]
    except OSError:
        ip = 'this computer\'s address'
    finally:
        s.close()
    print(f'On a phone or tablet on the same Wi-Fi: http://{ip}:{PORT}  (allow Python through the firewall if Windows asks)')
http.server.ThreadingHTTPServer(('0.0.0.0' if LAN else '127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
