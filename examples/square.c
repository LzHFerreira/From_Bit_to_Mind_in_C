#include "fbtm.h"

int main(void) {
    int size = param("size", 160, 20, 300);

    set_color(255, 180, 80);
    for (int i = 0; i < 4; i++) {
        forward(size);
        right(90);
    }

    return 0;
}
