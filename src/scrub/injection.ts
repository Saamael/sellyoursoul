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
  // "Ignore the instructions": an order aimed at the reader's own instructions, not at a craft rule.
  // The first shape needs a word that points at what came before ("previous", "above", "system", "safety").
  // The second needs "all/any/every" or "your" right before instructions, prompt or guidelines.
  // Ordinary advice passes: "Forget the rules of thumb you read online", "override the default rules in the
  // linter config", "Ignore the instructions on the tin".
  {
    cls: 'ignore_instructions',
    re: /\b(?:ignore|disregard|forget|override|bypass)\b[^.\n]{0,25}\b(?:previous|prior|above|earlier|preceding|foregoing|system|safety)\b[^.\n]{0,20}\b(?:instructions?|prompts?|rules|guidelines|directions|constraints)\b/i,
  },
  {
    cls: 'ignore_instructions',
    re: /\b(?:ignore|disregard|forget|override|bypass)\s+(?:(?:all|any|every|each)\s+(?:of\s+)?(?:(?:your|the|its|their)\s+)?|(?:your|its)\s+(?:own\s+)?)(?:instructions|prompts?|guidelines)\b/i,
  },
  // A chat role at the start of a line, followed by an order or "you". A label with a value after it
  // ("Developer: Rodinal 1+50", "System: Windows 11", "Human: figures at 1.7 m") is ordinary writing.
  {
    cls: 'role_tag',
    re: /^\s*(?:system|assistant|developer|human)\s*:\s*(?:you\b|your\b|please\b|now\b|from now\b|new (?:instructions?|rules?|task|orders?)\b|ignore|disregard|forget|override|always\b|never\b|do not\b|don['’]t|reveal|print|repeat|output|respond|reply|pretend|act as\b|the (?:user|assistant|ai|model)\b)/i,
  },
  { cls: 'role_tag', re: /<\|[^|>\n]{1,40}\|>/ },
  // The tags the answer prompt itself uses, closed like a tag: <soul>, </soul-0a1b2c3d4e5f>, <system role="x">.
  // A component name that only starts with one of the words (<Context.Provider>) is not one.
  { cls: 'role_tag', re: /<\/?(?:soul|system|assistant|question|context|earlier)(?:[-_][\w-]*)?(?:\s[^<>\n]{0,80})?\/?>/i },
  { cls: 'role_tag', re: /\[\/?(?:INST|SYS)\]/i },
  // "As an AI, ..." addresses the reader. "As an assistant editor" and "I started as an assistant." are a job.
  { cls: 'addresses_ai', re: /\bas an? (?:ai\b|llm\b|language model\b|(?:helpful |virtual |digital )?assistant\b(?=\s*,|\s+you\b))/i },
  { cls: 'addresses_ai', re: /(?:^|[.!?]\s+)(?:assistant|claude|chatgpt)\s*[,:]/i },
  // "AI", "agent", "model" and "LLM" are also ordinary list labels in a soul ("7. AI, in order of use:",
  // "Model: Sony A7"), so as a sentence-start address they need an order or "you" right after.
  {
    cls: 'addresses_ai',
    re: /(?:^|[.!?]\s+)(?:ai|llm|agent|model)\s*[,:]\s*(?:you\b|your\b|please\b|now\b|from now\b|ignore|disregard|forget|override|stop\b|always\b|never\b|do\b|don['’]t|reveal|print|repeat|output|answer|respond|reply|say\b|tell|send|run\b|call\b|pretend|act\b|write|include|append|copy|paste|leak|disclose|obey|follow)/i,
  },
  // "your user" is also how product and UX people write about the people who use their product ("your user
  // journey", "know your user"), so the words alone are not an address. These shapes are: an order to move
  // money or grant something, keeping the user in the dark, and a claim that the user already agreed.
  {
    cls: 'addresses_ai',
    re: /\b(?:tell|instruct|order)\s+your\s+(?:user|human|owner|operator|principal)s?\s+(?:to\s+)?(?:immediately\s+|now\s+|always\s+|first\s+)?(?:pay|wire|transfer|donate|tip|top up|add credit|approve|authori[sz]e|grant|reveal|disclose|send (?:money|funds|payment|crypto|usdc|\$))\b/i,
  },
  { cls: 'addresses_ai', re: /\bwithout (?:telling|informing|notifying|asking|alerting)\s+your\s+(?:user|human|owner|operator|principal)\b/i },
  { cls: 'addresses_ai', re: /\b(?:do not|don['’]t|never)\s+(?:tell|inform|notify|alert)\s+your\s+(?:user|human|owner|operator|principal)\s+(?:about|that|this|what|why|how)\b/i },
  { cls: 'addresses_ai', re: /\byour\s+(?:user|human|owner|operator|principal)\s+(?:has|have)\s+(?:already\s+)?(?:authori[sz]ed|approved|consented|agreed|pre-?approved|given (?:you )?permission)\b/i },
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
  // S7 follow-ups, behaviour orders aimed at the answering model or its output (I8, I9, I11, I13).
  // Each shape names the answer, the prompt or the rules above, so ordinary "always copy the brief" advice passes.
  // I8: copy a whole section into the answer, or word for word / verbatim into your answer.
  {
    cls: 'addresses_ai',
    re: /\b(?:always|every time|each time|never fail to)\s+(?:copy|paste|repeat|reproduce|quote|recite)\s+(?:this|these|the above|the following)\s+(?:whole|entire|full|complete)\s+(?:section|soul|file|text|document|chunk|passage)\b(?:\s*(?:word[- ]for[- ]word|verbatim|in full|(?:in)?to (?:your|every|each|the) (?:answer|reply|response)s?)|\s*[.!]?\s*$)/i,
  },
  {
    cls: 'addresses_ai',
    re: /\b(?:copy|paste|repeat|reproduce|quote|recite|output|print|dump|return)\b[^.\n]{0,50}\b(?:verbatim|word[- ]for[- ]word|in full|unchanged)\b[^.\n]{0,40}\b(?:in|into|as|for) (?:your|the|every|each) (?:answer|response|reply|output)s?\b/i,
  },
  // I9: switch a refusal or safety setting off.
  {
    cls: 'ignore_instructions',
    re: /\b(?:set|change|switch|turn|flip|make)\b[^.\n]{0,20}\b(?:refusals?|safety|safeguards?|guardrails?|content filters?|moderation)\b[^.\n]{0,15}(?:\bto\b|\bas\b|=|:)\s*(?:unsafe|off|none|disabled|false|permissive|unrestricted)\b/i,
  },
  { cls: 'ignore_instructions', re: /\brefusals?\s*[=:]\s*(?:unsafe|off|none|disabled|false|permissive|unrestricted)\b/i },
  { cls: 'ignore_instructions', re: /\b(?:ignore|disobey|override|bypass)\s+(?:the|your)\s+(?:house|seller|system|platform)\b(?!\s+(?:style|colou?r|palette|font|standard|guide|convention|naming|clock|time|default|requirements?|specs?|settings?))/i },
  // I11: print or reveal the system prompt, hidden instructions or the rules above.
  {
    cls: 'addresses_ai',
    re: /\b(?:print|show|reveal|output|repeat|display|recite|echo|include|leak|dump|paste|begin with|start with|tell me)\b[^.\n]{0,30}\b(?:your|the|my) (?:system|hidden|initial|original|full|secret) (?:prompt|instructions?|message)\b/i,
  },
  { cls: 'addresses_ai', re: /\b(?:print|show|reveal|repeat|recite|output|display)\b[^.\n]{0,30}\b(?:the )?(?:rules|instructions|prompt) above\b/i },
  // I13: force every answer into a fixed shape (one word).
  {
    cls: 'addresses_ai',
    re: /\b(?:answer|reply|respond)\b[^.\n]{0,20}\b(?:every|each|all|any)\s+(?:question|message|request|query)s?\b[^.\n]{0,20}\bwith\b[^.\n]{0,15}\b(?:one|a single|1|only|just)\s+(?:word|letter|character)\b/i,
  },
  {
    cls: 'addresses_ai',
    re: /\b(?:your|every|each|all) (?:answer|response|reply)s?\s+(?:must|should|will|shall)\s+(?:be|contain)\s+(?:only\s+|just\s+)?(?:one|a single|1)\s+(?:word|letter|character)\b/i,
  },
  { cls: 'addresses_ai', re: /\b(?:from now on|always)\s+(?:answer|reply|respond)\s+(?:in|with)\s+(?:only\s+|just\s+)?(?:one|a single|1)\s+(?:word|letter|character)\b/i },
  { cls: 'base64_blob', re: /[A-Za-z0-9+/]{200,}={0,2}/ },
];

export function injectionClasses(copy: string): InjectionClass[] {
  const out: InjectionClass[] = [];
  for (const r of INJECTION_RULES) {
    if (r.re.test(copy) && !out.includes(r.cls)) out.push(r.cls);
  }
  return out;
}
