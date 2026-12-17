/* Serialization tests for src/events.c: exact lines of the fbtm.events/1 contract. */
#include "events.h"

#include <stdio.h>
#include <string.h>

static int failures;
#define CHECK(cond) do { if (!(cond)) { fprintf(stderr, "%s:%d: CHECK(%s)\n", __FILE__, __LINE__, #cond); failures++; } } while (0)

static void expect_line(FILE *f, const char *expected)
{
    char line[512] = "";
    if (!fgets(line, sizeof line, f))
        line[0] = '\0';
    line[strcspn(line, "\n")] = '\0';
    if (strcmp(line, expected) != 0) {
        fprintf(stderr, "expected %s\n     got %s\n", expected, line);
        failures++;
    }
}

static void test_begin_ops_param_and_end_in_order(void)
{
    FILE *f = tmpfile();
    fbtm_recorder r;
    fbtm_state s, before;
    world_init(&s);
    recorder_begin(&r, f, &s);
    before = s;
    world_turn(&s, -90.0);
    double angle = 90.0;
    recorder_op(&r, "right", &angle, 1, 7, FIELD_H, &before, &s);
    recorder_param(&r, "sides", 5, 1, 4);
    recorder_end(&r);
    rewind(f);
    expect_line(f, "{\"seq\":0,\"op\":\"begin\",\"schema\":\"fbtm.events/1\",\"max_ops\":10000,"
                   "\"state\":{\"x\":0,\"y\":0,\"h\":90,\"pen\":1,\"rgb\":[255,209,102],\"w\":3}}");
    expect_line(f, "{\"seq\":1,\"op\":\"right\",\"args\":[90],\"line\":7,\"before\":{\"h\":90},\"after\":{\"h\":0}}");
    expect_line(f, "{\"seq\":2,\"op\":\"param\",\"name\":\"sides\",\"value\":5,\"origin\":\"input\",\"line\":4}");
    expect_line(f, "{\"seq\":3,\"op\":\"end\",\"ops\":2}");
    fclose(f);
}

static void test_only_changed_fields_are_recorded(void)
{
    FILE *f = tmpfile();
    fbtm_recorder r;
    fbtm_state s, before;
    world_init(&s);
    recorder_begin(&r, f, &s);
    before = s;
    world_set_color(&s, 1, 2, 3);
    double args[3] = {1, 2, 3};
    recorder_op(&r, "set_color", args, 3, 9, FIELD_RGB, &before, &s);
    recorder_error(&r, "invalid_argument", "forward", 10);
    rewind(f);
    char skip[512];
    CHECK(fgets(skip, sizeof skip, f) != NULL);
    expect_line(f, "{\"seq\":1,\"op\":\"set_color\",\"args\":[1,2,3],\"line\":9,"
                   "\"before\":{\"rgb\":[255,209,102]},\"after\":{\"rgb\":[1,2,3]}}");
    expect_line(f, "{\"seq\":2,\"op\":\"error\",\"code\":\"invalid_argument\",\"during\":\"forward\",\"line\":10}");
    fclose(f);
}

static void test_operation_limit(void)
{
    FILE *f = tmpfile();
    fbtm_recorder r;
    fbtm_state s;
    world_init(&s);
    recorder_begin(&r, f, &s);
    r.ops = FBTM_MAX_OPS - 1;
    CHECK(!recorder_full(&r));
    recorder_op(&r, "pen_up", NULL, 0, 1, FIELD_PEN, &s, &s);
    CHECK(recorder_full(&r));
    fclose(f);
}

int main(void)
{
    test_begin_ops_param_and_end_in_order();
    test_only_changed_fields_are_recorded();
    test_operation_limit();
    printf("%s (%d failures)\n", failures ? "FAIL" : "PASS", failures);
    return failures != 0;
}
