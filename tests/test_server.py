"""HTTP bridge tests against a real loopback server."""

import json
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from server import HOST, Handler


@pytest.fixture(scope="module")
def base():
    server = ThreadingHTTPServer((HOST, 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://{HOST}:{server.server_address[1]}"
    server.shutdown()


def post(url: str, body: bytes, origin: str | None, ctype: str = "application/json"):
    headers = {"Content-Type": ctype} | ({"Origin": origin} if origin else {})
    try:
        with urllib.request.urlopen(urllib.request.Request(url, body, headers)) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)


def test_same_origin_run_succeeds(base):
    status, body = post(base + "/api/run", b'{"source": "int main(void){return 0;}"}', base)
    assert status == 200 and body["status"] == "ok"


def test_foreign_or_missing_origin_is_refused(base):
    assert post(base + "/api/run", b'{"source": ""}', "http://evil.example")[0] == 403
    assert post(base + "/api/run", b'{"source": ""}', None)[0] == 403
    assert post(base + "/api/run", b'{"source": ""}', base, "text/plain")[0] == 415
    assert post(base + "/api/run", b"not json", base)[0] == 400


def test_examples_are_served_with_sources(base):
    with urllib.request.urlopen(base + "/api/examples") as r:
        examples = json.load(r)
    assert [e["id"] for e in examples][:2] == ["hello", "square"]
    assert all('#include "fbtm.h"' in e["source"] for e in examples)
