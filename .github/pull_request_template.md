# Pull Request

## Description
- What problem does this PR solve?
- What changes were made?

---

## Before You Start

We really appreciate every contribution! To avoid you spending time on something
that may not fit the project's direction (or that someone is already working on),
please **discuss new features and larger changes on [Discord](https://discord.gg/CswNeVg3eS) first**.
This matters even more for the engine: a rule change affects every game, saved games
and the FanCloisterZone client. Small bug fixes and typo corrections are welcome
without prior discussion.

- [ ] I discussed this change on Discord before implementation
- [ ] This is a small bug fix / typo correction that doesn't need prior discussion

---

## Checklist

### Scope
- [ ] This PR addresses **one single idea** (bug, feature, or refactor)
- [ ] No unrelated changes are included

### Commits
- [ ] Commits are logically separated
- [ ] Commit messages are clear and descriptive
- [ ] Commit history is clean (rebased/squashed if needed)

### Code Quality
- [ ] Code follows project style and conventions
- [ ] Changes are tested
- [ ] No unnecessary or leftover code

### Review Readiness
- [ ] PR is ready to merge (not a draft)
- [ ] All review comments are addressed
- [ ] Changes are applied to existing commits when appropriate

### Size & Clarity
- [ ] PR is reasonably small and easy to review
- [ ] Large changes are split into multiple PRs if needed

### Engine
- [ ] `npm test` passes
- [ ] `npm run typecheck` passes
- [ ] Golden files are regenerated (`npm run capture-golden:ts`) **only** for replays whose behaviour changed intentionally, and the PR explains why
- [ ] New or changed rules are covered by a replay (`engine-tests/**/*.jcz`) or a unit test
- [ ] Saved games / online games from the current release still load and replay

---

## Notes (optional)
- Additional context, screenshots, or details