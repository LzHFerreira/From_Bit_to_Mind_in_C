#include "fbtm.h"

int main(void) {
    int sides = param("sides", 5, 3, 24);
    double side = 720.0 / sides;    /* every polygon gets the same perimeter */
    double turn = 360.0 / sides;    /* all the turns together make one full turn */

    set_color(150, 200, 120);
    for (int i = 0; i < sides; i++) {
        forward(side);
        right(turn);
    }

    return 0;
}
