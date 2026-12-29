---
name: full-send
description: Take a requested task from internal plan to merged pull request in an isolated Git worktree, including review, fixes, and a release when the project already has a release process. Use only when the user explicitly invokes full-send; never select it automatically.
disable-model-invocation: true
---

# Full Send

Carry the user's task all the way to a merged PR, and a release when one applies, without stopping for approval. The invocation authorizes the push, PR, merge, and applicable release for this task only. The user's instructions and the repository's conventions override any default here.

## Workflow

1. Read `references/delivery.md` completely before starting.
2. Do its **Other threads** check, inspect the relevant code and project instructions, and form a short internal plan: the intended outcome, approach, validation, and whether a release is likely to apply. Do not present it for approval.
3. Resolve uncertainties from the repository and sensible defaults. Ask the user only when a decision is theirs and a wrong guess would be costly or hard to undo.
4. Carry out the rest of `references/delivery.md` through its report.

## Subagents

Delegate only when the user's invocation asks for it, in words such as "use subagents", "user subagents", "w subagents", or "subagents". That grants permission, not an obligation: split the work where independent research, implementation, or a fresh review genuinely benefits, and give concurrent editors separate files or worktrees. Without it, work alone.

Keep integration, pushing, merging, and releasing in this thread, and verify delegated results before relying on them.
