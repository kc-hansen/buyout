# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: None — custom TypeScript web application (turn-based board game, DOM-rendered)
- **Language**: TypeScript (strict)
- **Version Control**: Git with trunk-based development
- **Build System**: Vite + npm workspaces monorepo; Vitest for tests
- **Asset Pipeline**: Static assets in `src/client/` (no engine import pipeline)

> **Project**: *Buyout!* — an original web implementation of the classic 1964
> tile-and-stock merger game genre. Rules source of truth:
> `docs/research/rules-reference.md`. The Godot/Unity/Unreal specialist agents
> do not apply; see technical-preferences.md for subsystem → agent routing.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

@docs/engine-reference/web/VERSION.md

## Technical Preferences

@.claude/docs/technical-preferences.md

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** If the project has no engine configured and no game concept,
> run `/start` to begin the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

@.claude/docs/context-management.md
