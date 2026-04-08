# Voice Orb Widgets

A Storybook component library of **Voice Orb variants** for AI voice agents — tap-to-talk widgets built in Vue 3. Each variant shares the same interaction model and purple design language, but uses a different animation source (Lottie, CSS, WebGL, etc.).

## Quick start

```bash
npm install
npm run storybook
```

Opens at **http://localhost:6006** (or 6007 if 6006 is taken).

## Variants

| Variant | File | Animation |
|---|---|---|
| `VoiceOrbLottie` | `src/components/VoiceOrbLottie.vue` | Lottie (purple circle) |

## States

Every variant implements the same 6 states via the `state` prop:

`idle` → `connecting` → `listening` → `speaking` → `processing` → `success`

## Tech stack

- Vue 3 + TypeScript + Vite
- Storybook 10 (`@storybook/vue3-vite`)
- lottie-web

## Project context

See **[PROJECT.md](./PROJECT.md)** for full documentation — design goals, state machine, props API, animation timing constants, color system, and instructions for adding new Lottie variants.
