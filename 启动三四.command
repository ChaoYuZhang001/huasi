#!/bin/sh
cd "$(dirname "$0")" || exit 1
exec /usr/bin/env python3 - "$@" <<'PY'
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
import hashlib
import sys
import webbrowser

folder = Path.cwd()
identity = hashlib.sha256(str(folder).encode()).hexdigest()[:20]
class GameFiles(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("X-Sansi-Game", identity)
        super().end_headers()

    def log_message(self, format, *args):
        pass

if not (folder / "index.html").is_file():
    sys.exit("没有找到游戏文件。请先完整解压，再启动《三四》。")
for port in range(8838, 8850):
    url = f"http://127.0.0.1:{port}/"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), GameFiles)
    except OSError:
        try:
            with urlopen(url, timeout=.4) as response:
                if response.headers.get("X-Sansi-Game") == identity:
                    if "--no-browser" not in sys.argv:
                        webbrowser.open(url)
                    sys.exit(0)
        except (URLError, OSError):
            pass
        continue
    print("《三四 · 天衡之局》已启动。", url, "\n关闭这个窗口即可退出本地服务。", flush=True)
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    break
else:
    sys.exit("本地游戏端口正在使用。请关闭旧的试玩窗口后重试。")
PY
