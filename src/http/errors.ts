// The error table of design section 7.3, as one typed map. Messages are copied exactly.
// They name the class of problem and a line number, never a key, a finding, a question
// or part of any of them. Rows marked "added" are not in 7.3; they are needed by the
// validators and the router, and follow voice.md the same way.

export interface ErrorSpec {
  status: number;
  message: string;
}

export const ERRORS = {
  no_credit: {
    status: 402,
    message: 'Your credit is used up. Nothing was charged for this question. Add credit, or ask from an agent with a wallet.',
  },
  rate_limited: {
    status: 429,
    message: "That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.",
  },
  answer_failed: {
    status: 502,
    message: "The soul couldn’t answer just now. Nothing was charged. Ask again in a moment.",
  },
  wrong_key: {
    status: 401,
    message: "That key doesn’t open anything here. Nothing was changed. Check that you used the key file from your upload.",
  },
  file_too_big: {
    status: 413,
    message: 'This soul is 812,400 bytes. The limit is 750,000. Nothing was saved. Trim it and drop it again.',
  },
  format_problems: {
    status: 422,
    message:
      'We found 3 problems in the chunk format, such as a broken link in `look.light` (line 212). Nothing was saved. Fix them and drop the file again.',
  },
  not_in_format: {
    status: 422,
    message: 'This file has no chunk headings. Nothing was saved. Use the prompt to write the soul in chunks, then drop it again.',
  },
  secret_found: {
    status: 422,
    message: 'We found 2 things that look like API keys (lines 212 and 488). Nothing was saved. Remove them and drop the file again.',
  },
  names_found: {
    status: 422,
    message:
      'We found what look like 3 names of people or clients, on lines 40, 41 and 97. Nothing was saved. Replace them with placeholders such as [client] and drop the file again.',
  },
  injection_found: {
    status: 422,
    message:
      'We found text that gives orders to an AI, on line 40. Nothing was saved. A soul holds advice for people. Remove it and drop the file again.',
  },
  hidden_text: {
    status: 422,
    message: 'We found hidden text on line 12. Nothing was saved. Remove it and drop the file again.',
  },
  too_thin: {
    status: 422,
    message:
      'This soul reads as general advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.',
  },
  scan_unavailable: {
    status: 503,
    message: 'The scan could not finish. Nothing was saved. Try again in a minute.',
  },
  quota_full: {
    status: 429,
    message:
      'This network has had its free keys for today. Nothing was charged. Use the key already in this browser, or come back tomorrow.',
  },
  // added: POST /api/keys/agent, the free key an agent asks for itself
  agent_key_taken: {
    status: 429,
    message: 'This computer or its network already has its free key. Nothing was created. Use the key that was saved. If it is lost, a person can get one in the browser on the Connect page.',
  },
  agent_keys_paused: {
    status: 429,
    message: 'The free keys for agents are all given out for today. Nothing was created. Come back tomorrow, or a person can get one in the browser on the Connect page.',
  },
  // added: the checks on POST /api/keys/demo against taking free keys again and again
  candle_device: {
    status: 429,
    message:
      'This browser has already had its free key. Nothing was created. Use the key you saved: on the home page, choose “Already have a candle? Bring it back” and load the key file or paste the key. If it is lost, write to us: the address is on the Privacy page.',
  },
  // Where the page must ask before reading the browser (DEVICE_MARK=ask_eu), a free key needs the yes and the mark.
  candle_consent: {
    status: 403,
    message:
      'A free key here needs a one-time check of this browser. It only protects us from people taking many. Nothing was created. Reload the page, press the button again and say yes.',
  },
  candle_vpn: {
    status: 403,
    message:
      "Free keys aren’t given out on VPN or server networks. Nothing was created. Turn the VPN or private relay off for a moment and try again, or use a key you already have.",
  },
  candles_paused: {
    status: 429,
    message: "Today’s free keys are all given out. Nothing was created. Come back tomorrow, or use a key you already have.",
  },
  promo_empty: {
    status: 429,
    message: "All of today’s free credit has been given out. Nothing was charged. Come back tomorrow.",
  },
  turnstile_failed: {
    status: 400,
    message: "We couldn’t check this browser. Nothing was created. Reload the page and try again.",
  },
  secret_in_input: {
    status: 422,
    message: 'Your question looks like it contains a key. Nothing was sent or charged. Remove it and ask again.',
  },
  soul_unavailable: {
    status: 404,
    message: "This soul isn’t taking questions right now. Nothing was charged. Try another soul.",
  },
  payouts_not_live: {
    status: 501,
    message: 'Payouts are switched off right now. Your balance is safe. Nothing was sent.',
  },
  topup_failed: {
    status: 502,
    message: "We couldn’t start the top-up. Nothing was charged. Try again in a moment.",
  },

  // Added by task 1.14: codes of the answer service (src/answer/service.ts) and the publish route.
  not_text: {
    status: 422,
    message: 'This file isn’t plain text. Nothing was saved. Save it as UTF-8 text and drop it again.',
  },
  free_limit: {
    status: 402,
    message: "You’ve had 5 free answers from this soul. Nothing was charged. Ask another soul, or add credit.",
  },
  idem_conflict: {
    status: 409,
    message: 'That request id was already used for another soul. Nothing was charged. Use a new request id.',
  },
  in_progress: {
    status: 409,
    message: 'Your first try of this question is still running. Nothing was charged twice. Ask again in a moment.',
  },
  replay_expired: {
    status: 409,
    message: 'That answer is no longer stored. Nothing was charged again. Ask the question again with a new request id.',
  },
  version_superseded: {
    status: 409,
    message: 'A newer version replaced this one. Nothing was changed. Confirm the newest draft instead.',
  },
  soul_not_open: {
    status: 409,
    message: 'This soul is closed or being deleted. Nothing was changed. Check the soul key and try again.',
  },

  // Added (design 8.2 names soul_not_found, invalid_input and answer_not_found for tools).
  invalid_input: {
    status: 400,
    message: 'That request was not in the shape we expect. Nothing was changed or charged. Check the fields and send it again.',
  },
  soul_not_found: {
    status: 404,
    message: "We couldn’t find that soul. Nothing was charged. Check the soul id or search again.",
  },
  answer_not_found: {
    status: 404,
    message: "We couldn’t find that answer. Nothing was changed. Check the answer id and try again.",
  },
  not_found: {
    status: 404,
    message: "There is nothing at that address. Nothing was changed. Check the address and try again.",
  },
  method_not_allowed: {
    status: 405,
    message: 'That address does not take this kind of request. Nothing was changed. Check the method and try again.',
  },
  // Added by the payments work (PAYMENTS.md).
  payment_required: {
    status: 402,
    message: 'This answer is paid in USDC on Base. Nothing was charged. Sign the payment in the PAYMENT-REQUIRED header and send it again.',
  },
  payment_invalid: {
    status: 402,
    message: 'That payment did not check out. Nothing was charged. Sign a fresh payment for the amount and address in PAYMENT-REQUIRED.',
  },
  payment_failed: {
    status: 402,
    message: "The payment didn’t go through, so the answer was held back. Nothing was charged. Check the wallet’s USDC and try again.",
  },
  payments_off: {
    status: 503,
    message: 'Paying with a wallet is switched off right now. Nothing was charged. Use an API key, or try again later.',
  },
  topup_not_found: {
    status: 404,
    message: "We couldn’t find that top-up for this key. Nothing was charged. Check the top-up id.",
  },
  topup_closed: {
    status: 409,
    message: 'This top-up is already closed. Nothing was charged twice. Start a new top-up if you want more credit.',
  },
  transfer_not_found: {
    status: 409,
    message: "We couldn’t find a matching USDC transfer on Base yet. Nothing was charged. Wait for a few confirmations, then check the network and the exact amount.",
  },
  key_frozen: {
    status: 403,
    message: 'Paid credit on this key is on hold while a payment dispute is open. Nothing was charged. Write to support to sort it out.',
  },
  admin_only: {
    status: 401,
    message: 'This address is for the founder only. Nothing was changed.',
  },
  // added: the key door (src/mcp/door.ts). The request from the agent is too old, was already used, or was opened in another browser.
  door_expired: {
    status: 400,
    message: 'This request has faded away. Nothing was charged or shared. Go back to your agent and choose Connect again.',
  },
  // Added: the founder's gift candles (POST /api/admin/keys/gift).
  gift_idem_used: {
    status: 409,
    message: 'That request id already made a gift candle. Nothing was created. Its key was shown once; use a new request id for another gift.',
  },
  gift_pool_short: {
    status: 409,
    message: 'The free-credit pool holds less than this gift. Nothing was created. Choose a smaller amount.',
  },
  // Added: a key or a write must not cross plain HTTP, and another website may not send writes for its visitors.
  https_required: {
    status: 400,
    message: 'This address only works over HTTPS. Nothing was changed or charged. Send it again to https://, and treat any key you sent as seen.',
  },
  cross_site: {
    status: 403,
    message: 'Another website tried to send this for you. Nothing was changed or charged. Use this site or your agent directly.',
  },
  server_error: {
    status: 500,
    message: 'Something went wrong on our side. Nothing was charged. Try again in a moment.',
  },
} as const satisfies Record<string, ErrorSpec>;

