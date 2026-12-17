#include "fbtm.h"

int main(void) {
    double length = 2;

    for (int i = 0; i < 120; i++) {
        set_color(80 + i, 220 - i, 255);
        forward(length);
        right(89);
        length = length + 3;
    }

    return 0;
}
