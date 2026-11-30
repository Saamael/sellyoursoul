// The figures behind `check_setup`, copied from Kotsu Lab's Paper #1, Draft 3 (2026-11-26):
// "Size Instructions, Setup Overhead, and the Brevity–Quality Tradeoff in Coding Agents".
// research-desk-review/reports/2026-11-22-agent-setup/paper-draft-v3.md, revised after an independent audit
// (INDEPENDENT-AUDIT.txt, 2026-11-26). Draft 2's headline figures that the audit corrected are not used here:
// "1,196 sessions" is 1,197 stored and 1,194 scored, and "no loss" for the slimmed setup is a small difference
// whose range crosses zero.
//
// Every figure keeps its range and the bed it was measured on. Change one only together with the paper.

export interface Evidence {
  /** What was measured, in one sentence. */
  claim: string;
  /** The numbers, with their 95% ranges where the paper gives one. */
  figures: string;
  /** Where: the test bed and its size. */
  bed: string;
  /** Section of the paper. */
  ref: string;
}

export const PAPER = {
  title: "Size Instructions, Setup Overhead, and the Brevity–Quality Tradeoff in Coding Agents",
  author: "Kotsu Lab",
  version: "Draft 3",
  date: "2026-11-26",
  status: "Not published or peer reviewed. Revised after an independent audit.",
  sessions: "1,197 stored agent sessions (1,194 scored) on Claude Code with Claude Opus 5.5, plus 72 cross-family runs and 55 external Python cells",
  scope:
    "Best of the setups tested, on short single-task headless command-line sessions where no tool server was needed, mostly on Claude Opus 5.5. " +
    "Claude Desktop, tool-heavy work and long multi-change maintenance were not measured."
} as const;

/** The size rule exactly as tested: the first sentence alone, and the two-sentence block. */
export const SIZE_SENTENCE = "Write the shortest correct solution; every line you add must be needed by the task.";
export const GUARD_SENTENCE = "Keep what the task text asks for (entry points, input checks, tests), even when no checker tests it.";
export const SIZE_BLOCK = `${SIZE_SENTENCE} ${GUARD_SENTENCE}`;

export const EVIDENCE = {
  sizeBlockExternal: {
    claim: "The two-sentence block cut Claude's patches on real open-source bug fixes and features, and kept every test suite passing.",
    figures: "-47.3% changed lines (range -61.7% to -27.5%), smaller on 8 of 8 tasks, 8 of 8 suites passing against 8 of 8 bare.",
    bed: "8 maintainer commits in sqlparse and click (EXT-PY), Claude Opus 5.5 at effort medium.",
    ref: "Draft 3, summary item 1 and section 2.1"
  },
  sizeBlockOnFullSetup: {
    claim: "Added to a full personal setup, the block cut the source diff and the cost with no asked item missed.",
    figures: "Diff -21.8% (range -36.9% to -3.2%; -11.5% if 4 unreadable diffs are kept), list cost -14.9% (range -23.4% to -5.5%), 0 of 22 runs missed an asked item in either arm.",
    bed: "11 tasks replayed from one TypeScript web app (T5b), effort xhigh.",
    ref: "Draft 3, summary item 1"
  },
  sizeBlockHarderTasks: {
    claim: "On harder two-app tasks the block still cut the diff; asked work was a little lower, with a range that crosses zero.",
    figures: "Diff -21.8% (range -36.5% to -3.6%); asked work -2.71 points (range -7.35 to +1.92) by the Claude judge, -4.08 (range -9.19 to +1.03) by the Codex judge.",
    bed: "10 tasks from two apps (T6).",
    ref: "Draft 3, summary item 1 and section 4.2"
  },
  oneSentenceOnly: {
    claim: "The first sentence alone cut more, and once cut code a task needed; the guard sentence put it back.",
    figures: "One sentence -58.8% changed lines (range -71.3% to -40.9%), 7 of 8 suites passing; the block +27.9% lines over one sentence (range +6.2% to +54.1%) and 8 of 8 passing.",
    bed: "EXT-PY, 8 tasks, Claude Opus 5.5 at effort medium.",
    ref: "Draft 3, section 2.1 and 3.2"
  },
  measuredWording: {
    claim: "Saying the code's size is measured did not reliably beat the direct sentence, and made code harder to read.",
    figures: "-1.5% tokens against the direct sentence (range -4.2% to +0.8%) on 24 problems; readability -1.44 on Claude's code and -1.00 on Codex's code (1 to 5 scale, against bare, judged by the other family); +25.1 points more one-letter names.",
    bed: "CS50 course problems (P2, CS50-2F), two model families.",
    ref: "Draft 3, section 3.1 and summary item 2"
  },
  effortHigh: {
    claim: "Effort high in place of xhigh, the only change, cut cost on every task.",
    figures: "List cost -38.0% (range -43.0% to -32.5%), cheaper on 10 of 10 tasks; asked work -1.04 points (Claude judge) and -2.42 (Codex judge).",
    bed: "10 tasks from two apps, in one batch (T6b), full setup.",
    ref: "Draft 3, section 4.3"
  },
  effortXhighBare: {
    claim: "On a bare agent, xhigh cost almost three times medium and passed no more tests.",
    figures: "+190.9% cost against medium (range +83.1% to +362.0%) on 7 completed runs, 1 run timed out at 720 s; medium passed 8 of 8.",
    bed: "EXT-PY, 8 tasks, bare Claude Opus 5.5.",
    ref: "Draft 3, section 4.3"
  },
  slimSetup: {
    claim: "Dropping unused tool servers, skills and plugins and lowering effort to high cut cost by more than half.",
    figures: "List cost -57.5% (range -62.3% to -52.1%), cheaper on 10 of 10 tasks, wall time -47.8%; asked work -1.55 points (range -3.89 to +0.80, Claude judge) and -2.08 (range -5.30 to +1.14, Codex judge), lower on 2 tasks and tied on 8.",
    bed: "10 tasks from two apps (T6), tasks that needed no tool server.",
    ref: "Draft 3, summary item 3 and section 4.3"
  },
  fullSetupCost: {
    claim: "A full personal setup cost several times a bare session and did not raise asked work.",
    figures: "4.4 times bare on one bed (T5b, +339.8%) and 2.4 times on another (T6, +141.4%), with no gain in asked items.",
    bed: "T5b (11 tasks) and T6 (10 tasks), headless Claude Code.",
    ref: "Draft 3, summary item 3"
  },
  longRuleFile: {
    claim: "A long repository rule file alone raised cost.",
    figures: "One app's 698-line AGENTS.md added to a bare session: +71% cost (range +33% to +119%), one run per task. Diff size and asked work were not reported for this arm.",
    bed: "T5b, 11 tasks.",
    ref: "Draft 3, section 4.3"
  }
} satisfies Record<string, Evidence>;