export type ErrorCode = keyof typeof ERRORS;

export function isErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERRORS, code);
}

export interface ErrorBody {
  error: { code: ErrorCode; message: string; charged_micro: 0 } & Record<string, unknown>;
}

/** "line 40", "lines 40 and 41", "lines 40, 41 and 97". */
export function lineList(lines: number[]): string {
  const u = [...new Set(lines.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
  if (u.length === 0) return 'a line';
  if (u.length === 1) return `line ${u[0]}`;
  return `lines ${u.slice(0, -1).join(', ')} and ${u[u.length - 1]}`;
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

const fmt = (n: number): string => n.toLocaleString('en-US');

/** Messages that carry numbers. Each keeps the wording of its 7.3 row. */
export const messages = {
  fileTooBig(bytes: number, limit: number): string {
    return `This soul is ${fmt(bytes)} bytes. The limit is ${fmt(limit)}. Nothing was saved. Trim it and drop it again.`;
  },
  formatProblems(count: number, example?: { id: string; line: number }): string {
    const such = example ? `, such as a broken link in \`${example.id}\` (line ${example.line})` : '';
    return `We found ${count} ${plural(count, 'problem', 'problems')} in the chunk format${such}. Nothing was saved. Fix ${plural(count, 'it', 'them')} and drop the file again.`;
  },
  secretFound(lines: number[]): string {
    const n = new Set(lines).size;
    return `We found ${n} ${plural(n, 'thing that looks', 'things that look')} like ${plural(n, 'an API key', 'API keys')} (${lineList(lines)}). Nothing was saved. Remove ${plural(n, 'it', 'them')} and drop the file again.`;
  },
  namesFound(lines: number[], count: number): string {
    return `We found what ${plural(count, 'looks', 'look')} like ${count} ${plural(count, 'name', 'names')} of people or clients, on ${lineList(lines)}. Nothing was saved. Replace ${plural(count, 'it', 'them')} with placeholders such as [client] and drop the file again.`;
  },
  injectionFound(lines: number[]): string {
    return `We found text that gives orders to an AI, on ${lineList(lines)}. Nothing was saved. A soul holds advice for people. Remove it and drop the file again.`;
  },
  hiddenText(lines: number[]): string {
    return `We found hidden text on ${lineList(lines)}. Nothing was saved. Remove it and drop the file again.`;
  },
} as const;

export interface ErrorOptions {
  /** Replaces the table message. Build it with `messages`; never put input text in it. */
  message?: string;
  /** Extra fields, for example `findings` or `problems` as `{ class, line }` or `{ code, id, line }`. */
  extra?: Record<string, unknown>;
}

export function errorBody(code: ErrorCode, opts: ErrorOptions = {}): ErrorBody {
  const spec: ErrorSpec = ERRORS[code];
  return {
    error: {
      ...(opts.extra ?? {}),
      code,
      message: opts.message ?? spec.message,
      charged_micro: 0,
    },
  };
}
