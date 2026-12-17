# Architecture

```
guest C program ──calls──▶ C runtime (libfbtm.a) ──writes──▶ events.jsonl
        ▲                                                         │
 compiled + run by                                       read + validated by
        │                                                         ▼
bridge/runner.py ◀── bridge/server.py ◀── POST /api/run ── browser (web/) ──▶ canvas, SVG, inspector
```

## Components and what they own

| Component | Files | Owns | Does not |
|---|---|---|---|
| Guest program | user source or `examples/*.c` | control flow, variables, recursion | touch world state except through the API |
| C runtime | `include/fbtm.h`, `src/api.c`, `src/world.c`, `src/events.c`, `src/params.c` | explorer state, geometry, argument validation, operation limit, parameter values, event creation | know about HTTP or rendering |
| Execution bridge | `bridge/runner.py` | compiler and process lifecycle, time/memory/file limits, output bounds, temporary directory | compute any drawing result |
| Event contract check | `bridge/events.py` | rejecting recordings that break `fbtm.events/1` | recompute values |
| HTTP bridge | `bridge/server.py` | loopback serving, request validation, one run at a time, approved-only configuration | change results |
| Playback | `web/player.js` | rebuilding full states from compact events, playback timing, interpolated poses | create evidence |
| Presentation | `web/render.js`, `web/overlay.js`, `web/controls.js`, `web/inspector.js`, `web/editor.js`, `web/app.js` | drawing, captions, inspection, keyboard model | substitute values |
| Verification | `web/verify.js` | independent replay from recorded arguments, expectations, predictions | draw anything |
| Configuration | `examples/catalog.json`, `bridge/server.py --approved-only`, `CMakeLists.txt` | examples, their checks, the trust mode | |

## State ownership

- **World state** has exactly one instance: `rt.world` in `src/api.c`, an `fbtm_state` (`src/world.h`). Only the
  `world_*` functions in `src/world.c` change it, and only `fbtm_*` in `src/api.c` call them.
- **Recording state** (`rt.recorder`, an `fbtm_recorder` in `src/events.h`) owns the output `FILE *`, the sequence
  number and the operation count. The `FILE *` is closed by process exit; nothing else is heap-allocated by the runtime.
- **Bridge state** is the `BUSY` lock and `CONFIG` in `bridge/server.py`. Each run uses its own temporary directory,
  removed when `run_program` returns.
- **Browser state** is `state` in `web/app.js`: the latest result only (no history), the `Player`, chosen parameter
  values, the Creator draft and predictions.

## Compilation and execution lifecycle

1. The browser sends `{example, params, source?}` (`run()` in `web/app.js`). Wonder mode, and any mode under
   `--approved-only`, omits `source`, so the server uses the catalog file.
2. `Handler.do_POST` checks Host, Origin, Content-Type and size (`_refusal`), picks the source (`program_for`), and takes
   `BUSY` or answers 409.
3. `run_program` rejects bad params or oversized source (`_rejection`), writes `program.c` into a new temporary
   directory, and runs a fixed argument list: `gcc -std=c17 -O1 -Wall -Wextra … program.c build/libfbtm.a -lm`.
4. `_run_compiled` runs `./program` under `prlimit` with only `FBTM_EVENT_FILE`, `PATH` and `FBTM_PARAM_<name>` in
   its environment, then kills the process group.
5. `read_events` validates the recording and `_status` classifies the outcome. The result JSON goes back in one response.

## Event contract `fbtm.events/1`

One JSON object per line, written only by `src/events.c`.

| op | fields |
|---|---|
| `begin` (always seq 0) | `schema`, `max_ops`, `state` = full initial state `{x,y,h,pen,rgb,w}` |
| `forward`, `backward` | `args:[distance]`, `line`, `before`/`after` = `{x,y}` |
| `left`, `right` | `args:[degrees]`, `line`, `before`/`after` = `{h}` |
| `pen_up`, `pen_down` | `args:[]`, `line`, `before`/`after` = `{pen}` |
| `set_color` | `args:[r,g,b]`, `line`, `before`/`after` = `{rgb}` |
| `set_pen_width` | `args:[w]`, `line`, `before`/`after` = `{w}` |
| `param` | `name`, `value`, `origin` (`input` or `default`), `line` |
| `error` (last) | `code` (`invalid_argument`, `event_limit`, `invalid_param_input`), `during`, `line` |
| `end` (last) | `ops` = operations recorded |

- **Ordering:** `seq` counts from 0 with no gaps, in call order. `seq` is the operation identifier; `op` is its type.
- **Relevant state only:** each event records the fields its operation changes. Full states are rebuilt by applying
  each `after` to `begin.state` (`unfold` in `web/player.js`).
- **Numbers:** doubles printed with `%.17g` (exact round trip); colours, pen, line and values are integers.
- **Boundaries:** a recording starts at the first API call. A program that never calls the API has no recording. It
  ends with `end` (normal exit through `atexit`) or `error`. Neither appears after a crash, timeout or kill.
- **Maximum:** 10,000 operations (drawing calls and `param`s), plus `begin` and the closing event. Each line must be at
  most 1024 bytes.
- **Invalid data:** `read_events` keeps the valid prefix and reports the first problem (bad sequence, unknown op, wrong
  fields, non-finite numbers, oversized line, anything after `end`). The run's status becomes `invalid_events`.
- **Missing information:** `line` is the call site of the API macro. Anything not in the event is unknown.

## Visualization boundary

The canvas draws only recorded states. Between two recorded states the explorer is interpolated
(`Player.pose`); the inspector labels such poses as *derived*. The SVG overlay annotates the selected operation's
recorded before and after values. The view auto-fits the bounding box of all recorded positions.

## Verification boundary

`web/verify.js` never reads `begin.state` or the C geometry. It replays operation arguments from the documented
conventions and compares that with the expectations (from `examples/catalog.json` `verify` or the parameter values
chosen before running) and with the user's predictions. It also checks the runtime's recorded `after` states against
its replay. `tests/test_reference.py` is a third, closed-form reference for polygons.
