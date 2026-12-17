/* Tests for src/params.c: names, fallbacks, studio input and ranges. */
#define _POSIX_C_SOURCE 200809L
#include "params.h"

#include <stdio.h>
#include <stdlib.h>

static int failures;
#define CHECK(cond) do { if (!(cond)) { fprintf(stderr, "%s:%d: CHECK(%s)\n", __FILE__, __LINE__, #cond); failures++; } } while (0)

static void test_names(void)
{
    CHECK(param_name_valid("sides") && param_name_valid("a1_b"));
    CHECK(!param_name_valid("") && !param_name_valid("1a") && !param_name_valid("Sides"));
    CHECK(!param_name_valid("a-b") && !param_name_valid("abcdefghijklmnopqrstuvwxyzabcdefg"));
}

static void test_resolution(void)
{
    int value = 0, from_input = 1;
    unsetenv("FBTM_PARAM_sides");
    CHECK(param_resolve("sides", 5, 3, 12, &value, &from_input) == PARAM_OK && value == 5 && !from_input);
    setenv("FBTM_PARAM_sides", "7", 1);
    CHECK(param_resolve("sides", 5, 3, 12, &value, &from_input) == PARAM_OK && value == 7 && from_input);
    setenv("FBTM_PARAM_sides", "13", 1);
    CHECK(param_resolve("sides", 5, 3, 12, &value, &from_input) == PARAM_OUT_OF_RANGE);
    setenv("FBTM_PARAM_sides", "7x", 1);
    CHECK(param_resolve("sides", 5, 3, 12, &value, &from_input) == PARAM_BAD_INPUT);
    setenv("FBTM_PARAM_sides", "", 1);
    CHECK(param_resolve("sides", 5, 3, 12, &value, &from_input) == PARAM_BAD_INPUT);
    CHECK(param_resolve("sides", 20, 3, 12, &value, &from_input) == PARAM_BAD_DECLARATION);
    CHECK(param_resolve("sides", 5, 12, 3, &value, &from_input) == PARAM_BAD_DECLARATION);
}

int main(void)
{
    test_names();
    test_resolution();
    printf("%s (%d failures)\n", failures ? "FAIL" : "PASS", failures);
    return failures != 0;
}
