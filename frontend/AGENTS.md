# AGENTS.md

Project-specific guidance for AI coding agents.

## UI stack

InnSync uses **Next.js App Router + Tailwind CSS v4 + shadcn/ui**.

- Import primitives from `@/components/ui/*`
- Use `cn()` from `@/lib/utils` for class merging
- Theme tokens live in `app/globals.css` (`--background`, `--primary`, etc.)
- Toasts use `toast` from `@/components/ui/sonner`
- Do **not** import `@astryxdesign/*` or revive kiln/Astryx themes

## Layout conventions

- Ops chrome: `components/shell/ops-shell.tsx`
- Prefer Tailwind utilities for spacing/layout
- Use Card only when grouping interactive or discrete content blocks
- Prefer Table for dense tabular data
