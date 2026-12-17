# Drawing API (`#include "fbtm.h"`)

| Call | Effect | Valid arguments | Records |
|---|---|---|---|
| `forward(d)` | move `d` steps along the heading (draws if pen down) | finite, \|d\| ≤ 100000 | `x, y` |
| `backward(d)` | move `d` steps against the heading | finite, \|d\| ≤ 100000 | `x, y` |
| `left(a)` | turn counter-clockwise `a` degrees | finite, \|a\| ≤ 36000 | `h` |
| `right(a)` | turn clockwise `a` degrees | finite, \|a\| ≤ 36000 | `h` |
| `pen_up()` / `pen_down()` | stop / start drawing | — | `pen` |
| `set_color(r, g, b)` | pen colour | integers 0–255 | `rgb` |
| `set_pen_width(w)` | line width in screen pixels | finite, 0 < w ≤ 64 | `w` |
| `int param(name, default, min, max)` | a whole number the studio can change | see below | `param` event |

Each name is a macro (`include/fbtm.h`) that calls `fbtm_move`, `fbtm_turn`, `fbtm_pen`, `fbtm_set_color`,
`fbtm_set_pen_width` or `fbtm_param`, adding `__LINE__`.

## Conventions

- **Coordinates:** origin (0, 0) is the start point, +x right, +y up. Distances are *steps* (canvas units, `double`).
- **Initial state:** (0, 0), heading 90° (facing up), pen down, colour (255, 209, 102), width 3.
- **Angles:** degrees. Headings are counter-clockwise from +x and normalised to [0, 360) after every turn
  (`wrap_degrees` in `src/world.c`). Arguments may be negative: `left(-90)` equals `right(90)`.
- **Precision:** IEEE-754 double. `forward(160)` facing 90° gives x ≈ 9.8e-15, not exactly 0. Comparisons use a
  tolerance of 1e-6.

## Parameters

`param("sides", 5, 3, 24)` returns the studio's chosen value for `sides`, or 5 if none was given. The studio shows a
slider for every `param` call written with literal integers. Rules: the name is 1–32 characters of `[a-z0-9_]` and starts
with a letter, and `min ≤ default ≤ max`. A bad declaration fails as `invalid_argument`; a supplied value that is out of
range or not an integer fails as `invalid_param_input`. Values arrive as environment variables `FBTM_PARAM_<name>`.

## Errors

An invalid argument writes one `error` event and ends the process with exit code 3 (`fail` in `src/api.c`). The
studio shows the line and what the call needed. Calls beyond 10,000 operations fail with `event_limit`. An
unknown function such as `jump(10)` is a compile error (implicit declarations are errors in C17 with GCC 16).

## Resource use

Each operation costs one event line of about 100–160 bytes. 10,000 operations are about 1.0–1.3 MB of recording
and about 32 ms of native run time on the measured machine (README, Performance).

## Example

```c
#include "fbtm.h"

int main(void) {
    int sides = param("sides", 6, 3, 24);
    for (int i = 0; i < sides; i++) {
        set_color(255, 40 * (i % 6), 120);
        forward(100);
        right(360.0 / sides);
    }
    return 0;
}
```

Programs are strict C17 (`-std=c17`). For POSIX functions, put `#define _POSIX_C_SOURCE 200809L` before the includes.
The API names are function-like macros, so user code cannot define its own `forward`, `left` and so on.
