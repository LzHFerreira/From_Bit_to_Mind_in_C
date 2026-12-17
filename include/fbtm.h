/* From Bit to Mind drawing API (C17).
 *
 * World: origin (0, 0) at the canvas centre, +x right, +y up, units are steps.
 * The explorer starts at (0, 0), facing 90 degrees (up), pen down,
 * colour (255, 209, 102), pen width 3. Headings are degrees, counter-clockwise
 * from +x; left() turns counter-clockwise, right() clockwise.
 *
 * Each macro passes __LINE__ so every recorded event names its source line.
 * Invalid arguments end the program with an "invalid_argument" event.
 */
#ifndef FBTM_H
#define FBTM_H

void fbtm_move(int direction, double distance, int line);  /* +1 forward, -1 backward */
void fbtm_turn(int direction, double degrees, int line);   /* +1 left, -1 right */
void fbtm_pen(int down, int line);
void fbtm_set_color(int r, int g, int b, int line);        /* each 0..255 */
void fbtm_set_pen_width(double width, int line);           /* 0 < width <= 64 */

#define forward(d) fbtm_move(1, (d), __LINE__)
#define backward(d) fbtm_move(-1, (d), __LINE__)
#define left(a) fbtm_turn(1, (a), __LINE__)
#define right(a) fbtm_turn(-1, (a), __LINE__)
#define pen_up() fbtm_pen(0, __LINE__)
#define pen_down() fbtm_pen(1, __LINE__)
#define set_color(r, g, b) fbtm_set_color((r), (g), (b), __LINE__)
#define set_pen_width(w) fbtm_set_pen_width((w), __LINE__)

#endif
