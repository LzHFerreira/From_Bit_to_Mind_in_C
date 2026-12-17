// Plain-language explanations of failed runs. Details stay in Engineer mode.

const OP_LIMITS = {
  forward: 'a distance between -100000 and 100000',
  backward: 'a distance between -100000 and 100000',
  left: 'an angle between -36000 and 36000',
  right: 'an angle between -36000 and 36000',
  set_color: 'three numbers from 0 to 255',
  set_pen_width: 'a width above 0 and up to 64',
  param: 'a lowercase name and a default between its min and max',
};

const STATUS = {
  compile_error: 'The compiler could not understand the program yet. The red line number shows where it got stuck.',
  compile_timeout: 'Compiling took longer than 15 seconds, so it was stopped.',
  event_limit: 'The program tried to make more than 10,000 drawing moves, so it was stopped. Here is what it drew first.',
  timeout: 'The program ran for more than 3 seconds without finishing, so it was stopped.',
  output_limit: 'The program printed far too much text, so it was stopped.',
  source_too_large: 'The program is longer than 32 KiB.',
  invalid_events: 'The recording did not match the event format, so playback stops at the last valid event.',
  invalid_param_input: 'A chosen number is outside the range the program allows for it.',
  invalid_params: 'The chosen numbers could not be sent to the program.',
  http_403: 'This studio only runs the approved examples. Choose an example and change its numbers.',
  http_409: 'Another program is still running. Try again in a moment.',
  bridge_unreachable: 'The local FBTM server is not answering. Is bridge/server.py still running?',
};

export function explain(result) {
  if (!result || result.ok || result.stage === 'idle') return null;
  const last = result.events?.at(-1);
  if (result.status === 'invalid_argument' && last) {
    return { line: last.line, text: `Line ${last.line} asked for something the explorer cannot do: ${last.during} needs ${OP_LIMITS[last.during]}.` };
  }
  const text = STATUS[result.status] ?? `The program did not finish normally (${result.status}). Engineer mode shows the details.`;
  const error = firstError(result.diagnostics ?? '');
  return error ? { line: error.line, text: `${text}\nLine ${error.line ?? '?'}: ${error.message}` } : { text };
}

// The first compiler error and its line in program.c (via the macro-expansion note
// when the error is reported inside fbtm.h).
function firstError(diagnostics) {
  const error = /^(.*?):(\d+):\d+: (?:fatal )?error: (.*)$/m.exec(diagnostics);
  if (!error) return null;
  const inProgram = error[1].endsWith('program.c') ? error[2]
    : /program\.c:(\d+):\d+: note: in expansion/.exec(diagnostics.slice(error.index))?.[1];
  return { line: inProgram ? Number(inProgram) : undefined, message: error[3] };
}
