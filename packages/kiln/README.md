# @brainchildstudio/kiln

Check UI code against your `DESIGN.md`. A CLI and a local MCP server.

AI tools build screens fast, and the screens drift from the design: a hardcoded `#999`, a 13px label, a 5px gap. Kiln reads your style (a `DESIGN.md` with Stitch-style YAML front matter, or a Kiln style code), checks `.tsx`, `.jsx` and `.html` files against it, and tells you what is off, where, and what to use instead. Everything runs on your machine. No sign-in, no network.

> Status: not published yet. The package name is a placeholder, and the npm package, MCP Registry entry, Claude Code marketplace and GitHub Action are all in preparation. Build it from this repo to try it.

## Build from this repo

```bash
pnpm install
pnpm pkg:install   # installs packages/kiln dependencies
pnpm pkg:build     # writes packages/kiln/dist
node packages/kiln/dist/cli.js --help
```

## CLI

```bash
kiln check <files...> [--design DESIGN.md | --style kiln1....] [--json]
kiln fix <file> [--design ... | --style ...] [--write]
kiln tokens [--design ... | --style ...] [--format css|json|md]
kiln mcp
```

Messages and fixes are in English by default. Add `--lang ko` for the original Korean (the MCP tool `check_code` takes `outLang: "ko"`).

- `check` prints each issue (rule, line, message, the value to use) and a score per file. Exit code 1 when anything is found, so it works in CI.
- `fix` applies only safe automatic fixes (for example a hardcoded color to its nearest token). Without `--write` it prints the fixed code.
- `tokens` exports the style as CSS variables, JSON, or a `DESIGN.md`.
- Style source: `--design` (a `DESIGN.md`), or `--style` (a Kiln style code), or neither for the default style.

Example:

```
$ kiln check src/Transfer.tsx --design DESIGN.md
Style: design (read from DESIGN.md: hue, radius, scale, unit)

src/Transfer.tsx  score 0  28 errors, 14 warnings
  6:32  error  color/token-only  ...
        fix: var(--surface-sunken) ...  [auto]
  ...

1 file, 42 issues (28 errors)
```

Rule messages are currently written in Korean; the rule ids, line numbers and token names are language neutral.

## MCP server

Local, over stdio. Tools:

| Tool | Does |
|---|---|
| `check_code` | `code`, `lang` (`react` or `html`), optional `design` or `style`. Returns issues and a 0-100 score. |
| `suggest_fix` | Same input. Returns the code with safe fixes applied, and how many issues remain. |
| `get_tokens` | Returns the style's tokens as `css`, `json` or `md` (DESIGN.md). |

### Claude Code

```bash
claude mcp add --transport stdio kiln -- npx -y @brainchildstudio/kiln@0.1.0 mcp
```

To share it with a project, put it in `.mcp.json`:

```json
{ "mcpServers": { "kiln": { "command": "npx", "args": ["-y", "@brainchildstudio/kiln@0.1.0", "mcp"] } } }
```

### Cursor

`.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{ "mcpServers": { "kiln": { "command": "npx", "args": ["-y", "@brainchildstudio/kiln@0.1.0", "mcp"] } } }
```

Then ask your agent to check the screen against `DESIGN.md` after it writes code.

## Claude Code plugin (in preparation)

`plugin/` bundles the MCP server and a `kiln-check` skill that tells the agent when to check and how to fix. The marketplace file is `.claude-plugin/marketplace.json` at the repo root. It is a draft; do not rely on it until the package is published.

## GitHub Action (in preparation)

`action/action.yml` is a composite action draft. It runs the CLI on the files you list, writes a Markdown report to the job summary, and can post it as a PR comment.

```yaml
- uses: actions/checkout@v4
- uses: OWNER/kiln/packages/kiln/action@main   # placeholder
  with:
    files: 'src/**/*.tsx'
    design: DESIGN.md
    comment: 'true'
```

## Files

- `src/core.ts` turns a style source into a lint config and runs check, fix and export. It reuses the app's modules in `../../src`.
- `src/cli.ts`, `src/mcp.ts` the two entry points.
- `server.json` MCP Registry draft.
- `test/` runs the built CLI and the MCP server for real.

## License

MIT
