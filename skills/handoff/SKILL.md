---
name: handoff
description: Write a HANDOFF.md so a fresh Claude session can continue this work without the current conversation. Use when the user runs /handoff, or asks to hand off, start fresh, or continue in a new session.
argument-hint: "[optional focus for the next session]"
---

Write a handoff document that lets a fresh Claude session pick up this work with no access to the current conversation. The reader is a capable engineer who knows nothing about what happened here.

## Where to write it

- Default: `HANDOFF.md` at the root of the current working tree (`git rev-parse --show-toplevel`; outside git, the working directory). In a git worktree this is the worktree's own directory, so each worktree, and the session working in it, gets its own handoff. The design assumes one session per worktree.
- If `HANDOFF.md` already exists, read it first. Update it in place so it reflects the current state; don't just append a new copy.
- If the user passed arguments ($ARGUMENTS), treat them as the focus for the next session and put that first in "Next steps".

## Keep it out of commits

The handoff holds personal working notes and must never be committed. Before writing it, inside a git repo:

1. Run `git check-ignore -q HANDOFF.md`. Exit code 0 means it's already ignored; you're done.
2. Otherwise, append `/HANDOFF.md` to the repo's local exclude file. Get its path with `git rev-parse --git-path info/exclude`; don't hard-code `.git/info/exclude`, because in a worktree `.git` is a file, not a directory. This file is never committed, and one entry covers every worktree of the repo. Don't edit the project's `.gitignore`.
3. Run the check again to confirm, and tell the user you added the entry.

## What to include

Use these sections, in this order. Skip a section only if it truly has nothing in it.

1. **Paste-in line and location**: first line under the title: "Read this whole document before doing anything else." Then, in a git repo, one line with the branch (`git branch --show-current`) and the working-tree path, so the next session can confirm it opened the right handoff.
2. **Who I am and how I want to work**: the user's background and working preferences as they've come up in this session or in memory (for example: teach as we go, small steps, ask before adding dependencies). Keep it short.
3. **Goal**: what we're building and why, plus the success criteria.
4. **Current state**: what works now and what's verified (and how it was verified). Separate what's actually done from what's only planned.
5. **Decisions made**: each decision with a one-line reason, including options we rejected, so the next session doesn't revisit them.
6. **Open problems and gotchas**: bugs, failing tests, environment quirks (OS, shell, versions), things that went wrong and how they were fixed.
7. **Key files**: paths with one line each on what they hold.
8. **Next steps**: a numbered, concrete list. The first item should be doable right away.

## Rules

- Be specific: exact commands, file paths, versions, error messages. Avoid vague summaries.
- Only include what's true. If something wasn't verified, say so.
- Don't paste large code blocks; point to the files instead.
- Keep it as short as it can be while still being complete. Aim for something one person could read in five minutes.

When you're done, tell the user the file path and suggest they start a fresh session (`/clear`, or a new terminal opened in that same working-tree directory) with: "Read HANDOFF.md and continue." If this is a worktree, remind them that `git worktree remove <path>` deletes the handoff along with the worktree once the feature is merged.
