/* Public drawing API (include/fbtm.h): validates each call, mutates the world
 * through src/world.c and records it through src/events.c. */
#include "fbtm.h"
#include "events.h"
#include "params.h"
#include "world.h"

#include <stdio.h>
#include <stdlib.h>

/* The runtime's only mutable state: one explorer, one recording. */
static struct {
    int started;
    fbtm_state world;
    fbtm_recorder recorder;
} rt;

static void finish(void) { recorder_end(&rt.recorder); }

static void start(void)
{
    const char *path = getenv("FBTM_EVENT_FILE");
    FILE *out = path ? fopen(path, "w") : stdout;
    if (!out) {
        fprintf(stderr, "fbtm: cannot open event file %s\n", path);
        _Exit(5);
    }
    world_init(&rt.world);
    recorder_begin(&rt.recorder, out, &rt.world);
    rt.started = 1;
    atexit(finish);
}

/* Records the failure and ends the process without the "end" event. */
static _Noreturn void fail(const char *code, const char *op, int line)
{
    recorder_error(&rt.recorder, code, op, line);
    _Exit(3);
}

static void begin(const char *op, int line)
{
    if (!rt.started)
        start();
    if (recorder_full(&rt.recorder))
        fail("event_limit", op, line);
}

void fbtm_move(int direction, double distance, int line)
{
    const char *op = direction > 0 ? "forward" : "backward";
    begin(op, line);
    fbtm_state before = rt.world;
    if (world_move(&rt.world, direction > 0 ? distance : -distance))
        fail("invalid_argument", op, line);
    recorder_op(&rt.recorder, op, &distance, 1, line, FIELD_XY, &before, &rt.world);
}

void fbtm_turn(int direction, double degrees, int line)
{
    const char *op = direction > 0 ? "left" : "right";
    begin(op, line);
    fbtm_state before = rt.world;
    if (world_turn(&rt.world, direction > 0 ? degrees : -degrees))
        fail("invalid_argument", op, line);
    recorder_op(&rt.recorder, op, &degrees, 1, line, FIELD_H, &before, &rt.world);
}

void fbtm_pen(int down, int line)
{
    const char *op = down ? "pen_down" : "pen_up";
    begin(op, line);
    fbtm_state before = rt.world;
    world_set_pen(&rt.world, down);
    recorder_op(&rt.recorder, op, NULL, 0, line, FIELD_PEN, &before, &rt.world);
}

void fbtm_set_color(int r, int g, int b, int line)
{
    begin("set_color", line);
    fbtm_state before = rt.world;
    if (world_set_color(&rt.world, r, g, b))
        fail("invalid_argument", "set_color", line);
    double args[3] = {r, g, b};
    recorder_op(&rt.recorder, "set_color", args, 3, line, FIELD_RGB, &before, &rt.world);
}

void fbtm_set_pen_width(double width, int line)
{
    begin("set_pen_width", line);
    fbtm_state before = rt.world;
    if (world_set_width(&rt.world, width))
        fail("invalid_argument", "set_pen_width", line);
    recorder_op(&rt.recorder, "set_pen_width", &width, 1, line, FIELD_W, &before, &rt.world);
}

int fbtm_param(const char *name, int fallback, int min, int max, int line)
{
    begin("param", line);
    int value = fallback, from_input = 0;
    int status = param_resolve(name, fallback, min, max, &value, &from_input);
    if (status == PARAM_BAD_DECLARATION)
        fail("invalid_argument", "param", line);
    if (status != PARAM_OK)
        fail("invalid_param_input", "param", line);
    recorder_param(&rt.recorder, name, value, from_input, line);
    return value;
}
