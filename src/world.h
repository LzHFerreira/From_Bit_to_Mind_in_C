/* Mutable explorer state and the geometry that changes it. No I/O. */
#ifndef FBTM_WORLD_H
#define FBTM_WORLD_H

#define FBTM_MAX_DISTANCE 100000.0
#define FBTM_MAX_TURN 36000.0
#define FBTM_MAX_WIDTH 64.0

typedef struct {
    double x, y;      /* position in steps */
    double heading;   /* degrees in [0, 360), counter-clockwise from +x */
    int pen_down;     /* 1 draws while moving */
    int r, g, b;      /* pen colour, 0..255 */
    double width;     /* pen width */
} fbtm_state;

void world_init(fbtm_state *s);
/* Each returns 0 on success, -1 (state unchanged) for an invalid argument. */
int world_move(fbtm_state *s, double distance);
int world_turn(fbtm_state *s, double degrees);
void world_set_pen(fbtm_state *s, int down);
int world_set_color(fbtm_state *s, int r, int g, int b);
int world_set_width(fbtm_state *s, double width);

#endif
