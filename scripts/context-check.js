#!/usr/bin/env node
// UserPromptSubmit hook: when context usage crosses a threshold, inject a note so
// Claude recommends /compact or /handoff to the user. It only fires once per level
// (warn, then urge), and resets when usage drops again after a compaction.

'use strict';

const ctx = require('./lib/context');

function main() {
  const input = ctx.readStdinJson();
  const sessionId = input.session_id;
  const prompt = String(input.prompt || '').trim();

  // Don't nag while the user is already running a command (e.g. /compact, /handoff).
  if (prompt.startsWith('/')) return;

  const state = ctx.loadState(sessionId);
  const usage = ctx.usageFromTranscript(input.transcript_path);
  if (usage.tokens == null) {
    if (usage.compacted) ctx.saveState(sessionId, { notifiedLevel: 'ok' });
    return;
  }

  const windowSize = state.windowSize || ctx.windowForModel(usage.model);
  const pct = (usage.tokens / windowSize) * 100;
  const level = ctx.levelFor(pct);
  const notified = state.notifiedLevel || 'ok';

  if (ctx.LEVEL_RANK[level] <= ctx.LEVEL_RANK[notified]) {
    // Usage went down (compaction / clear): allow future notifications again.
    if (ctx.LEVEL_RANK[level] < ctx.LEVEL_RANK[notified]) {
      ctx.saveState(sessionId, { notifiedLevel: level });
    }
    return;
  }

  ctx.saveState(sessionId, { notifiedLevel: level });

  const used = `${ctx.formatTokens(usage.tokens)} of ${ctx.formatTokens(windowSize)} tokens`;
  const advice =
    level === 'urge'
      ? `This is high: quality degrades as context fills. Strongly recommend the user either ` +
        `run /handoff (writes HANDOFF.md, then start a fresh session from it) or /compact now.`
      : `Recommend the user consider /compact if they are continuing the same task, or ` +
        `/handoff (writes HANDOFF.md for a fresh session) if they are switching tasks.`;

  const message =
    `[portfolio-harness] Session context is at ~${Math.round(pct)}% (${used}). ${advice} ` +
    `Mention this in one or two sentences at the start of your reply, then continue with the ` +
    `user's request as normal.`;

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: message },
    }),
  );
}

try {
  main();
} catch {
  // Never block the user's prompt because of a harness bug.
}
