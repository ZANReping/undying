"""Local R30 launcher. Requires only Python 3.8+ and a WebGL browser."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser


GAME = 'Undying.html'
PAGES = (GAME, 'Undying-r30-preview.html', 'Undying-r29-preview.html', 'Undying-fit.html', 'gallery.html')
DEFAULT_PORT = 18729


class PageHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.page(send=True)

    def do_HEAD(self):
        self.page(send=False)

    def page(self, send):
        if self.headers.get('Host') not in self.server.allowed_hosts:
            self.send_error(400)
            return
        # Trial links contain a query string. Never resolve request paths
        # against the filesystem or expose the surrounding directory.
        path = self.path.partition('?')[0]
        content = self.server.pages.get(path)
        if content is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.end_headers()
        if send:
            try:
                self.wfile.write(content)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def log_message(self, *args):
        pass


def create_server(folder, port):
    pages = {}
    for name in PAGES:
        file = folder / name
        if file.is_file() and not file.is_symlink():
            pages['/' + name] = file.read_bytes()
    if '/' + GAME not in pages:
        raise FileNotFoundError('请将压缩包完整解压，确保 start.py 和 Undying.html 在同一目录。')
    pages['/'] = pages['/' + GAME]
    server = ThreadingHTTPServer(('127.0.0.1', port), PageHandler)
    server.pages = pages
    server.allowed_hosts = {'127.0.0.1:' + str(server.server_port),
                            'localhost:' + str(server.server_port)}
    return server


def main():
    parser = argparse.ArgumentParser(description='从本机打开不死实验 R29 离线版')
    parser.add_argument('--no-browser', action='store_true', help='只显示本机地址')
    parser.add_argument('--port', type=int, default=DEFAULT_PORT, help='本机端口，默认 18729')
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error('端口超出范围')
    try:
        server = create_server(Path(__file__).resolve().parent, args.port)
    except FileNotFoundError as exc:
        parser.exit(1, str(exc) + '\n')
    except OSError as exc:
        parser.exit(1, f'无法启动本机服务。请检查文件权限及端口 {args.port} 是否被占用。\n{exc}\n')
    with server:
        base = f'http://127.0.0.1:{server.server_port}/'
        print('不死实验 R29', base, flush=True)
        for label, file in [('实机指南', PAGES[1]), ('试穿对比', PAGES[2])]:
            if '/' + file in server.pages:
                print(label, base + file)
        print('请保持此窗口打开。按 Ctrl+C 结束。', flush=True)
        if not args.no_browser:
            try:
                webbrowser.open(base)
            except (webbrowser.Error, OSError):
                print('请用浏览器访问上面的本机地址。', file=sys.stderr)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
