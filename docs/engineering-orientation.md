# Engineering orientation

## Repository

```
include/fbtm.h        public C API (macros + 6 functions)
src/api.c             fbtm_* entry points; the single runtime state `rt`
src/world.c, world.h  fbtm_state and its geometry/validation (no I/O)
src/events.c, .h      fbtm_recorder: writes fbtm.events/1 lines
src/params.c, .h      param() name check and FBTM_PARAM_* lookup
examples/             8 C programs + catalog.json (titles, concepts, tries, checks)
bridge/server.py      loopback HTTP, request checks, --approved-only
bridge/runner.py      compile + run under prlimit, status classification
bridge/events.py      recording contract check
web/                  app.js (state, runs), controls.js (loop, keys), player.js, render.js, overlay.js,
                      inspector.js, editor.js, messages.js, verify.js, index.html, style.css
tests/                C unit tests, pytest, node tests, browser_check.py, perf.py
docs/                 this documentation
```

## What happens when a program calls `forward(100)`

1. **Public API.** `forward(100)` expands to `fbtm_move(1, (100), __LINE__)` (`include/fbtm.h`).
2. **Start and limit.** `fbtm_move` (`src/api.c`) calls `begin("forward", line)`. On the first call, `start()` opens
   `$FBTM_EVENT_FILE`, runs `world_init`, writes `begin` through `recorder_begin`, and registers `finish` with `atexit`.
   `recorder_full` enforces the 10,000-operation limit; if it is reached, `fail()` writes `error` and calls `_Exit(3)`.
3. **Validation and geometry.** `fbtm_move` copies `rt.world` into `before` and calls `world_move(&rt.world, 100)`
   (`src/world.c`). That rejects non-finite or |d| > `FBTM_MAX_DISTANCE`, then adds `d·cos(h)` and `d·sin(h)` with
   h in radians.
4. **State mutation.** `world_move` is the only writer of `x` and `y`.
5. **Event creation.** `recorder_op(…, FIELD_XY, &before, &rt.world)` (`src/events.c`) writes
   `{"seq":n,"op":"forward","args":[100],"line":L,"before":{"x","y"},"after":{"x","y"}}`. The stream is line-buffered.
6. **Transport.** After exit, `_run_compiled` (`bridge/runner.py`) calls `read_events` (`bridge/events.py`), which
   checks each line with `problem()`. The result travels as one JSON response from `Handler.do_POST`.
7. **Browser.** `run()` → `load()` (`web/app.js`) builds a `Player`. `unfold()` merges `after` into the running state.
   `startLoop` (`web/controls.js`) advances the player, and `Renderer.frame` / `Renderer.segment` (`web/render.js`) stroke
   the line from the recorded `before` to `after`. `paint()` updates the caption, gutter, inspector and `drawOverlay`.

GDB confirms the native part of this chain:
`main () at examples/square.c:8` → `fbtm_move (direction=1, distance=160, line=8) at src/api.c:54` → `world_move (…) at src/world.c:22`.

## Debugging commands

```sh
# Run one program outside the studio and read its recording
gcc -std=c17 -g -O0 -Iinclude examples/square.c build-debug/libfbtm.a -lm -o /tmp/sq && FBTM_EVENT_FILE=/dev/stdout /tmp/sq
FBTM_PARAM_size=50 FBTM_EVENT_FILE=/dev/stdout /tmp/sq          # with a parameter
FBTM_EVENT_FILE=/dev/null gdb -q -ex 'break world_move' -ex run -ex bt /tmp/sq
# The bridge without HTTP
python3 -c 'import sys; sys.path.insert(0,"bridge"); from runner import run_program; print(run_program(open("examples/tree.c").read(), {"depth": 3})["status"])'
```

In the browser, Engineer mode shows the bridge and browser timings, the recording size, `event_problem`, exit code and
output. Selecting an event shows its recorded before/after values and the SVG overlay.

## Verification commands

```sh
cmake -S . -B build -G Ninja && cmake --build build && ctest --test-dir build   # C units + all 8 examples
node --test tests/                    # verify.js + player.js on build/example_*.jsonl recordings
pytest -q                             # runner, contract, server, closed-form reference (needs build/)
FBTM_CC=clang pytest -q tests/test_runner.py tests/test_reference.py
for t in Debug Release; do cmake -S . -B build-${t,,} -G Ninja -DCMAKE_BUILD_TYPE=$t && cmake --build build-${t,,} && ctest --test-dir build-${t,,}; done
cmake -S . -B build-asan -G Ninja -DFBTM_SANITIZE=ON && cmake --build build-asan && ctest --test-dir build-asan
cmake -S . -B build-clang -G Ninja -DCMAKE_C_COMPILER=clang -DFBTM_SANITIZE=ON && cmake --build build-clang && ctest --test-dir build-clang
ruff check bridge tests && pyright bridge tests && mypy bridge tests/test_*.py tests/perf.py
python3 bridge/server.py &            # then:
python tests/browser_check.py [url] [screenshot_dir]   # Playwright; 16-step walkthrough
python3 tests/perf.py                 # performance baseline
```

## Where to start investigating

- Drawing results look wrong: `world_move` / `world_turn` in `src/world.c`, then the `after` values in the event list.
- The canvas disagrees with the inspector: `unfold` (`web/player.js`) and `Renderer.segment` (`web/render.js`).
- A verification FAIL: the *Evidence* column names event numbers. Compare `replay` (`web/verify.js`) with them.
- Odd statuses: `_status` (`bridge/runner.py`) and `problem` (`bridge/events.py`).
- Slow runs: `tests/perf.py` separates compile, run and transfer time; compile is about 90% of a small run.
