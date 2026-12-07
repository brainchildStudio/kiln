---
name: kiln-check
description: Check UI code (TSX, JSX, HTML) against the project's DESIGN.md with Kiln and fix violations. Use after writing or editing screens, components or styles, and before reporting UI work as done.
---

# Kiln check

Kiln checks code against a design style: hardcoded colors, off-scale spacing and type sizes, low contrast, and similar. The style comes from the project's `DESIGN.md`, a Kiln style code, or the default.

## When to run

- After you write or change a screen, component or page.
- Before you say UI work is finished.
- When the user asks whether code follows the design.

## How

1. Find the style source: a `DESIGN.md` at the repo root (or where the user says). If none exists, use the default style and say so.
2. Run the check. With the MCP server, call `check_code` with `code`, `lang` (`react` or `html`) and `design` (the DESIGN.md text). From a shell, run `npx -y @brainchild/kiln check <files> --design DESIGN.md --json`.
3. Read the result. Each violation has a rule, a line, a message and a `fix` value.

## Fixing

1. Try `suggest_fix` (or `kiln fix <file> --write`) first. It only applies safe replacements, such as a hardcoded color to its nearest token.
2. Re-run the check. Fix what remains by hand using each violation's `fix` text. Use tokens (`var(--...)`), not new literal values.
3. Do not suppress a rule to make the check pass. If a violation looks wrong, tell the user which rule and why.
4. Stop when no violations remain, then report the final score. If some remain on purpose, list them.

## Tokens

If you need a value that is not in the code yet, call `get_tokens` (or `kiln tokens --design DESIGN.md --format css`) and use a variable from it.
