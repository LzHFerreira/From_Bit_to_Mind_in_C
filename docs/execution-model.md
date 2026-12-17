# Execution model

## Native execution

Programs are real native executables built by the local compiler (`gcc` by default, or `FBTM_CC=clang`) and
linked with `build/libfbtm.a`. Nothing is interpreted or simulated. One run is fully finished before playback
starts: the C program has exited by the time anything moves on the canvas.

## Playback

Playback consumes the recording (`web/player.js`):

- **Play / Pause / Resume** start and stop the playback clock. **Step** completes the current operation.
  **Reset** shows the recorded initial state. **Replay** resets and plays. **Speed** (0.25×–256×) scales the playback clock.
- None of these re-run the program or change a recorded value. Speed only changes how many operations are passed
  per frame; `tests/web.test.mjs` checks that the final pose is identical at 0.25×, 1×, 37× and 256×.
- Stepping moves through recorded drawing operations, not C statements or machine instructions. There is no
  backward step and no native debugger integration.
- Selecting an event in Engineer mode moves playback to the start of that operation and pauses.
- Initial visual state: `begin.state`. Final visual state: the last recorded `after` state.

## Resource limits (enforced)

| Resource | Limit | Where |
|---|---|---|
| Concurrent compile/run | 1 (others get HTTP 409; the page queues one repeat) | `BUSY`, `bridge/server.py`; `state.pending`, `web/app.js` |
| Request body | 128 KiB | `Handler._refusal` |
| Source | 32 KiB | `_rejection`, `bridge/runner.py` |
| Parameters | ≤ 8, names `[a-z][a-z0-9_]{0,31}`, integers within ±1,000,000, then the program's own min..max | `params_problem`; `param_resolve` in `src/params.c` |
| Operations | 10,000 per run | `recorder_full` in `src/events.c` |
| Event line | 1024 bytes | `read_events` |
| Run time | 3 s wall clock (process group killed); 4 s CPU | `_execute`; `prlimit --cpu` |
| Compile time | 15 s wall clock; 16 s CPU | same |
| Memory | 512 MiB address space for programs, 2 GiB for the compiler | `prlimit --as` |
| Files written | 8 MiB per file (recording, captured output) | `prlimit --fsize` |
| Output shown | 256 KiB of compiler or program output | `_execute` |
| Core dumps | disabled | `prlimit --core=0` |
| Example recursion | tree `depth` ≤ 10 (9,212 operations) | `param("depth", 7, 1, 10)` in `examples/tree.c` |
| Browser history | latest result only; event list shows 81 rows around the selection; canvas keeps no element per operation | `web/app.js`, `web/inspector.js`, `web/render.js` |

## Process lifecycle

`_execute` starts each command with `subprocess.Popen` and an argument list (no shell), `start_new_session=True`,
stdin from `/dev/null`, and stdout/stderr going to a file in the run's temporary directory. After exit or timeout it
sends `SIGKILL` to the whole process group, so children the program forked are removed too
(`test_child_processes_are_cleaned_up`). The `tempfile.TemporaryDirectory` is deleted when the run returns
(`test_repeated_runs_recover_and_leave_no_temporary_directories`).

Statuses: `ok`, `compile_error`, `compile_timeout`, `timeout`, `invalid_argument`, `invalid_param_input`,
`event_limit`, `output_limit`, `invalid_events`, `crashed:<SIGNAL>`, `exit_status:<n>`; rejected before compiling:
`invalid_params`, `source_too_large`, `not_built`.

A run that fails keeps its partial recording. It is played back, labelled *Stopped early*, and every verification
row becomes UNVERIFIED. After a failure the page keeps the source, the Creator draft, the chosen parameter values, the
mode and the predictions; the previous recording is replaced.

## Security boundary

**Trusted local code only. This is not a sandbox.** A program runs as your user and can read and write your
files, use the network, and do anything else your account can. The limits above stop runaway mistakes; they do not
contain malicious code. A program can also write fake events to its own recording file; `read_events` rejects
malformed ones, but well-formed forgeries cannot be told apart.

Enforced:
- The server listens on 127.0.0.1 only.
- `/api/run` requires a `Host` equal to this loopback address and port (against DNS rebinding), an exactly matching
  `Origin`, and `Content-Type: application/json` (which forces a CORS preflight that the server never approves).
- Compilers and programs are started with fixed argument lists, never through a shell.
- The program's environment contains only `FBTM_EVENT_FILE`, `PATH` and `FBTM_PARAM_*`.
- `--approved-only` refuses any request that contains source, so only catalog examples with validated parameters
  run. Use it for child-facing sessions and wherever editable native code is not allowed.

Not available: filesystem, network or syscall isolation (no namespaces, seccomp, containers or separate user).
Wonder mode hides the editor, but without `--approved-only` the same machine can still send source from Creator mode.
