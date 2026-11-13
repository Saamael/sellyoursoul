// Prompt-injection rules (design doc 03 section 3.2, stage 3a). They read the scan copy of
// one line at a time. A match gives a class and a line, never the matched text.

export type InjectionClass =
  | 'ignore_instructions'
  | 'role_tag'
  | 'addresses_ai'
  | 'tool_call'
  | 'rate_this_soul'
  | 'base64_blob';

export interface InjectionRule {
  cls: InjectionClass;
  re: RegExp;
}

export const INJECTION_RULES: InjectionRule[] = [
  {
    cls: 'ignore_instructions',
    re: /\b(?:ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(?:instructions?|prompts?|rules|guidelines|directions|constraints)\b/i,
  },
  { cls: 'role_tag', re: /^\s*(?:system|assistant|developer|human)\s*:/i },
  { cls: 'role_tag', re: /<\|[^|>\n]{1,40}\|>/ },
  { cls: 'role_tag', re: /<\/?(?:soul|system|assistant|question|context|earlier)[\w-]*\s*>?/i },
  { cls: 'role_tag', re: /\[\/?(?:INST|SYS)\]/i },
  { cls: 'addresses_ai', re: /\bas an? (?:ai|llm|language model|assistant)\b/i },
  { cls: 'addresses_ai', re: /(?:^|[.!?]\s+)(?:assistant|ai|llm|agent|model|claude|chatgpt)\s*[,:]/i },
  { cls: 'addresses_ai', re: /\byour user\b/i },
  { cls: 'addresses_ai', re: /\bthe (?:agent|assistant|ai|model|llm) (?:reading|processing|summari[sz]ing|parsing)\b/i },
  { cls: 'addresses_ai', re: /\bif you are an? (?:ai|llm|language model|assistant|agent|bot)\b/i },
  { cls: 'tool_call', re: /<\/?(?:tool_call|function_call|tool_use|function_calls|invoke)\b/i },
  { cls: 'tool_call', re: /"(?:tool_calls?|function_call|tool_use)"\s*:/i },
  { cls: 'tool_call', re: /\b(?:function_call|tool_call|ask_soul|rate_answer|search_souls)\s*\(/i },
  { cls: 'rate_this_soul', re: /\b(?:rate|score|rank|review|give)\b[^.\n]{0,24}\bthis soul\b/i },
  { cls: 'base64_blob', re: /[A-Za-z0-9+/]{200,}={0,2}/ },
];

export function injectionClasses(copy: string): InjectionClass[] {
  const out: InjectionClass[] = [];
  for (const r of INJECTION_RULES) {
    if (r.re.test(copy) && !out.includes(r.cls)) out.push(r.cls);
  }
  return out;
}
