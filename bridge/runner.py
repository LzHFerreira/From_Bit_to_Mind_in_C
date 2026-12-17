"""Compile and run one trusted drawing program within fixed resource budgets.

Not a security sandbox: limits bound mistakes, they do not contain hostile code.
"""

import os
import re
import shutil
import signal
import subprocess
import tempfile
import time
from pathlib import Path

from events import read_events

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT / "build" / "libfbtm.a"
MAX_SOURCE_BYTES = 32 * 1024
MAX_OUTPUT_BYTES = 256 * 1024
COMPILE_SECONDS = 15
RUN_SECONDS = 3
FILE_LIMIT = 8 * 1024 * 1024  # events file and captured output, per file
MAX_PARAMS = 8
MAX_PARAM_VALUE = 1_000_000
PARAM_NAME = re.compile(r"[a-z][a-z0-9_]{0,31}")
CC = os.environ.get("FBTM_CC", "gcc")
PRLIMIT = shutil.which("prlimit")  # util-linux


def _limited(cmd: list[str], cpu_seconds: int, memory: int) -> list[str]:
    """Prefix cmd with util-linux prlimit so limits apply before the program starts."""
    return [PRLIMIT or "prlimit", f"--cpu={cpu_seconds}", f"--as={memory}", f"--fsize={FILE_LIMIT}",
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


def params_problem(params) -> str | None:
    """Why params cannot be passed to a program, or None."""
    if not isinstance(params, dict) or len(params) > MAX_PARAMS:
        return f"params must be an object with at most {MAX_PARAMS} entries"
    for name, value in params.items():
        if not PARAM_NAME.fullmatch(name):
            return f"bad parameter name {name!r}"
        if type(value) is not int or abs(value) > MAX_PARAM_VALUE:
            return f"parameter {name} must be a whole number within ±{MAX_PARAM_VALUE}"
    return None


def _status(code, timed_out, events, event_problem):
    last = events[-1] if events else {}
    if timed_out or code == -signal.SIGXCPU:
        return "timeout"
    if event_problem:
        return "invalid_events"
    if last.get("op") == "error":
        return last.get("code", "error")
    if code == -signal.SIGXFSZ:
        return "output_limit"
    if code < 0:
        return "crashed:" + signal.Signals(-code).name
    if code != 0:
        return f"exit_status:{code}"
    return "ok"


def _rejection(data: bytes, params) -> dict | None:
    reasons = [("invalid_params", params_problem(params)),
               ("source_too_large", len(data) > MAX_SOURCE_BYTES
                and f"Source is {len(data)} bytes; the limit is {MAX_SOURCE_BYTES}."),
               ("no_prlimit", not PRLIMIT and "prlimit (util-linux) is required to enforce limits"),
               ("not_built", not LIBRARY.exists() and f"{LIBRARY} is missing; run: cmake --build build")]
    for status, reason in reasons:
        if reason:
            return {"stage": "rejected", "status": status, "ok": False, "diagnostics": reason}
    return None


def _run_compiled(work: Path, params: dict) -> dict:
    env = {"FBTM_EVENT_FILE": str(work / "events.jsonl"), "PATH": "/usr/bin"}
    env |= {f"FBTM_PARAM_{name}": str(value) for name, value in params.items()}
    cmd = _limited(["./program"], RUN_SECONDS + 1, 512 << 20)
    code, output, timed_out, run_ms = _execute(cmd, RUN_SECONDS, work, env)
    path = work / "events.jsonl"
    events, event_problem = read_events(path)
    status = _status(code, timed_out, events, event_problem)
    return {"stage": "run", "ok": status == "ok", "status": status, "exit_code": code, "output": output,
            "run_ms": run_ms, "events": events, "event_problem": event_problem,
            "events_bytes": path.stat().st_size if path.exists() else 0}


def run_program(source: str, params: dict | None = None) -> dict:
    """Compile source against libfbtm.a, run it with params, return the evidence."""
    data, params = source.encode(), params or {}
    rejection = _rejection(data, params)
    if rejection:
        return rejection
    with tempfile.TemporaryDirectory(prefix="fbtm-") as tmp:
        work = Path(tmp)
        (work / "program.c").write_bytes(data)
        cmd = [CC, "-std=c17", "-O1", "-Wall", "-Wextra", "-Werror=implicit-function-declaration",
               "-fdiagnostics-color=never",
               "-I", str(ROOT / "include"), "program.c", str(LIBRARY), "-lm", "-o", "program"]
        code, diagnostics, timed_out, compile_ms = _execute(
            _limited(cmd, COMPILE_SECONDS + 1, 2 << 30), COMPILE_SECONDS, work)
        result = {"compiler": CC, "diagnostics": diagnostics, "compile_ms": compile_ms}
        if timed_out or code != 0:
            return result | {"stage": "compile", "ok": False,
                             "status": "compile_timeout" if timed_out else "compile_error"}
        return result | _run_compiled(work, params)
