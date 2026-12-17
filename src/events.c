#include "events.h"

static void write_state(FILE *out, const fbtm_state *s, unsigned fields)
{
    const char *sep = "";
    fputc('{', out);
    if (fields & FIELD_XY) {
        fprintf(out, "\"x\":%.17g,\"y\":%.17g", s->x, s->y);
        sep = ",";
    }
    if (fields & FIELD_H) {
        fprintf(out, "%s\"h\":%.17g", sep, s->heading);
        sep = ",";
    }
    if (fields & FIELD_PEN) {
        fprintf(out, "%s\"pen\":%d", sep, s->pen_down);
        sep = ",";
    }
    if (fields & FIELD_RGB) {
        fprintf(out, "%s\"rgb\":[%d,%d,%d]", sep, s->r, s->g, s->b);
        sep = ",";
    }
    if (fields & FIELD_W)
        fprintf(out, "%s\"w\":%.17g", sep, s->width);
    fputc('}', out);
}

void recorder_begin(fbtm_recorder *r, FILE *out, const fbtm_state *initial)
{
    *r = (fbtm_recorder){.out = out};
    setvbuf(out, NULL, _IOLBF, 0); /* keep events written before a crash or kill */
    fprintf(out, "{\"seq\":0,\"op\":\"begin\",\"schema\":\"%s\",\"max_ops\":%ld,\"state\":",
            FBTM_EVENT_SCHEMA, FBTM_MAX_OPS);
    write_state(out, initial, FIELD_XY | FIELD_H | FIELD_PEN | FIELD_RGB | FIELD_W);
    fputs("}\n", out);
    r->seq = 1;
}

int recorder_full(const fbtm_recorder *r) { return r->ops >= FBTM_MAX_OPS; }

void recorder_op(fbtm_recorder *r, const char *op, const double *args, int n, int line,
                 unsigned fields, const fbtm_state *before, const fbtm_state *after)
{
    fprintf(r->out, "{\"seq\":%ld,\"op\":\"%s\",\"args\":[", r->seq++, op);
    for (int i = 0; i < n; i++)
        fprintf(r->out, "%s%.17g", i ? "," : "", args[i]);
    fprintf(r->out, "],\"line\":%d,\"before\":", line);
    write_state(r->out, before, fields);
    fputs(",\"after\":", r->out);
    write_state(r->out, after, fields);
    fputs("}\n", r->out);
    r->ops++;
}

void recorder_param(fbtm_recorder *r, const char *name, int value, int from_input, int line)
{
    fprintf(r->out, "{\"seq\":%ld,\"op\":\"param\",\"name\":\"%s\",\"value\":%d,\"origin\":\"%s\",\"line\":%d}\n",
            r->seq++, name, value, from_input ? "input" : "default", line);
    r->ops++;
}

void recorder_error(fbtm_recorder *r, const char *code, const char *during, int line)
{
    fprintf(r->out, "{\"seq\":%ld,\"op\":\"error\",\"code\":\"%s\",\"during\":\"%s\",\"line\":%d}\n",
            r->seq++, code, during, line);
    fflush(r->out);
}

void recorder_end(fbtm_recorder *r)
{
    fprintf(r->out, "{\"seq\":%ld,\"op\":\"end\",\"ops\":%ld}\n", r->seq++, r->ops);
    fflush(r->out);
}
