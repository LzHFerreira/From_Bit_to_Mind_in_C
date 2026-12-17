"""Loopback-only HTTP bridge: serves web/, lists examples, runs one program at a time.

Usage: python3 bridge/server.py [--port 8017] [--approved-only]
--approved-only refuses edited source: only catalog examples with validated
parameters run (the child-facing / restricted configuration).
"""

import argparse
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from runner import (
    COMPILE_SECONDS,
    MAX_OUTPUT_BYTES,
    MAX_SOURCE_BYTES,
    ROOT,
    RUN_SECONDS,
    run_program,
)

HOST = "127.0.0.1"
BUSY = threading.Lock()
CONFIG = {"approved_only": False}
LIMITS = {"source_bytes": MAX_SOURCE_BYTES, "operations": 10_000, "run_seconds": RUN_SECONDS,
          "compile_seconds": COMPILE_SECONDS, "output_bytes": MAX_OUTPUT_BYTES}


def load_examples() -> list:
    catalog = json.loads((ROOT / "examples" / "catalog.json").read_text())
    return [item | {"source": (ROOT / "examples" / item["file"]).read_text()} for item in catalog]


def program_for(body) -> tuple[str | None, str]:
    """The source to run for a request body, or None and the reason it is refused."""
    if not isinstance(body, dict):
        return None, "Body must be a JSON object."
    if "source" in body:
        if CONFIG["approved_only"]:
            return None, "This studio runs approved examples only (--approved-only)."
        return (body["source"], "") if isinstance(body["source"], str) else (None, "source must be a string.")
    example = next((e for e in load_examples() if e["id"] == body.get("example")), None)
    return (example["source"], "") if example else (None, "Unknown example.")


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
        if self.path == "/api/config":
            return self._send_json(200, CONFIG | {"limits": LIMITS})
        return super().do_GET()

    def _refusal(self):
        """Reject requests not made by this page on this loopback origin."""
        port = self.connection.getsockname()[1]
        host = self.headers.get("Host", "")
        if host not in {f"{HOST}:{port}", f"localhost:{port}"} or self.headers.get("Origin") != f"http://{host}":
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
        source, reason = program_for(body)
        if source is None:
            return self._send_json(403 if "approved" in reason else 400, {"error": reason})
        if not BUSY.acquire(blocking=False):
            return self._send_json(409, {"error": "Another program is still running."})
        try:
            params = body.get("params") if isinstance(body, dict) else None
            return self._send_json(200, run_program(source, params))
        finally:
            BUSY.release()


def main() -> None:
    parser = argparse.ArgumentParser(description="From Bit to Mind local studio")
    parser.add_argument("--port", type=int, default=8017)
    parser.add_argument("--approved-only", action="store_true", help="refuse edited source")
    args = parser.parse_args()
    CONFIG["approved_only"] = args.approved_only
    server = ThreadingHTTPServer((HOST, args.port), Handler)
    mode = "approved examples only" if args.approved_only else "trusted local code"
    print(f"From Bit to Mind: http://{HOST}:{args.port}/  ({mode})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
