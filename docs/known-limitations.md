# Known limitations

## Confirmed limitations

- Source locations exist only for drawing API calls (`__LINE__` in the macros). Statements, variables, stack frames
  and memory are not observed.
- A program that never calls the API produces no recording, so the studio shows nothing to play.
- Standard output is fully buffered and captured only after exit; output printed before a crash can be lost.
- Compilation feedback is not streamed. Diagnostics arrive with the single response, so "Run → compilation
  feedback" equals "Run → response".
- Parameter sliders appear only for `param("name", int, int, int)` calls written with literal integers.
- The syntax highlighter is a regular expression: it does not know character literals, macros' meaning or
  multi-line strings.
- Programs are strict C17. POSIX functions need `#define _POSIX_C_SOURCE 200809L`. User code cannot define
  functions named like the API macros (`forward`, `left`, …).
- `param` calls count toward the 10,000-operation limit.
- Selecting an event moves playback to the *start* of that operation, so the canvas shows the state before it.

## Observed defects

- Found and fixed before handover: in Engineer mode the parameter panel covered the Replay button and the
  verification table overflowed the inspector (seen in screenshots, fixed in the second v0.3 commit).
- No other defects found in the final test runs. During development, two failures were test mistakes (corrected), and one was
  a real timing artefact: pausing in the same frame as Replay leaves the button labelled "Play", not "Resume". That
  is consistent with the documented labels (nothing has moved yet), so it is not treated as a defect.

## Architectural trade-offs

- The whole recording is sent in one JSON response (about 1.1 MB for 10,000 operations, 85 ms of bridge overhead
  measured). This is simple and bounded but not streamed.
- The browser keeps only the latest result. There is no run history or comparison.
- Every Run recompiles, even when only a parameter changed (about 215 ms of a 220 ms run). There is no binary cache.
- Python standard library is used for the bridge; `prlimit` (util-linux) is used for limits instead of `preexec_fn`,
  so the threaded server never forks with Python code between fork and exec.

## Unsupported capabilities

Backward stepping, native or source-level debugging, variable/stack/heap/pointer views, assembly, compiler pipeline
views, block programming, multi-object scenes, collaboration, hosting, and anything using AI models.

## Unverified assumptions

- Real-display browser responsiveness: frame timing was measured only in headless Chromium (median 16.7 ms, max
  16.8 ms during a 9,210-operation playback). There was no GPU and no real monitor.
- Screen-reader use: labels, roles and live regions exist, but no screen reader was used to test them.
- Browser zoom: the layout uses rem units and stacks below 900 px wide, but only checked at 1440×900.
- Chrome specifically: only Chromium 158 (system) and Playwright's Chromium were used.
- Reduced motion: honoured via CSS and the explorer's animation, but not exercised with the OS setting turned on.

## Security restrictions

Trusted local code only (see `docs/execution-model.md`). There is no filesystem, network or syscall isolation. A
program can forge well-formed events in its own recording. Use `--approved-only` for child-facing sessions.

## Environment restrictions

The specification expected 16 GB RAM, 200 GB storage and Chrome. The machine measured has 4 CPUs, 7.6 GiB RAM,
101 GB disk (43 GB free), WSL2 on Arch Linux, and Chromium instead of Chrome. Tools found: GCC 16.2.1, Clang 23.1.5,
CMake 4.5.1, Ninja 1.13.2, GDB 18.1, Python 3.14.10, Node 26.13.1, Git 2.56.1, Chromium 158, and Playwright 1.65
(installed as a uv tool). There is no internet access, and nothing was downloaded.
