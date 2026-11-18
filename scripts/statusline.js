#!/usr/bin/env node
// Status line: "<model> · <project> · ctx ▓▓▓░░░░░░░ 84k/200k 42%"
// Claude Code pipes session JSON on stdin and shows the first line we print.

'use strict';

const path = require('path');
const ctx = require('./lib/context');

const COLORS = { ok: '\x1b[32m', warn: '\x1b[33m', urge: '\x1b[31m', unknown: '\x1b[90m' };
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

function bar(pct, width = 10) {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)));
  return '▓'.repeat(filled) + '░'.repeat(width - filled);
}

function main() {
  const input = ctx.readStdinJson();
  const sessionId = input.session_id;
  const cw = input.context_window || {};

  // Prefer what Claude Code reports directly; fall back to the transcript.
  const fromTranscript = ctx.usageFromTranscript(input.transcript_path);
  const modelId = (input.model && input.model.id) || fromTranscript.model;
  const windowSize = Number(cw.context_window_size) || ctx.windowForModel(modelId);

  let tokens = ctx.sumUsage(cw.current_usage);
  let pct = Number.isFinite(cw.used_percentage) ? cw.used_percentage : null;
  if (tokens == null) tokens = fromTranscript.tokens;
  if (pct == null && tokens != null) pct = (tokens / windowSize) * 100;

  const level = ctx.levelFor(pct);
  if (sessionId) ctx.saveState(sessionId, { windowSize, tokens, pct });

  const model = (input.model && input.model.display_name) || modelId || 'Claude';
  const dir = input.workspace && input.workspace.current_dir;
  const project = dir ? path.basename(dir) : '';

  let meter;
  if (pct == null) {
    meter = `${COLORS.unknown}ctx ${fromTranscript.compacted ? 'compacted' : '—'}${RESET}`;
  } else {
    const color = COLORS[level];
    meter =
      `${color}ctx ${bar(pct)} ${ctx.formatTokens(tokens)}/${ctx.formatTokens(windowSize)} ` +
      `${Math.round(pct)}%${RESET}`;
    if (level === 'urge') meter += ` ${color}→ /compact or /handoff${RESET}`;
  }

  const parts = [model, project, meter].filter(Boolean);
  process.stdout.write(parts.join(` ${DIM}·${RESET} `) + '\n');
}

try {
  main();
} catch (err) {
  process.stdout.write(`ctx: error (${err.message})\n`);
}
