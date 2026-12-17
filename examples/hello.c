#include "fbtm.h"

int main(void) {
    int distance = param("distance", 150, 10, 300);

    forward(distance);
    return 0;
}
