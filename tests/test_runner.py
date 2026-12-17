"""Integration tests: real compilation and native execution through bridge/runner.py."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from runner import MAX_EVENTS, MAX_SOURCE_BYTES, ROOT, run_program


def program(body: str) -> str:
    return '#include "fbtm.h"\n#include <stdio.h>\nint main(void) {\n' + body + "\nreturn 0;\n}\n"


def test_square_records_ordered_events_ending_at_start():
    result = run_program((ROOT / "examples" / "square.c").read_text())
    assert result["ok"], result
    ops = [e["op"] for e in result["events"]]
    assert ops == ["set_color"] + ["forward", "right"] * 4 + ["end"]
    assert [e["seq"] for e in result["events"]] == list(range(1, 11))
    final = result["events"][-2]["after"]
    assert abs(final["x"]) < 1e-6 and abs(final["y"]) < 1e-6 and final["h"] == 90


def test_pen_and_colour_state_are_recorded():
    result = run_program(program("pen_up(); forward(10); pen_down(); set_color(1, 2, 3); set_pen_width(5);"))
    moved, down, colour, width = result["events"][1:5]
    assert moved["before"]["pen"] == 0 and down["after"]["pen"] == 1
    assert colour["after"]["rgb"] == [1, 2, 3] and width["after"]["w"] == 5
    assert moved["line"] == 4


def test_compile_error_is_reported():
    result = run_program(program("forward(10)"))
    assert result["stage"] == "compile" and result["status"] == "compile_error"
    assert "error" in result["diagnostics"]


def test_missing_api_function_is_a_compile_error():
    result = run_program(program("jump(10);"))
    assert result["status"] == "compile_error" and "jump" in result["diagnostics"]


def test_invalid_argument_stops_with_evidence():
    result = run_program(program("forward(5); set_color(300, 0, 0); forward(5);"))
    assert result["status"] == "invalid_argument" and not result["ok"]
    assert result["events"][-1] == {"seq": 2, "op": "error", "code": "invalid_argument",
                                     "during": "set_color", "line": 4}


def test_event_limit_is_enforced():
    result = run_program(program("for (;;) right(1);"))
    assert result["status"] == "event_limit"
    assert len(result["events"]) == MAX_EVENTS + 1


def test_infinite_loop_times_out():
    result = run_program(program("for (volatile int i = 0;; i++) {}"))
    assert result["status"] == "timeout" and not result["ok"]


def test_excessive_output_is_bounded():
    result = run_program(program('for (;;) puts("more output than anyone needs");'))
    assert result["status"] == "output_limit"
    assert len(result["output"]) < 300 * 1024


def test_crash_is_reported():
    result = run_program(program("forward(5); int *p = (int *)0; *(volatile int *)p = 1;"))
    assert result["status"] == "crashed:SIGSEGV" and result["events"][0]["op"] == "forward"


def test_oversized_source_is_rejected_before_compiling():
    result = run_program("x" * (MAX_SOURCE_BYTES + 1))
    assert result["stage"] == "rejected" and result["status"] == "source_too_large"


def test_all_examples_finish_within_budgets():
    for path in sorted((ROOT / "examples").glob("*.c")):
        result = run_program(path.read_text())
        assert result["ok"], (path.name, result["status"])
        assert result["run_ms"] < 3000 and len(result["events"]) <= MAX_EVENTS + 1
