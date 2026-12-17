#include "fbtm.h"

/* Two quarter-circle arcs make one petal and bring the explorer home. */
void petal(double step) {
    for (int side = 0; side < 2; side++) {
        for (int i = 0; i < 15; i++) {
            forward(step);
            right(6);
        }
        right(90);
    }
}

int main(void) {
    int petals = param("petals", 12, 3, 36);
    int size = param("size", 9, 3, 14);

    set_pen_width(2);
    for (int p = 0; p < petals; p++) {
        set_color(255, 100 + (p * 13) % 120, 140);
        petal(size);
        right(360.0 / petals);
    }

    return 0;
}
