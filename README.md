# portfolio-harness

A personal [Claude Code](https://claude.com/claude-code) plugin that I use across all my portfolio projects. It grows one problem at a time: each feature exists because I hit a real problem while working, and the [problem log](#problem-log) below records why.

## Features

### Context meter (status line)

Shows how full the session's context window is, colored by threshold:

```
Opus 5.5 · postgres-kafka-cdc · ctx ▓▓▓▓▓▓▓▓░░ 150k/200k 75% → /compact or /handoff
```

It uses the context-window data Claude Code passes to the status line when available. Otherwise it reads the session transcript and sums the `usage` of the latest main-thread response (input + cache read + cache creation + output tokens).

### Compaction / handoff nudge (`UserPromptSubmit` hook)

When usage crosses a threshold, the hook injects a short note so Claude recommends `/compact` or `/handoff` at the start of its reply. It fires **once per level** (warn, then urge), so it doesn't nag, and it resets after a compaction brings usage back down. It stays quiet when the prompt is itself a slash command.

### `/handoff` skill

Writes (or updates) `HANDOFF.md` at the root of the current working tree: goal, current state, decisions, open problems, key files, and next steps, so a fresh session can continue without the old conversation.

- **Parallel sessions:** run each in its own [git worktree](https://git-scm.com/docs/git-worktree). Each worktree's top level is its own directory, so each gets its own handoff, stamped with its branch and path. Two sessions in the *same* worktree would still share one file; the design assumes one session per worktree.
- **Never committed:** before writing, the skill checks `git check-ignore HANDOFF.md`. If the file isn't ignored, it adds it to the repo's local exclude file (`git rev-parse --git-path info/exclude`). That file is never committed and is shared by all worktrees, so the project's `.gitignore` stays untouched. In a worktree, `.git` is a file rather than a directory, which is why the path comes from git instead of being hard-coded.
- **Clean-up:** `git worktree remove <path>` deletes the handoff with the worktree. An ignored `HANDOFF.md` doesn't block the removal (checked with git 2.47.0).

## Why these thresholds

Model quality degrades as the context window fills, well before it's full. The defaults (warn at 50%, urge at 70%) leave room to compact or hand off deliberately instead of relying on auto-compaction.

| Situation | Recommendation |
|---|---|
| Same task, earlier details don't matter much | `/compact` (fast, but the summary loses detail) |
| Switching tasks, or past ~70% | `/handoff`, then a fresh session (you choose what carries over) |

## Install

```sh
claude plugin marketplace add /path/to/portfolio-harness
claude plugin install portfolio-harness@portfolio-harness-local --scope user
```

Plugins can't set the status line, so add this to `~/.claude/settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "node \"/path/to/portfolio-harness/scripts/statusline.js\"",
  "padding": 0
}
```

Requires Node.js 18+. No dependencies.

## Configuration

Set these environment variables (for example in the `env` block of `settings.json`):

| Variable | Default | Meaning |
|---|---|---|
| `CLAUDE_HARNESS_WARN_PCT` | `50` | First nudge |
| `CLAUDE_HARNESS_URGE_PCT` | `70` | Strong nudge; status line turns red |
| `CLAUDE_HARNESS_CONTEXT_WINDOW` | `200000` | Fallback window size when Claude Code doesn't report it |

## Layout

```
.claude-plugin/   plugin + local marketplace manifests
hooks/hooks.json  registers the UserPromptSubmit hook
scripts/          statusline.js, context-check.js, lib/context.js
skills/handoff/   the /handoff skill
```

Per-session state (window size, last nudge level) lives in `~/.claude/harness-state/`.

## Problem log

| Date | Problem | Fix |
|---|---|---|
| 2026-11-17 | No visibility into how full the context was; sessions degraded before I noticed | Context meter + threshold nudge + `/handoff` |
| 2026-11-29 | A single `HANDOFF.md` at the repo root meant parallel sessions overwrote each other's handoff, and the file could be committed to a public repo | One handoff per git worktree; the skill adds it to the local `info/exclude` |
