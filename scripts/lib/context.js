// Shared helpers for measuring how full a Claude Code session's context window is.
//
// Two sources of truth, in order of preference:
//   1. The JSON Claude Code passes to the status line (newer versions include
//      `context_window` with the window size and current usage).
//   2. The session transcript (JSONL): the `usage` block of the most recent
//      main-thread assistant message tells us how many tokens the last request sent.
//
// The status line caches the window size per session so the prompt hook (which
// doesn't receive it) can compute the same percentage.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

const CONFIG = {
  defaultWindow: num(process.env.CLAUDE_HARNESS_CONTEXT_WINDOW, 200_000),
  warnPct: num(process.env.CLAUDE_HARNESS_WARN_PCT, 50),
  urgePct: num(process.env.CLAUDE_HARNESS_URGE_PCT, 70),
};

const STATE_DIR = path.join(os.homedir(), '.claude', 'harness-state');

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

// Read only the tail of the transcript; the latest usage is always near the end.
function readTail(file, maxBytes = 2 * 1024 * 1024) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const start = Math.max(0, size - maxBytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const text = buf.toString('utf8');
    // Drop a possibly partial first line when we didn't start at byte 0.
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text;
  } finally {
    fs.closeSync(fd);
  }
}

function sumUsage(u) {
  if (!u || typeof u !== 'object') return null;
  const total =
    (u.input_tokens || 0) +
    (u.cache_creation_input_tokens || 0) +
    (u.cache_read_input_tokens || 0) +
    (u.output_tokens || 0);
  return total > 0 ? total : null;
}

// Returns { tokens, model, compacted } from the transcript, or nulls if unknown.
function usageFromTranscript(transcriptPath) {
  const empty = { tokens: null, model: null, compacted: false };
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return empty;

  const lines = readTail(transcriptPath).split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (!line) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    // A compaction after the last response means the old usage numbers are stale.
    if (entry.type === 'system' && entry.subtype === 'compact_boundary') {
      return { ...empty, compacted: true };
    }
    if (entry.type !== 'assistant' || entry.isSidechain) continue;
    const tokens = sumUsage(entry.message && entry.message.usage);
    if (tokens) return { tokens, model: entry.message.model || null, compacted: false };
  }
  return empty;
}

function windowForModel(model) {
  if (model && /\[1m\]|-1m\b/i.test(model)) return 1_000_000;
  return CONFIG.defaultWindow;
}

function levelFor(pct) {
  if (pct == null) return 'unknown';
  if (pct >= CONFIG.urgePct) return 'urge';
  if (pct >= CONFIG.warnPct) return 'warn';
  return 'ok';
}

const LEVEL_RANK = { unknown: 0, ok: 0, warn: 1, urge: 2 };

function statePath(sessionId) {
  const safe = String(sessionId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(STATE_DIR, `${safe}.json`);
}

function loadState(sessionId) {
  try {
    return JSON.parse(fs.readFileSync(statePath(sessionId), 'utf8'));
  } catch {
    return {};
  }
}

function saveState(sessionId, patch) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const next = { ...loadState(sessionId), ...patch, updatedAt: new Date().toISOString() };
    fs.writeFileSync(statePath(sessionId), JSON.stringify(next, null, 2));
  } catch {
    // State is a nice-to-have; never fail the session over it.
  }
}

function formatTokens(n) {
  if (n == null) return '?';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
}

module.exports = {
  CONFIG,
  LEVEL_RANK,
  readStdinJson,
  sumUsage,
  usageFromTranscript,
  windowForModel,
  levelFor,
  loadState,
  saveState,
  formatTokens,
};
