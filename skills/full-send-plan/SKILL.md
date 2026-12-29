---
name: full-send-plan
description: Plan a requested task with the user, then after their explicit go-ahead take it to a merged pull request in an isolated Git worktree, including review, fixes, and a release when the project already has a release process. Use only when the user explicitly invokes full-send-plan; never select it automatically.
disable-model-invocation: true
---

# Full Send Plan

Agree on a plan with the user, then carry it all the way to a merged PR, and a release when one applies. The user's go-ahead on the plan authorizes the push, PR, merge, and applicable release for that plan only; the invocation alone does not. The user's instructions and the repository's conventions override any default here.

## Plan

Until the user approves, stay read-only: no file edits, branches, worktrees, or commits.

1. Read `references/delivery.md` completely. Do its **Other threads** check, and research the relevant code, project instructions, and release process.
2. Present a plan sized to the task: goal and scope, approach, affected areas, validation, notable risks, and whether a release is expected and at what version.
3. With it, ask the questions whose answers would change the plan and that the repository cannot answer, each with a recommendation. Then end the turn and wait.
4. Revise with the user until they clearly tell you to proceed. Answering questions or commenting on the plan is not a go-ahead by itself; if it leaves nothing open, show what changed and ask whether to proceed.

## Deliver

After the go-ahead, carry out `references/delivery.md` through its report, treating the agreed plan as the requirements. Settle small implementation details yourself. Return to the user only when a discovery would materially change the plan's scope, behavior, or risk.

## Subagents

Delegate only when the user asks for it, in the invocation or while planning, in words such as "use subagents", "user subagents", "w subagents", or "subagents". That grants permission, not an obligation: split the work where independent research, implementation, or a fresh review genuinely benefits, and give concurrent editors separate files or worktrees. Without it, work alone. Subagents are read-only until the plan is approved.

Keep the conversation with the user, integration, pushing, merging, and releasing in this thread, and verify delegated results before relying on them.
