#include "fbtm.h"

/* Each branch draws itself, then two smaller branches, then walks back. */
void branch(double length, int depth, int angle) {
    if (depth == 0) {
        return;
    }

    set_pen_width(depth);
    set_color(90 + depth * 5, 230 - depth * 10, 110);
    forward(length);

    left(angle);
    branch(length * 0.72, depth - 1, angle);
    right(2 * angle);
    branch(length * 0.72, depth - 1, angle);
    left(angle);

    pen_up();
    backward(length);
    pen_down();
}

int main(void) {
    int depth = param("depth", 7, 1, 10);   /* depth 10 makes 9,207 operations */
    int angle = param("angle", 25, 5, 60);

    pen_up();
    backward(200);
    pen_down();

    branch(120, depth, angle);
    return 0;
}
