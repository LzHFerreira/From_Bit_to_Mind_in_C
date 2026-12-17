/* Event recorder: writes the "fbtm.events/1" JSON-lines contract
 * (docs/architecture.md). Owns the output stream and the sequence counter. */
#ifndef FBTM_EVENTS_H
#define FBTM_EVENTS_H

#include "world.h"

#include <stdio.h>

#define FBTM_EVENT_SCHEMA "fbtm.events/1"
#define FBTM_MAX_OPS 10000L

/* Which state fields an operation changes; only these are recorded. */
enum { FIELD_XY = 1, FIELD_H = 2, FIELD_PEN = 4, FIELD_RGB = 8, FIELD_W = 16 };

typedef struct {
    FILE *out;
    long seq;  /* sequence number of the next event; "begin" is 0 */
    long ops;  /* drawing operations and parameters recorded */
} fbtm_recorder;

/* Starts a recording on out (line-buffered) with a "begin" event. */
void recorder_begin(fbtm_recorder *r, FILE *out, const fbtm_state *initial);
int recorder_full(const fbtm_recorder *r);
void recorder_op(fbtm_recorder *r, const char *op, const double *args, int n, int line,
                 unsigned fields, const fbtm_state *before, const fbtm_state *after);
void recorder_param(fbtm_recorder *r, const char *name, int value, int from_input, int line);
void recorder_error(fbtm_recorder *r, const char *code, const char *during, int line);
void recorder_end(fbtm_recorder *r);

#endif
