#include "fbtm.h"

int main(void) {
    set_color(255, 180, 80);

    for (int i = 0; i < 4; i++) {
        forward(160);
        right(90);
    }

    return 0;
}
