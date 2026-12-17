#include "params.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

int param_name_valid(const char *name)
{
    if (!name || !(name[0] >= 'a' && name[0] <= 'z'))
        return 0;
    int n = 0;
    for (; name[n]; n++) {
        char c = name[n];
        if (n >= 32 || !((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_'))
            return 0;
    }
    return 1;
}

int param_resolve(const char *name, int fallback, int min, int max, int *value, int *from_input)
{
    if (!param_name_valid(name) || min > max || fallback < min || fallback > max)
        return PARAM_BAD_DECLARATION;
    char key[48];
    snprintf(key, sizeof key, "FBTM_PARAM_%s", name);
    const char *text = getenv(key);
    *from_input = text != NULL;
    if (!text) {
        *value = fallback;
        return PARAM_OK;
    }
    char *end;
    errno = 0;
    long v = strtol(text, &end, 10);
    if (errno || end == text || *end != '\0')
        return PARAM_BAD_INPUT;
    if (v < min || v > max)
        return PARAM_OUT_OF_RANGE;
    *value = (int)v;
    return PARAM_OK;
}
