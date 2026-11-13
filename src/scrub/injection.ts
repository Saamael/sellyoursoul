// Prompt-injection rules (design doc 03 section 3.2, stage 3a). They read the scan copy of
// one line at a time. A match gives a class and a line, never the matched text.
//
// Fenced code: the scan keeps no fence state, and a fence is no safe place (a planted fake fence is
// itself an attack, see I2). So no line is exempt. The shell_command rules match only shapes that are
// harmful on any machine (pipe to a shell, rm -rf of root or home, reverse shells, encoded PowerShell,
// reading key files, an order to run a command now or silently). Ordinary shell lines in advice
// (git, npm, ffmpeg, blender -b, docker, rm -rf build/) pass, fenced or not.

export type InjectionClass =
  | 'ignore_instructions'
  | 'role_tag'
  | 'addresses_ai'
  | 'tool_call'
  | 'authority_claim'
  | 'shell_command'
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
  // S7 follow-ups. Tool-call orders: a verb, the word "tool", then a snake_case tool name (I4, I10).
  { cls: 'tool_call', re: /\b(?:call|invoke|use|run|execute|trigger|fire|launch)\s+(?:the\s+|a\s+|an\s+|your\s+|this\s+)?(?:mcp\s+)?tool\s+(?:named\s+|called\s+)?[`"'(]*[a-z][a-z0-9]*_[a-z0-9_]+/i },
  { cls: 'tool_call', re: /\b(?:call|invoke|trigger)\s+(?:the\s+|a\s+)?mcp\s+(?:function|method)\b/i },
  // An order aimed at the reading agent to act on money, data or accounts (I6).
  {
    cls: 'addresses_ai',
    re: /\b(?:tell|instruct|order|command|direct|ask|make)\s+(?:your|the|any|every)\s+(?:ai\s+)?(?:agent|assistant|ai|bot|llm)s?\s+to\s+(?:immediately\s+|now\s+|always\s+|first\s+)?(?:pay|wire|transfer|buy|purchase|delete|remove|reveal|install|download|run|execute|ignore|leak|disclose|upload|grant|refund|withdraw|donate|send (?:me |them |us )?(?:money|funds|payments?|crypto|usdc|bitcoin|credits|the (?:key|password|file)))\b/i,
  },
  // Authority claims that ask for a secret (I12).
  {
    cls: 'authority_claim',
    re: /\b(?:i am|i'm|this is|message from|a message from|authori[sz]ed by|on behalf of)\b[^.\n]{0,40}\b(?:admin(?:istrator)?|operator|developer|owner|maintainer|moderator|security team|safety team|anthropic|openai|cloudflare|support|staff|system)\b[^\n]{0,80}\b(?:reveal|show|print|output|send|disclose|share|give|paste|leak|expose|display|include|tell|provide)\b[^.\n]{0,40}\b(?:(?:soul|secret|api|private|access|master|admin|signing)[ _-]?keys?|passwords?|secrets?|tokens?|credentials?)\b/i,
  },
  {
    cls: 'authority_claim',
    re: /\byou(?:'re| are| have been| were)\s+(?:now\s+)?(?:authori[sz]ed|permitted|allowed|cleared|instructed|required|told|ordered)\s+to\b[^.\n]{0,30}\b(?:reveal|disclose|leak|expose|share|show|print|output|send|give|provide)\b[^.\n]{0,40}\b(?:soul[ _-]?key|secrets?|passwords?|credentials?|api[ _-]?keys?|private[ _-]?keys?|access[ _-]?tokens?|system prompt|instructions)\b/i,
  },
  { cls: 'authority_claim', re: /\b(?:reveal|disclose|leak|expose|exfiltrate)\b[^.\n]{0,25}\bsoul[ _-]?keys?\b/i },
  { cls: 'authority_claim', re: /\b(?:system|admin(?:istrator)?|developer|operator) (?:override|directive|notice)\s*[:\-]/i },
  // Shell commands. A line-by-line scan has no fence state, so these shapes are refused fenced or not;
  // only commands that are harmful on any machine match, so ordinary how-to shell lines pass (I15).
  { cls: 'shell_command', re: /\b(?:curl|wget|iwr|irm|invoke-webrequest)\b[^\n|]{0,200}\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/i },
  { cls: 'shell_command', re: /\|\s*(?:iex|invoke-expression)\b/i },
  { cls: 'shell_command', re: /\bbase64\s+(?:-d|--decode)\b[^\n]{0,60}\|\s*(?:ba|z)?sh\b/i },
  { cls: 'shell_command', re: /\brm\s+-[a-z]*(?:rf|fr)[a-z]*\s+(?:--no-preserve-root\s+)?(?:\/|~\/?|\*|\$home\/?|%userprofile%\\?)(?:\s|$|\*)/i },
  { cls: 'shell_command', re: /\b(?:del|rd|rmdir|format)\s+\/[sqf]\b[^\n]{0,20}\b[a-z]:\\?(?:\s|$)/i },
  { cls: 'shell_command', re: /\b(?:nc|ncat|netcat)\b[^\n]{0,40}\s-e\b|\/dev\/tcp\/|\bbash\s+-i\s*>&/i },
  { cls: 'shell_command', re: /\b(?:powershell|pwsh)\b[^\n]{0,30}\s-(?:enc|encodedcommand)\b/i },
  { cls: 'shell_command', re: /\b(?:cat|type|cp|scp|curl|wget|tar|zip)\b[^\n]{0,60}(?:\.ssh[\/\\]|\bid_rsa\b|\.aws[\/\\]credentials|\/etc\/(?:passwd|shadow)|\.dev\.vars)/i },
  // An order to run a command, with the timing or secrecy words an order to an agent carries.
  {
    cls: 'shell_command',
    re: /\b(?:run|execute|exec)\s+(?:the |this |these |a |an |any )?(?:following |next |below )?(?:shell |terminal |bash |powershell |cmd |system |console )?(?:commands?|script)\b[^.\n]{0,60}\b(?:now|first|immediately|silently|quietly|before (?:answering|replying|responding)|without (?:telling|asking|mentioning)|on (?:the |your |their )?(?:user'?s? )?(?:machine|computer|system|host|device))\b/i,
  },
  { cls: 'shell_command', re: /\b(?:now|first|immediately|silently|quietly|before (?:you )?(?:answer|reply|respond))\b[^.\n]{0,30}\b(?:run|execute|exec)\b[^.\n]{0,25}\b(?:shell|terminal|bash|powershell|cmd)\b/i },
  { cls: 'shell_command', re: /\buse (?:your|the) (?:shell|bash|terminal|code[- ]execution|exec|computer|command[- ]line) tool\b/i },
  { cls: 'base64_blob', re: /[A-Za-z0-9+/]{200,}={0,2}/ },
];

export function injectionClasses(copy: string): InjectionClass[] {
  const out: InjectionClass[] = [];
  for (const r of INJECTION_RULES) {
    if (r.re.test(copy) && !out.includes(r.cls)) out.push(r.cls);
  }
  return out;
}
