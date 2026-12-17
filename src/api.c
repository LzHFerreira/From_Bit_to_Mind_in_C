/* The C drawing API: validates each call, updates the world and records one
 * JSON line per operation to $FBTM_EVENT_FILE (stdout when unset). */
#include "fbtm.h"
#include "world.h"

#include <stdio.h>
#include <stdlib.h>

#define FBTM_MAX_EVENTS 10000L

static fbtm_state world;
static FILE *sink;
static long seq;

static void finish(void)
{
    fprintf(sink, "{\"seq\":%ld,\"op\":\"end\"}\n", ++seq);
    fflush(sink);
}

static void open_sink(void)
{
    const char *path = getenv("FBTM_EVENT_FILE");
    sink = path ? fopen(path, "w") : stdout;
    if (!sink) {
        fprintf(stderr, "fbtm: cannot open event file %s\n", path);
        _Exit(5);
    }
    setvbuf(sink, NULL, _IOLBF, 0); /* keep events written before a crash or kill */
    world_init(&world);
    atexit(finish);
}

/* Records the failure and ends the process without the "end" event. */
static void fail(const char *code, const char *op, int line)
{
    fprintf(sink, "{\"seq\":%ld,\"op\":\"error\",\"code\":\"%s\",\"during\":\"%s\",\"line\":%d}\n",
            ++seq, code, op, line);
    fflush(sink);
    _Exit(3);
}

static void begin(const char *op, int line)
{
    if (!sink)
        open_sink();
    if (seq >= FBTM_MAX_EVENTS)
        fail("event_limit", op, line);
}

static void write_state(const fbtm_state *s)
{
    fprintf(sink, "{\"x\":%.17g,\"y\":%.17g,\"h\":%.17g,\"pen\":%d,\"rgb\":[%d,%d,%d],\"w\":%.17g}",
            s->x, s->y, s->heading, s->pen_down, s->r, s->g, s->b, s->width);
}

static void record(const char *op, const double *args, int n, int line, const fbtm_state *before)
{
    fprintf(sink, "{\"seq\":%ld,\"op\":\"%s\",\"args\":[", ++seq, op);
    for (int i = 0; i < n; i++)
        fprintf(sink, "%s%.17g", i ? "," : "", args[i]);
    fprintf(sink, "],\"line\":%d,\"before\":", line);
    write_state(before);
    fputs(",\"after\":", sink);
    write_state(&world);
    fputs("}\n", sink);
}

void fbtm_move(int direction, double distance, int line)
{
    const char *op = direction > 0 ? "forward" : "backward";
    begin(op, line);
    fbtm_state before = world;
    if (world_move(&world, direction > 0 ? distance : -distance))
        fail("invalid_argument", op, line);
    record(op, &distance, 1, line, &before);
}

void fbtm_turn(int direction, double degrees, int line)
{
    const char *op = direction > 0 ? "left" : "right";
    begin(op, line);
    fbtm_state before = world;
    if (world_turn(&world, direction > 0 ? degrees : -degrees))
        fail("invalid_argument", op, line);
    record(op, &degrees, 1, line, &before);
}

void fbtm_pen(int down, int line)
{
    const char *op = down ? "pen_down" : "pen_up";
    begin(op, line);
    fbtm_state before = world;
    world.pen_down = down ? 1 : 0;
    record(op, NULL, 0, line, &before);
}

void fbtm_set_color(int r, int g, int b, int line)
{
    begin("set_color", line);
    fbtm_state before = world;
    if (world_set_color(&world, r, g, b))
        fail("invalid_argument", "set_color", line);
    double args[3] = {r, g, b};
    record("set_color", args, 3, line, &before);
}

void fbtm_set_pen_width(double width, int line)
{
    begin("set_pen_width", line);
    fbtm_state before = world;
    if (world_set_width(&world, width))
        fail("invalid_argument", "set_pen_width", line);
    record("set_pen_width", &width, 1, line, &before);
}
