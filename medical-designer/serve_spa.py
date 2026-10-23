from __future__ import annotations

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class SpaHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        target = Path(self.directory) / self.path.split("?", 1)[0].lstrip("/")
        if self.path.split("?", 1)[0] != "/" and not target.exists():
            self.path = "/index.html"
        super().do_GET()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", required=True)
    parser.add_argument("--port", type=int, default=18999)
    args = parser.parse_args()
    handler = lambda *a, **kw: SpaHandler(*a, directory=args.directory, **kw)
    ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()


if __name__ == "__main__":
    main()
