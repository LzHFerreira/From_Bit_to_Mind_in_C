#include "fbtm.h"

/* Move without drawing: lift the pen, walk, put it down again. */
void travel(double distance) {
    pen_up();
    forward(distance);
    pen_down();
}

void sun(int rays) {
    set_color(255, 196, 70);
    set_pen_width(4);
    for (int i = 0; i < rays; i++) {
        forward(40);
        travel(-40);   /* back to the centre without drawing */
        right(360.0 / rays);
    }
}

void flower(int red, int green, int blue) {
    set_color(110, 190, 120);   /* stem */
    set_pen_width(3);
    forward(90);
    set_color(red, green, blue);
    for (int i = 0; i < 8; i++) {   /* petals */
        forward(22);
        backward(22);
        right(45);
    }
    pen_up();
    backward(90);
    pen_down();
}

int main(void) {
    int rays = param("rays", 12, 4, 36);
    int colours[3][3] = {{240, 120, 150}, {150, 140, 255}, {255, 160, 80}};

    right(90);              /* face right, then draw the ground */
    travel(-260);
    set_color(120, 100, 80);
    forward(520);

    left(180);              /* plant three flowers walking back */
    for (int i = 0; i < 3; i++) {
        travel(130);
        right(90);          /* face up */
        flower(colours[i][0], colours[i][1], colours[i][2]);
        left(90);
    }

    right(90);              /* climb into the sky for the sun */
    travel(260);
    sun(rays);
    return 0;
}
