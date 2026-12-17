"""Contract tests for bridge/events.py: valid recordings pass, invalid data is rejected."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from events import read_events

BEGIN = {"seq": 0, "op": "begin", "schema": "fbtm.events/1", "max_ops": 10000,
         "state": {"x": 0, "y": 0, "h": 90, "pen": 1, "rgb": [255, 209, 102], "w": 3}}
MOVE = {"seq": 1, "op": "forward", "args": [10], "line": 3, "before": {"x": 0, "y": 0}, "after": {"x": 0, "y": 10}}
END = {"seq": 2, "op": "end", "ops": 1}


def read(tmp_path: Path, *lines) -> tuple[list, str | None]:
    path = tmp_path / "events.jsonl"
    path.write_text("".join((line if isinstance(line, str) else json.dumps(line)) + "\n" for line in lines))
    return read_events(path)


def test_valid_recording_is_accepted(tmp_path):
    events, problem = read(tmp_path, BEGIN, MOVE, END)
    assert problem is None and [e["op"] for e in events] == ["begin", "forward", "end"]


def test_invalid_events_are_rejected_with_the_valid_prefix(tmp_path):
    cases = {
        "sequence": [BEGIN, MOVE | {"seq": 5}],
        "unknown operation": [BEGIN, MOVE | {"op": "teleport"}],
        "arguments": [BEGIN, MOVE | {"args": []}],
        "before/after": [BEGIN, MOVE | {"after": {"x": 0, "y": 10, "h": 3}}],
        "not valid JSON": [BEGIN, '{"seq":1,"op":"forward","args":[NaN]'],
        "schema": [BEGIN | {"schema": "other/9"}],
        "after the end": [BEGIN, MOVE, END, END | {"seq": 3}],
        "bounds": [BEGIN, json.dumps(MOVE) + " " * 2000],
    }
    for expected, lines in cases.items():
        events, problem = read(tmp_path, *lines)
        assert problem and expected.split()[0] in problem.lower(), (expected, problem)
        assert len(events) == len(lines) - 1


def test_non_finite_numbers_are_rejected(tmp_path):
    _, problem = read(tmp_path, BEGIN, json.dumps(MOVE).replace("[10]", "[Infinity]"))
    assert problem == "event 1 is not valid JSON"


def test_missing_recording_is_empty_not_invalid(tmp_path):
    assert read_events(tmp_path / "absent.jsonl") == ([], None)
