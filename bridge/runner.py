"""Compile and run one trusted drawing program within fixed resource budgets.

Not a security sandbox: limits bound mistakes, they do not contain hostile code.
"""

import json
import os
import signal
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT / "build" / "libfbtm.a"
MAX_SOURCE_BYTES = 32 * 1024
MAX_OUTPUT_BYTES = 256 * 1024
MAX_EVENTS = 10_000
COMPILE_SECONDS = 15
RUN_SECONDS = 3
FILE_LIMIT = 8 * 1024 * 1024  # events file and captured output, per file
CC = os.environ.get("FBTM_CC", "gcc")


def _limited(cmd: list[str], cpu_seconds: int, memory: int) -> list[str]:
    """Prefix cmd with util-linux prlimit so limits apply before the program starts."""
    return ["/usr/bin/prlimit", f"--cpu={cpu_seconds}", f"--as={memory}", f"--fsize={FILE_LIMIT}",
            "--core=0", "--", *cmd]


def _execute(cmd, seconds, work, env=None):
    """Run cmd without a shell; return (exit code, bounded output, timed out, ms)."""
    started = time.perf_counter()
    with open(work / "output.txt", "wb") as out:
        proc = subprocess.Popen(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=out,
                                stderr=subprocess.STDOUT, start_new_session=True)
        try:
            code, timed_out = proc.wait(timeout=seconds), False
        except subprocess.TimeoutExpired:
            code, timed_out = None, True
        try:
            os.killpg(proc.pid, signal.SIGKILL)  # also reaps any children it left behind
        except ProcessLookupError:
            pass
        code = proc.wait() if code is None else code
    ms = round((time.perf_counter() - started) * 1000, 1)
    with open(work / "output.txt", "rb") as f:
        text = f.read(MAX_OUTPUT_BYTES + 1)
    output = text[:MAX_OUTPUT_BYTES].decode(errors="replace")
    if len(text) > MAX_OUTPUT_BYTES:
        output += "\n[output truncated at 256 KiB]"
    return code, output, timed_out, ms


def _read_events(path: Path):
    events: list[dict] = []
    if not path.exists():
        return events
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if len(events) > MAX_EVENTS + 1:
                break
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                events.append({"op": "error", "code": "malformed_event"})
                break
    return events


def _status(code, timed_out, events):
    last = events[-1] if events else {}
    if timed_out or code == -signal.SIGXCPU:
        return "timeout"
    if last.get("op") == "error":
        return last.get("code", "error")
    if code == -signal.SIGXFSZ:
        return "output_limit"
    if code < 0:
        return "crashed:" + signal.Signals(-code).name
    if code != 0:
        return f"exit_status:{code}"
    return "ok"


def run_program(source: str) -> dict:
    data = source.encode()
    if len(data) > MAX_SOURCE_BYTES:
        return {"stage": "rejected", "status": "source_too_large", "ok": False,
                "diagnostics": f"Source is {len(data)} bytes; the limit is {MAX_SOURCE_BYTES}."}
    if not LIBRARY.exists():
        return {"stage": "rejected", "status": "not_built", "ok": False,
                "diagnostics": f"{LIBRARY} is missing; run: cmake --build build"}
    with tempfile.TemporaryDirectory(prefix="fbtm-") as tmp:
        work = Path(tmp)
        (work / "program.c").write_bytes(data)
        cmd = [CC, "-std=c17", "-O1", "-Wall", "-Wextra", "-fdiagnostics-color=never",
               "-I", str(ROOT / "include"), "program.c", str(LIBRARY), "-lm", "-o", "program"]
        code, diagnostics, timed_out, compile_ms = _execute(_limited(cmd, COMPILE_SECONDS + 1, 2 << 30), COMPILE_SECONDS, work)
        result = {"compiler": CC, "diagnostics": diagnostics, "compile_ms": compile_ms}
        if timed_out or code != 0:
            return result | {"stage": "compile", "ok": False,
                             "status": "compile_timeout" if timed_out else "compile_error"}
        env = {"FBTM_EVENT_FILE": str(work / "events.jsonl"), "PATH": "/usr/bin"}
        code, output, timed_out, run_ms = _execute(_limited(["./program"], RUN_SECONDS + 1, 512 << 20), RUN_SECONDS, work, env)
        events = _read_events(work / "events.jsonl")
        status = _status(code, timed_out, events)
        return result | {"stage": "run", "ok": status == "ok", "status": status, "exit_code": code,
                         "output": output, "run_ms": run_ms, "events": events}
