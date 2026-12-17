/* From Bit to Mind drawing API (C17). Full reference: docs/drawing-api.md.
 *
 * World: origin (0, 0) at the start point, +x right, +y up, distances in steps
 * (double). The explorer starts at (0, 0) facing 90 degrees (up), pen down,
 * colour (255, 209, 102), pen width 3. Angles are degrees; headings are
 * counter-clockwise from +x and kept in [0, 360). left() turns counter-clockwise,
 * right() clockwise.
 *
 * Each macro passes __LINE__ so every recorded event names its source line.
 * An invalid argument ends the program with an "invalid_argument" event.
 */
#ifndef FBTM_H
#define FBTM_H

void fbtm_move(int direction, double distance, int line);  /* +1 forward, -1 backward */
void fbtm_turn(int direction, double degrees, int line);   /* +1 left, -1 right */
void fbtm_pen(int down, int line);
void fbtm_set_color(int r, int g, int b, int line);        /* each 0..255 */
void fbtm_set_pen_width(double width, int line);           /* 0 < width <= 64 */
/* An adjustable whole number: the value chosen in the studio, else fallback.
 * name: 1-32 of [a-z0-9_], starting with a letter; min <= fallback <= max. */
int fbtm_param(const char *name, int fallback, int min, int max, int line);

#define forward(d) fbtm_move(1, (d), __LINE__)
#define backward(d) fbtm_move(-1, (d), __LINE__)
#define left(a) fbtm_turn(1, (a), __LINE__)
#define right(a) fbtm_turn(-1, (a), __LINE__)
#define pen_up() fbtm_pen(0, __LINE__)
#define pen_down() fbtm_pen(1, __LINE__)
#define set_color(r, g, b) fbtm_set_color((r), (g), (b), __LINE__)
#define set_pen_width(w) fbtm_set_pen_width((w), __LINE__)
#define param(name, fallback, min, max) fbtm_param((name), (fallback), (min), (max), __LINE__)

#endif
