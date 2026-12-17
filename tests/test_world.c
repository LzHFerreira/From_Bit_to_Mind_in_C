/* Unit tests for src/world.c geometry and validation. */
#include "world.h"

#include <math.h>
#include <stdio.h>

static int failures;
#define CHECK(cond) do { if (!(cond)) { fprintf(stderr, "%s:%d: CHECK(%s)\n", __FILE__, __LINE__, #cond); failures++; } } while (0)

static int near(double a, double b) { return fabs(a - b) <= 1e-9; }

static int same(const fbtm_state *a, const fbtm_state *b)
{
    return a->x == b->x && a->y == b->y && a->heading == b->heading && a->pen_down == b->pen_down
        && a->r == b->r && a->g == b->g && a->b == b->b && a->width == b->width;
}

static void test_initial_state_and_reset(void)
{
    fbtm_state s, fresh;
    world_init(&fresh);
    CHECK(fresh.x == 0.0 && fresh.y == 0.0 && fresh.heading == 90.0 && fresh.pen_down == 1);
    CHECK(fresh.r == 255 && fresh.g == 209 && fresh.b == 102 && fresh.width == 3.0);
    world_init(&s);
    world_move(&s, 40.0);
    world_turn(&s, 33.0);
    world_init(&s);
    CHECK(same(&s, &fresh));
}

static void test_forward_backward_and_rotation(void)
{
    fbtm_state s;
    world_init(&s);
    CHECK(world_move(&s, 100.0) == 0 && near(s.x, 0.0) && near(s.y, 100.0));
    CHECK(world_turn(&s, -90.0) == 0 && near(s.heading, 0.0));
    CHECK(world_move(&s, 50.0) == 0 && near(s.x, 50.0) && near(s.y, 100.0));
    CHECK(world_move(&s, -50.0) == 0 && near(s.x, 0.0) && near(s.y, 100.0));
    CHECK(world_turn(&s, -90.0) == 0 && near(s.heading, 270.0));
    CHECK(world_turn(&s, 450.0) == 0 && near(s.heading, 0.0));
    CHECK(world_turn(&s, -1e-17) == 0 && s.heading >= 0.0 && s.heading < 360.0);
}

static void test_left_rotation_and_pen(void)
{
    fbtm_state s;
    world_init(&s);
    CHECK(world_turn(&s, 45.0) == 0 && near(s.heading, 135.0));
    CHECK(world_move(&s, 10.0) == 0 && near(s.x, -10.0 / sqrt(2.0)) && near(s.y, 10.0 / sqrt(2.0)));
    world_set_pen(&s, 0);
    CHECK(s.pen_down == 0);
    world_set_pen(&s, 7);
    CHECK(s.pen_down == 1);
}

static void test_invalid_arguments_leave_state_unchanged(void)
{
    fbtm_state s, before;
    world_init(&s);
    before = s;
    CHECK(world_move(&s, NAN) == -1 && world_move(&s, INFINITY) == -1);
    CHECK(world_move(&s, FBTM_MAX_DISTANCE * 2.0) == -1 && world_turn(&s, NAN) == -1);
    CHECK(world_turn(&s, FBTM_MAX_TURN + 1.0) == -1);
    CHECK(world_set_color(&s, 256, 0, 0) == -1 && world_set_color(&s, 0, -1, 0) == -1);
    CHECK(world_set_width(&s, 0.0) == -1 && world_set_width(&s, FBTM_MAX_WIDTH + 1.0) == -1);
    CHECK(same(&s, &before));
    CHECK(world_set_color(&s, 1, 2, 3) == 0 && s.r == 1 && s.g == 2 && s.b == 3);
    CHECK(world_set_width(&s, 7.5) == 0 && s.width == 7.5);
}

/* A regular polygon walked with right turns of 360/sides must close. */
static void check_polygon_closes(int sides)
{
    fbtm_state s;
    world_init(&s);
    for (int i = 0; i < sides; i++) {
        world_move(&s, 100.0);
        world_turn(&s, -360.0 / sides);
    }
    CHECK(hypot(s.x, s.y) <= 1e-9);
    CHECK(near(s.heading, 90.0));
}

static void test_polygon_closure(void)
{
    check_polygon_closes(3);
    check_polygon_closes(4);
    check_polygon_closes(7);
    check_polygon_closes(24);
}

int main(void)
{
    test_initial_state_and_reset();
    test_forward_backward_and_rotation();
    test_left_rotation_and_pen();
    test_invalid_arguments_leave_state_unchanged();
    test_polygon_closure();
    printf("%s (%d failures)\n", failures ? "FAIL" : "PASS", failures);
    return failures != 0;
}
