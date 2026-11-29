# DESIGN.md

## Visual Theme

Light product UI on a near-white canvas. Restrained color strategy: neutrals dominate; vivid cobalt carries primary actions and active navigation; semantic greens, ambers, reds, and sky blues appear only on badges and alerts.

## Color

| Token | Role | Light (OKLCH) |
|---|---|---|
| background / card | Canvas and surfaces | ~0.995–0.99 L, chroma ≤0.01, hue 255 |
| foreground | Body text | ~0.22 L |
| muted | Sidebar / secondary panels | ~0.96 L |
| primary | Buttons, active nav, links, focus | ~0.55 L, chroma ~0.2, hue 255 (cobalt) |
| primary-foreground | Text on primary | near-white |
| destructive | Errors / cancel | ~0.55 L, chroma ~0.22, hue 25 |
| success / warning / info | Status badges & alerts only | punchy tints on white |

No decorative page gradients. No teal primary. Do not tint metric cards with primary washes.

## Typography

Geist Sans for UI; Geist Mono for dense data when needed. Fixed rem scale, moderate hierarchy (~1.125–1.2).

## Layout

Ops shell: sticky sidebar + main. Max content width ~1400px. Dense tables over card grids. Cards only when grouping a discrete interactive block.

## Components

- Buttons: solid primary for the main action; outline/ghost elsewhere.
- Badges: semantic variants for booking/message/integration status.
- Shell: flat `bg-background`; sidebar solid muted surface (no blur glass).
- Focus rings use primary/ring tokens.
