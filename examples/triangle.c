#include "fbtm.h"

int main(void) {
    set_color(120, 220, 255);

    /* Three turns must add up to one full turn: 3 x 120 = 360 degrees. */
    for (int i = 0; i < 3; i++) {
        forward(200);
        right(120);
    }

    return 0;
}
