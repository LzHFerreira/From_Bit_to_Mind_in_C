# From Bit to Mind — v0.3 Foundations

Write or pick a small C program, press **Run**, and a little explorer walks out what the program said. Every line on
the canvas comes from a real call into a C library, made by a program the local compiler really built and ran.

## Capabilities

- **Wonder, Creator and Engineer** depths over the same recorded run: a canvas with captions and big controls; an
  editable, highlighted C editor with number sliders; and an inspector with the event sequence, before/after state,
  an SVG overlay, timings and verification.
- **Real C17** compiled with GCC (or Clang) against `libfbtm.a`: variables, loops, conditions, functions, arrays and
  bounded recursion.
- **Parameters**: `param("sides", 5, 3, 24)` in C becomes a slider. Moving it re-runs the program with the new value.
- **Playback** of the recording: Run, Play/Pause/Resume, Step, Reset, Replay and speed (0.25×–256×).
- **Verification**: square, triangle and polygon checks, plus your own predictions (forward moves, final x/y,
  heading, drawn segments), recomputed independently of the C runtime. PASS, FAIL or UNVERIFIED, with tolerance
  and evidence.
- **Recoverable failures** with plain explanations: compile errors with line, invalid arguments, timeouts, limits,
  crashes and invalid event data.
- **`--approved-only`** mode: only catalog examples with validated parameters run (for child-facing use).

## Build and launch (offline)

```sh
cmake -S . -B build && cmake --build build   # builds build/libfbtm.a (RelWithDebInfo)
python3 bridge/server.py                              # http://127.0.0.1:8017/
python3 bridge/server.py --approved-only              # examples and sliders only, no editable code
```

Open the URL in Chrome or Chromium. Keys: Ctrl+Enter run · Space play/pause · → step · Home reset · R replay ·
Alt+1/2/3 Wonder/Creator/Engineer.

## Example

```c
#include "fbtm.h"

int main(void) {
    int sides = param("sides", 5, 3, 24);
    for (int i = 0; i < sides; i++) {
        forward(720.0 / sides);
        right(360.0 / sides);
    }
    return 0;
}
```

Examples (`examples/`): First movement, The square, The triangle, The polygon, The flower, The spiral,
The recursive tree, The colourful world. Each has a description, concepts and suggestions in `examples/catalog.json`.

## Documentation

- [docs/drawing-api.md](docs/drawing-api.md): functions, ranges, coordinates, errors
- [docs/architecture.md](docs/architecture.md): components, state ownership, lifecycle, the `fbtm.events/1` contract
- [docs/execution-model.md](docs/execution-model.md): native execution, playback, limits, process lifecycle, security
- [docs/engineering-orientation.md](docs/engineering-orientation.md): repository map, a `forward(100)` trace, debugging and test commands
- [docs/product-background.md](docs/product-background.md): mission, provenance, supported experiences, assumptions
- [docs/known-limitations.md](docs/known-limitations.md)

## Tests

```sh
ctest --test-dir build        # 11: C units (world, events, params) + all 8 examples run
node --test tests/web.test.mjs # 10: verification and playback on real recordings
pytest -q                     # 28: execution, limits, cleanup, event contract, HTTP, closed-form reference
python tests/browser_check.py # 16-step browser walkthrough (Playwright + running server)
python3 tests/perf.py         # performance baseline
```

Needs gcc or clang, CMake (Make or Ninja), Python ≥ 3.12, util-linux `prlimit`, Node ≥ 22 and
`pip install pytest playwright` for the Python tests. More commands (sanitizers, Clang, Debug/Release, lint) are in docs/engineering-orientation.md.

## Performance (measured 2026-12-17)

Conditions: 4 CPUs and 7.6 GiB RAM, WSL2 Arch Linux, GCC 16.2.1 at `-O1`, medians of 5 runs (`tests/perf.py`).

| Workload | Compile | Native run | Total | Events | Recording |
|---|---|---|---|---|---|
| First movement | 215 ms | 4 ms | 219 ms | 4 | 352 B |
| Square | 215 ms | 4 ms | 219 ms | 12 | 1.2 KB |
| Flower | 214 ms | 8 ms | 231 ms | 773 | 92 KB |
| Spiral | 214 ms | 4 ms | 223 ms | 364 | 44 KB |
| Recursive tree | 215 ms | 8 ms | 234 ms | 1,150 | 125 KB |
| Tree, depth 10 | 215 ms | 32 ms | 323 ms | 9,214 | 1.0 MB |
| 9,990 operations | 215 ms | 32 ms | 338 ms | 9,992 | 1.26 MB |

In the browser, Run to first frame took 277–291 ms for the small examples and 424 ms for tree depth 10. Bridge
transfer overhead was 12 ms (square) and 85 ms (1.1 MB). Peak child memory was 57 MiB; the server used about 37 MB.
30 repeated runs: median 219 ms, no leftover temporary directories or file descriptors.

## Known limitations

Trusted local code only: a program runs with your permissions, and the limits are not a sandbox. Source locations
cover API calls only. Stepping is through recorded operations, not C statements. See
[docs/known-limitations.md](docs/known-limitations.md).
