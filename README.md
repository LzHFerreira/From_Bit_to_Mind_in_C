# From Bit to Mind — v0.1 Wonder

Write a small C program; a little explorer walks it out on a canvas. Every move
on screen comes from a real call into a C library, made by a natively compiled program.

## Build and launch (offline)

```sh
cmake -S . -B build -G Ninja && cmake --build build   # builds build/libfbtm.a
python3 bridge/server.py                              # http://127.0.0.1:8017/
```

Open the URL in Chromium, choose an example, press **Run** (or Ctrl+Enter).

## Writing a drawing program

```c
#include "fbtm.h"

int main(void) {
    for (int i = 0; i < 4; i++) {
        forward(100);
        right(90);
    }
    return 0;
}
```

Any C17 is allowed: variables, loops, functions, recursion, `printf`.

| Call | Effect | Valid arguments |
|---|---|---|
| `forward(d)` / `backward(d)` | move `d` steps along / against the heading | \|d\| ≤ 100000 |
| `left(a)` / `right(a)` | turn counter-clockwise / clockwise by `a` degrees | \|a\| ≤ 36000 |
| `pen_up()` / `pen_down()` | stop / start drawing while moving | — |
| `set_color(r, g, b)` | pen colour | integers 0–255 |
| `set_pen_width(w)` | line width (screen pixels) | 0 < w ≤ 64 |

These are macros in `include/fbtm.h` that call `fbtm_move`, `fbtm_turn`, `fbtm_pen`,
`fbtm_set_color` and `fbtm_set_pen_width`, passing `__LINE__`. NaN, infinities or
out-of-range values stop the program with an `invalid_argument` event.

**Coordinates.** Origin (0, 0) is the start point, +x right, +y up, units are steps.
The explorer starts at (0, 0) facing 90° (up), pen down, colour (255, 209, 102),
width 3. Headings are degrees counter-clockwise from +x, kept in [0, 360). The view
auto-fits the whole drawing.

## Architecture

```
browser (web/)          bridge/server.py           bridge/runner.py            native process
Run ── POST /api/run ──▶ origin checks, 1 at a time ─▶ gcc program.c libfbtm.a ─▶ ./program
                                                     reads events.jsonl ◀────── src/api.c writes 1 JSON line per call
playback, inspector ◀── JSON result ◀──────────────┘
```

The C program runs to completion first. The browser then **replays the recording**:
Pause, Step, Reset and Speed control playback only and cannot change results.
Wonder and Engineer mode show the same recording.

**Event format** (one JSON object per line, written by `record()` in `src/api.c`):

```json
{"seq":2,"op":"forward","args":[160],"line":7,
 "before":{"x":0,"y":0,"h":90,"pen":1,"rgb":[255,180,80],"w":3},
 "after": {"x":9.797e-15,"y":160,"h":90,"pen":1,"rgb":[255,180,80],"w":3}}
```

A normal exit appends `{"op":"end"}`; a failure appends
`{"op":"error","code":"invalid_argument"|"event_limit","during":op,"line":n}`.
Numbers use `%.17g`, so they round-trip exactly.

## Where to look

| Question | Place |
|---|---|
| Movement and rotation maths | `world_move`, `world_turn`, `wrap_degrees` in `src/world.c` |
| Mutable world state | `fbtm_state` in `src/world.h`; the single instance `world` in `src/api.c` |
| C API, validation, events, event limit | `fbtm_*`, `begin`, `fail`, `record` in `src/api.c` |
| Compilation, execution, limits | `run_program`, `_execute`, `_limited`, `_status` in `bridge/runner.py` |
| HTTP and origin checks | `Handler._refusal`, `do_POST` in `bridge/server.py` |
| Playback timing and poses | `Player` in `web/player.js` |
| Drawing and the explorer | `Renderer` in `web/render.js` |
| Independent verification | `replay`, `polygonChecks`, `predictionChecks`, `verify` in `web/verify.js` |

## Verification

The inspector (Engineer mode) shows PASS / FAIL / UNVERIFIED. For **The square** and
**The triangle**, expectations come from the polygon definition (n forward moves, n
turns of 360/n°, equal sides, back at (0, 0), facing as at start). Observed values are
re-derived in `web/verify.js` from the recorded *arguments*, in JavaScript, separately
from the C geometry; the engine's reported states are then checked against that
replay. You can also predict a final position and a forward-move count. Tolerance:
1e-6 steps (engine drift is relative to the coordinate size). With no completed
recording, every check is UNVERIFIED, never PASS.

## Limits (enforced)

| Limit | Value | Enforced by |
|---|---|---|
| Concurrent runs | 1 (others get HTTP 409) | `BUSY` lock, `bridge/server.py` |
| Source size | 32 KiB | `run_program` |
| Drawing operations | 10,000 | `begin()` in `src/api.c` |
| Execution time | 3 s wall clock, 4 s CPU | `proc.wait` timeout + process-group kill; `prlimit --cpu` |
| Compilation time | 15 s | same |
| Output shown | 256 KiB (files capped at 8 MiB by `prlimit --fsize`) | `_execute` |
| Memory | 512 MiB address space for programs, 2 GiB for the compiler | `prlimit --as` |

## Security boundary

This is a **trusted-local-code** tool, not a sandbox. The program runs as your user with
your file and network access. Timeouts, rlimits, a temporary directory and a separate
process group bound mistakes; they do not contain malicious code. Only run code you
would run yourself. Do not give a child unsupervised editing; examples and their numbers
are the intended playground.

Enforced: loopback-only binding (127.0.0.1); `/api/run` requires `Host` to be this
loopback address (blocks DNS rebinding) and `Origin` to match it exactly, plus
`Content-Type: application/json`; no shell is used (argument lists only); the drawing
program's environment contains only `FBTM_EVENT_FILE` and `PATH` (the compiler inherits yours). Not available: filesystem,
network or syscall isolation (no namespaces, seccomp or containers are used).

## Tests

```sh
ctest --test-dir build                       # C unit tests + every example runs; writes build/example_*.jsonl
node --test tests/                           # verification and playback (uses those recordings)
pytest -q                                    # real compile/run: errors, limits, crashes, HTTP checks
cmake -S . -B build-asan -G Ninja -DFBTM_SANITIZE=ON && cmake --build build-asan && ctest --test-dir build-asan
cmake -S . -B build-clang -G Ninja -DCMAKE_C_COMPILER=clang -DFBTM_SANITIZE=ON && cmake --build build-clang && ctest --test-dir build-clang
FBTM_CC=clang pytest -q tests/test_runner.py # user programs compiled with Clang
ruff check bridge tests && pyright bridge tests && mypy bridge tests/test_runner.py tests/test_server.py
python tests/browser_check.py                # needs Playwright and a running server
```

Clean sanitizer runs cover only the paths exercised; they do not prove memory safety.

## Known limitations

- Source mapping covers drawing calls only (via `__LINE__`). Statements, variables,
  stack frames and memory are not observed.
- Step moves through recorded events. It does not step native instructions, and there
  is no backward step.
- `forward`, `left` and the other API names are function-like macros, so user code cannot
  define functions with those names.
- Output is captured only after the program ends. Stdout written before a crash may be lost.
- The editor is a plain textarea with line numbers, without syntax highlighting.
