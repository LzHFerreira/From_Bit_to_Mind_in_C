#include "fbtm.h"

/* Each branch draws itself, then two smaller branches, then walks back. */
void branch(double length, int depth) {
    if (depth == 0) {
        return;
    }

    set_pen_width(depth);
    set_color(90 + depth * 5, 230 - depth * 10, 110);
    forward(length);

    left(25);
    branch(length * 0.72, depth - 1);
    right(50);
    branch(length * 0.72, depth - 1);
    left(25);

    pen_up();
    backward(length);
    pen_down();
}

int main(void) {
    pen_up();
    backward(200);
    pen_down();

    branch(120, 7);
    return 0;
}
