/* Adjustable program parameters, supplied by the studio as environment
 * variables FBTM_PARAM_<name>=<integer>. */
#ifndef FBTM_PARAMS_H
#define FBTM_PARAMS_H

enum { PARAM_OK = 0, PARAM_BAD_DECLARATION = -1, PARAM_BAD_INPUT = -2, PARAM_OUT_OF_RANGE = -3 };

int param_name_valid(const char *name);
/* Resolves *value from the environment or fallback; returns a PARAM_ code. */
int param_resolve(const char *name, int fallback, int min, int max, int *value, int *from_input);

#endif
