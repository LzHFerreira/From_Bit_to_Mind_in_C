"""Integration tests: real compilation and native execution through bridge/runner.py."""

import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from events import MAX_OPS
from runner import MAX_SOURCE_BYTES, ROOT, run_program


def program(body: str) -> str:
    head = "#define _POSIX_C_SOURCE 200809L\n#include <stdio.h>\n#include <stdlib.h>\n#include <unistd.h>\n"
    return head + '#include "fbtm.h"\nint main(void) {\n' + body + "\nreturn 0;\n}\n"


def example(name: str) -> str:
    return (ROOT / "examples" / f"{name}.c").read_text()


def test_square_records_ordered_events_ending_at_start():
    result = run_program(example("square"))
    assert result["ok"], result
    ops = [e["op"] for e in result["events"]]
    assert ops == ["begin", "param", "set_color"] + ["forward", "right"] * 4 + ["end"]
    assert [e["seq"] for e in result["events"]] == list(range(12))
    assert result["events"][-1] == {"seq": 11, "op": "end", "ops": 10}


def test_parameters_change_the_executed_program():
    small, large = run_program(example("square"), {"size": 50}), run_program(example("square"), {"size": 300})
    assert small["events"][1] == {"seq": 1, "op": "param", "name": "size", "value": 50, "origin": "input", "line": 4}
    assert small["events"][3]["args"] == [50] and large["events"][3]["args"] == [300]
    assert large["events"][3]["after"]["y"] == 300


def test_parameter_outside_declared_range_stops_the_program():
    result = run_program(example("square"), {"size": 5000})
    assert result["status"] == "invalid_param_input" and result["events"][-1]["during"] == "param"


def test_malformed_parameters_are_rejected_before_compiling():
    for params in [{"Size": 1}, {"size": "1"}, {"size": True}, {"size": 10**7}, {f"p{i}": 1 for i in range(9)}]:
        assert run_program(example("square"), params)["status"] == "invalid_params", params


def test_pen_and_colour_record_only_changed_state():
    result = run_program(program("pen_up(); forward(10); pen_down(); set_color(1, 2, 3); set_pen_width(5);"))
    up, moved, down, colour, width = result["events"][1:6]
    assert up["before"] == {"pen": 1} and up["after"] == {"pen": 0}
    assert set(moved["after"]) == {"x", "y"} and down["after"] == {"pen": 1}
    assert colour["after"] == {"rgb": [1, 2, 3]} and width["after"] == {"w": 5}
    assert moved["line"] == 7


def test_compile_error_and_missing_function_are_reported():
    broken = run_program(program("forward(10)"))
    assert broken["stage"] == "compile" and broken["status"] == "compile_error"
    missing = run_program(program("jump(10);"))
    assert missing["status"] == "compile_error" and "jump" in missing["diagnostics"]


def test_invalid_argument_stops_with_evidence():
    result = run_program(program("forward(5); set_color(300, 0, 0); forward(5);"))
    assert result["status"] == "invalid_argument" and not result["ok"]
    assert result["events"][-1] == {"seq": 2, "op": "error", "code": "invalid_argument", "during": "set_color", "line": 7}


def test_event_limit_is_enforced():
    result = run_program(program("for (;;) right(1);"))
    assert result["status"] == "event_limit"
    assert len(result["events"]) == MAX_OPS + 2  # begin + operations + error


def test_infinite_loop_times_out():
    result = run_program(program("for (volatile int i = 0;; i++) {}"))
    assert result["status"] == "timeout" and not result["ok"]


def test_excessive_output_is_bounded():
    result = run_program(program('for (;;) puts("more output than anyone needs");'))
    assert result["status"] == "output_limit" and len(result["output"]) < 300 * 1024


def test_crash_is_reported_with_partial_recording():
    result = run_program(program("forward(5); int *p = (int *)0; *(volatile int *)p = 1;"))
    assert result["status"] == "crashed:SIGSEGV" and [e["op"] for e in result["events"]] == ["begin", "forward"]


def test_forged_events_are_rejected():
    forge = 'forward(5); FILE *f = fopen(getenv("FBTM_EVENT_FILE"), "a"); fputs("{\\"seq\\":2,\\"op\\":\\"teleport\\"}\\n", f); fclose(f); _exit(0);'
    result = run_program(program(forge))
    assert result["status"] == "invalid_events" and not result["ok"]
    assert "teleport" in result["event_problem"] and len(result["events"]) == 2


def test_child_processes_are_cleaned_up():
    result = run_program(program('pid_t c = fork(); if (c == 0) { sleep(30); _exit(0); } printf("%d\\n", (int)c); fflush(stdout); for (;;) {}'))
    child = int(result["output"].split()[0])
    assert result["status"] == "timeout"
    try:
        os.kill(child, 0)
        alive = Path(f"/proc/{child}/stat").read_text().split()[2] != "Z"
    except ProcessLookupError:
        alive = False
    assert not alive


def test_oversized_source_is_rejected_before_compiling():
    result = run_program("x" * (MAX_SOURCE_BYTES + 1))
    assert result["stage"] == "rejected" and result["status"] == "source_too_large"


def test_repeated_runs_recover_and_leave_no_temporary_directories():
    temp = Path(tempfile.gettempdir())
    before = set(temp.glob("fbtm-*"))
    for source in [program("forward(10)"), example("square"), program("for (;;) {}"), example("square")]:
        last = run_program(source)
    assert last["ok"] and set(temp.glob("fbtm-*")) == before


def test_all_examples_finish_within_budgets():
    for path in sorted((ROOT / "examples").glob("*.c")):
        result = run_program(path.read_text())
        assert result["ok"], (path.name, result["status"])
        assert result["run_ms"] < 3000 and len(result["events"]) <= MAX_OPS + 2


def test_largest_tree_stays_within_the_operation_limit():
    result = run_program(example("tree"), {"depth": 10})
    assert result["ok"] and result["events"][-1]["ops"] == 9212  # 2 params + 3 moves + 1023 branches * 9
