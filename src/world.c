#include "world.h"

#include <math.h>

static const double PI = 3.14159265358979323846;

void world_init(fbtm_state *s)
{
    *s = (fbtm_state){.heading = 90.0, .pen_down = 1, .r = 255, .g = 209, .b = 102, .width = 3.0};
}

static double wrap_degrees(double d)
{
    d = fmod(d, 360.0);
    if (d < 0.0)
        d += 360.0;
    return d >= 360.0 ? 0.0 : d;
}

int world_move(fbtm_state *s, double distance)
{
    if (!isfinite(distance) || fabs(distance) > FBTM_MAX_DISTANCE)
        return -1;
    double radians = s->heading * (PI / 180.0);
    s->x += distance * cos(radians);
    s->y += distance * sin(radians);
    return 0;
}

int world_turn(fbtm_state *s, double degrees)
{
    if (!isfinite(degrees) || fabs(degrees) > FBTM_MAX_TURN)
        return -1;
    s->heading = wrap_degrees(s->heading + degrees);
    return 0;
}

void world_set_pen(fbtm_state *s, int down) { s->pen_down = down ? 1 : 0; }

static int is_channel(int v) { return v >= 0 && v <= 255; }

int world_set_color(fbtm_state *s, int r, int g, int b)
{
    if (!is_channel(r) || !is_channel(g) || !is_channel(b))
        return -1;
    s->r = r;
    s->g = g;
    s->b = b;
    return 0;
}

int world_set_width(fbtm_state *s, double width)
{
    if (!isfinite(width) || width <= 0.0 || width > FBTM_MAX_WIDTH)
        return -1;
    s->width = width;
    return 0;
}
