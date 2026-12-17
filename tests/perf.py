"""Performance baseline: compile, run, transfer and memory for representative workloads.

Usage: python3 tests/perf.py [base_url]   (HTTP rows need a running server)
Prints measurements only; nothing here is a pass/fail gate.
"""

import json
import os
import resource
import statistics
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from runner import ROOT, run_program

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8017"
LARGE = '#include "fbtm.h"\nint main(void) {\n  for (int i = 0; i < 4995; i++) { forward(i % 300); right(121.5); }\n  return 0;\n}\n'
WORKLOADS: list[tuple[str, str, dict]] = [(name, (ROOT / "examples" / f"{name}.c").read_text(), {}) for name in
             ["hello", "square", "flower", "spiral", "tree", "world"]]
WORKLOADS += [("tree depth 10", (ROOT / "examples" / "tree.c").read_text(), {"depth": 10}), ("large 9,990 ops", LARGE, {})]


def measure(source, params, repeats=5):
    rows, result = [], {}
    for _ in range(repeats):
        started = time.perf_counter()
        result = run_program(source, params)
        rows.append((result["compile_ms"], result["run_ms"], (time.perf_counter() - started) * 1000))
        assert result["ok"], result["status"]
    median = [statistics.median(col) for col in zip(*rows, strict=True)]
    return median, result


def over_http(body):
    request = urllib.request.Request(BASE + "/api/run", json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "Origin": BASE})
    started = time.perf_counter()
    with urllib.request.urlopen(request) as response:
        data = response.read()
    total = (time.perf_counter() - started) * 1000
    result = json.loads(data)
    return total - result["compile_ms"] - result["run_ms"], len(data)


def main():
    print(f"{'workload':18} {'compile':>8} {'run':>6} {'total':>7} {'events':>7} {'rec bytes':>10} {'json bytes':>10}")
    for name, source, params in WORKLOADS:
        (compile_ms, run_ms, total), result = measure(source, params)
        print(f"{name:18} {compile_ms:7.0f}ms {run_ms:4.0f}ms {total:5.0f}ms {len(result['events']):7} "
              f"{result['events_bytes']:10} {len(json.dumps(result)):10}")
    repeated, temp = [], Path(tempfile.gettempdir())
    dirs, fds = len(list(temp.glob("fbtm-*"))), len(os.listdir("/proc/self/fd"))
    for _ in range(30):
        repeated.append(measure(WORKLOADS[1][1], {}, repeats=1)[0][2])
    print(f"30 repeated square runs: median {statistics.median(repeated):.0f} ms, max {max(repeated):.0f} ms; "
          f"temp dirs {dirs} -> {len(list(temp.glob('fbtm-*')))}, open fds {fds} -> {len(os.listdir('/proc/self/fd'))}")
    print(f"peak RSS of any compiler or program child: {resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024:.1f} MiB")
    try:
        for label, body in [("square", {"example": "square"}), ("tree depth 10", {"example": "tree", "params": {"depth": 10}})]:
            overhead, size = over_http(body)
            print(f"HTTP {label}: bridge read+validate+serialize+transfer {overhead:.0f} ms for {size} bytes")
    except OSError as error:
        print(f"HTTP rows skipped: {error}")


if __name__ == "__main__":
    main()
