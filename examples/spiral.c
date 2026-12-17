#include "fbtm.h"

int main(void) {
    int turn = param("turn", 89, 60, 150);
    int growth = param("growth", 3, 1, 8);
    double length = 2;

    for (int i = 0; i < 120; i++) {
        set_color(80 + i, 220 - i, 255);
        forward(length);
        right(turn);
        length = length + growth;
    }

    return 0;
}
