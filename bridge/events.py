"""Reads a recording and checks it against the fbtm.events/1 contract
(docs/architecture.md). Shape only: the bridge never recomputes drawing results."""

import json
import math
from pathlib import Path

SCHEMA = "fbtm.events/1"
MAX_OPS = 10_000
MAX_LINE_BYTES = 1024
CHANGES = {"forward": {"x", "y"}, "backward": {"x", "y"}, "left": {"h"}, "right": {"h"},
           "pen_up": {"pen"}, "pen_down": {"pen"}, "set_color": {"rgb"}, "set_pen_width": {"w"}}
ARG_COUNT = {"forward": 1, "backward": 1, "left": 1, "right": 1, "pen_up": 0, "pen_down": 0,
             "set_color": 3, "set_pen_width": 1}
FULL_STATE = {"x", "y", "h", "pen", "rgb", "w"}


def _number(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _field_ok(key: str, v) -> bool:
    if key == "rgb":
        return isinstance(v, list) and len(v) == 3 and all(type(c) is int and 0 <= c <= 255 for c in v)
    if key == "pen":
        return type(v) is int and v in (0, 1)
    return _number(v)


def _state_ok(state, keys: set) -> bool:
    return isinstance(state, dict) and set(state) == keys and all(_field_ok(k, v) for k, v in state.items())


def problem(event, seq: int) -> str | None:
    """Why event cannot be event number seq of a valid recording, or None."""
    if not isinstance(event, dict) or event.get("seq") != seq:
        return "sequence number out of order"
    op = event.get("op")
    if seq == 0:
        ok = op == "begin" and event.get("schema") == SCHEMA and _state_ok(event.get("state"), FULL_STATE)
        return None if ok else f"first event must be 'begin' with schema {SCHEMA}"
    if op in CHANGES:
        args, keys = event.get("args"), CHANGES[op]
        if not (isinstance(args, list) and len(args) == ARG_COUNT[op] and all(map(_number, args))):
            return f"bad arguments for {op}"
        if type(event.get("line")) is not int:
            return "missing source line"
        ok = _state_ok(event.get("before"), keys) and _state_ok(event.get("after"), keys)
        return None if ok else f"bad before/after state for {op}"
    if op == "param":
        ok = isinstance(event.get("name"), str) and type(event.get("value")) is int
        return None if ok else "bad param event"
    return None if op in ("error", "end") else f"unknown operation {op!r}"


def _reject_constant(name: str):
    raise ValueError(f"non-finite number {name}")


def read_events(path: Path) -> tuple[list[dict], str | None]:
    """The valid prefix of a recording, and the first problem found (or None)."""
    events: list[dict] = []
    if not path.exists():
        return events, None
    with open(path, "rb") as f:
        for raw in f:
            n = len(events)
            if n and events[-1]["op"] in ("end", "error"):
                return events, "events after the end of the recording"
            if n > MAX_OPS + 1 or len(raw) > MAX_LINE_BYTES:
                return events, f"event {n} exceeds the recording bounds"
            try:
                event = json.loads(raw, parse_constant=_reject_constant)
            except ValueError:
                return events, f"event {n} is not valid JSON"
            reason = problem(event, n)
            if reason:
                return events, f"event {n}: {reason}"
            events.append(event)
    return events, None
