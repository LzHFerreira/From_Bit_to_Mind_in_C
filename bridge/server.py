"""Loopback-only HTTP bridge: serves web/, lists examples, runs one program at a time.

Usage: python3 bridge/server.py [port]   (default 8017)
"""

import json
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from runner import MAX_SOURCE_BYTES, ROOT, run_program

HOST = "127.0.0.1"
BUSY = threading.Lock()


def load_examples() -> list:
    catalog = json.loads((ROOT / "examples" / "catalog.json").read_text())
    return [item | {"source": (ROOT / "examples" / item["file"]).read_text()} for item in catalog]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "web"), **kwargs)

    def _send_json(self, status: int, body) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/examples":
            return self._send_json(200, load_examples())
        return super().do_GET()

    def _refusal(self):
        """Reject requests not made by this page on this loopback origin."""
        port = self.connection.getsockname()[1]
        hosts = {f"{HOST}:{port}", f"localhost:{port}"}
        host = self.headers.get("Host", "")
        if host not in hosts or self.headers.get("Origin") != f"http://{host}":
            return 403, "Requests must come from the FBTM page on this loopback origin."
        if self.headers.get("Content-Type") != "application/json":
            return 415, "Content-Type must be application/json."
        if int(self.headers.get("Content-Length") or 0) > 4 * MAX_SOURCE_BYTES:
            return 413, "Request too large."
        return None

    def do_POST(self):
        if self.path != "/api/run":
            return self._send_json(404, {"error": "not found"})
        refusal = self._refusal()
        if refusal:
            return self._send_json(refusal[0], {"error": refusal[1]})
        try:
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"] or 0)))
        except ValueError:
            body = None
        if not isinstance(body, dict) or not isinstance(body.get("source"), str):
            return self._send_json(400, {"error": "Body must be {\"source\": string}."})
        if not BUSY.acquire(blocking=False):
            return self._send_json(409, {"error": "Another program is still running."})
        try:
            return self._send_json(200, run_program(body["source"]))
        finally:
            BUSY.release()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8017
    server = ThreadingHTTPServer((HOST, port), Handler)
    print(f"From Bit to Mind: http://{HOST}:{port}/  (trusted local code only)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
