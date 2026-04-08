# Voice Orb Widgets

## What this project is

A Storybook component library of **Voice Orb variants** — tap-to-talk UI widgets for AI voice agents (receptionists, assistants, demo agents). Each variant is a self-contained Vue 3 component that shares the same interaction model, state machine, and purple design language, but uses a different animation approach (Lottie, CSS, WebGL, etc.).

The first variant built here uses a **Lottie animation** as the orb visual. Future variants will each receive their own Lottie file (or other animation source) and be built to the same quality bar.

---

## The quality bar: the original WebGL VoiceOrb

The reference component lives at:
**https://ai-components-sb.web.app/?path=/docs/prompt-builder-components-voice-orb-voiceorb--docs**

That component is the standard every variant must match or beat. It is built with a custom WebGL sphere renderer (no Three.js — raw WebGL + GLSL shaders) and is considered production-quality, world-class motion design. Key things that make it excellent:

- **Every state has a distinct, unmistakable visual personality** — not just a color swap. The sphere morphs differently per state: idle breathes slowly, connecting spins fast, listening has radial ripples, speaking has vertical waveform distortion on the surface.
- **Everything interpolates smoothly** — no hard cuts. State transitions lerp all shader uniforms at ~4× speed per frame, so changes feel organic.
- **Layered animation** — the WebGL sphere, the CSS rings, the listen pulses, the speaking bars, and the hint text all animate independently but feel coordinated.
- **Mouse interaction** — hovering the orb pushes the WebGL dots outward near the cursor in real time.
- **The hint text animates word-by-word** — each word fades + slides in with a 60ms stagger.
- **The "Try Me" badge disappears after first interaction** — permanently.
- **Post-call message** — when state goes from speaking → idle, it shows "Thanks for calling {name}" for 4 seconds.

---

## State machine (shared across all variants)

All variants implement the same 6 states driven by the `state` prop:

| State | CSS class | Personality |
|---|---|---|
| `idle` | `is-idle` | Calm, slow, waiting. Hint cycles "Tap to speak" ↔ "Hi from {name}" every 7s. |
| `connecting` | `is-connecting` | Fast, energetic — establishing connection. |
| `listening` | `is-listening` | Alert, reactive — mic is open, waiting for user voice. Pulse rings animate outward. |
| `speaking` | `is-speaking` | Active, expressive — AI is talking. Speaking bars animate. |
| `processing` | `is-connecting` | Thinking/loading. Shares CSS class with connecting but different hint. |
| `success` | `is-success` | Calm resolution. Checkmark appears. Orb settles and brightens. |

`connecting` and `processing` share the same CSS class (`is-connecting`) intentionally.

---

## Component props (same for every variant)

| Prop | Type | Default | Description |
|---|---|---|---|
| `state` | `'idle' \| 'connecting' \| 'listening' \| 'speaking' \| 'processing' \| 'success'` | `'idle'` | Drives everything |
| `businessName` | `string` | `''` | Shown in badge and hint text |
| `agentName` | `string` | `''` | Alternative to businessName |
| `tryMeBadge` | `boolean \| string` | `true` | Star badge: `true` = default label, `string` = custom, `false` = hide |
| `statusPill` | `'always' \| 'idle-only' \| 'hidden'` | `'always'` | Controls hint text visibility |
| `showCenterIcon` | `boolean` | `true` | Mic icon (idle) / waveform icon (active states) in center |
| `showAgentName` | `boolean` | `true` | Include name in badge and hints |

**Event:** `@interaction` — fired when user clicks/taps the orb.

---

## UI layers (same HTML structure for every variant)

Every variant renders this layer stack in order:

```
div.voice-orb-[variant]  ← root, gets is-{state} class
├── div.try-me-badge      ← star + text, only shown idle + pre-interaction
├── div.orb-shadow        ← radial shadow below
├── span.orb-ring × 3    ← animated rings, staggered 0s / 0.6s / 1.2s
├── div.orb-glow          ← inner radial glow
├── [animation element]  ← Lottie div / WebGL canvas / CSS element — DIFFERS per variant
├── div.orb-overlay
│   ├── div.orb-listen-pulses  ← 4 rings, staggered 0s/0.5s/1.0s/1.5s (listening only)
│   ├── div.orb-bars           ← 9 bars forming a symmetric arc (speaking only)
│   │   heights: 14→24→36→44→52→44→36→24→14px
│   └── div.orb-success-icon   ← SVG checkmark (success only)
├── div.orb-hover-zone    ← hover detection, reveals End Call affordance
├── div.orb-icon          ← mic SVG (idle) / waveform SVG (active)
└── p.orb-hint-inner      ← status pill, words animate in one-by-one (60ms stagger)
```

---

## Animation timing rules

These must be consistent across all variants:

- **Hint visible:** fade in after **4 seconds** from mount
- **Idle hint cycle:** every **7 seconds**
- **Post-call message duration:** **4 seconds**
- **Orb rings:** `animationDelay` 0s / 0.6s / 1.2s
- **Listen pulse rings:** `animationDelay` 0s / 0.5s / 1.0s / 1.5s
- **Speaking bars:** 9 bars with `--bar-max` heights 14→52→14px (symmetric), durations 0.65–0.85s, delays 0–0.18s
- **Hint word stagger:** `--word-delay: ${index * 0.06}s`
- **State transitions:** should be smooth / cross-faded, never hard cuts

---

## Color system (purple theme)

All variants stay within this purple/violet palette. These are the reference RGB values from the original WebGL component (0–1 range):

```
300: rgb(189, 180, 254)  →  #bdb4fe  — lightest lavender
400: rgb(155, 138, 251)  →  #9b8afb  — soft purple
500: rgb(122,  90, 248)  →  #7a5af8  — primary purple
600: rgb(105,  56, 239)  →  #6938ef  — deep purple
700: rgb( 89,  37, 220)  →  #5925dc  — darkest vivid purple
```

Use these for: glow colors, ring borders, hint text, bar fills, overlay tints.  
Background context is always **dark** (`#0d0a1a` or similar near-black deep purple).

For Lottie variants, use **CSS `filter`** (brightness + saturate + hue-rotate) to differentiate state personalities while staying in the purple family. The animation's own colors should already be in this purple range — if they aren't, use `hue-rotate` to pull them there.

---

## Per-state visual personality targets

When building or iterating a variant, each state should feel like this:

### idle
- Calm, dim, barely moving
- Slow breathing / pulse (~0.5× speed for Lottie)
- No overlay elements active
- Soft glow
- "Tap to speak" hint

### connecting
- High energy, spinning / swirling fast (2.5× speed)
- Brighter, more saturated
- Rings animate faster
- Mic icon switches to waveform

### listening
- Alert and open, slightly slower
- Pulse rings radiate outward from the orb
- Slight blue-shift (hue-rotate toward cool)
- Waveform icon

### speaking
- Most expressive state
- Fast, energetic playback
- Speaking bars animate above/over the orb
- Slightly warm hue-rotate
- Darker purple dot/body color to feel "full"

### processing
- Fast spinning (fastest state, 3× speed)
- Connecting CSS class but different hint text ("Processing…")
- Suggests computation

### success
- Slowest, most serene (0.3× speed)
- Strongest glow
- Clean — no distortion
- Checkmark SVG appears
- Orb settles and fades toward lighter lavender
- After success, auto-return to idle in the Interactive story

---

## Storybook stories (required for every variant)

Every variant must ship with these stories:

| Story export name | Description |
|---|---|
| `Idle` | Isolated idle state |
| `Connecting` | Isolated connecting state |
| `Listening` | Isolated listening state |
| `Speaking` | Isolated speaking state |
| `Processing` | Isolated processing state |
| `Success` | Isolated success state |
| `AllStates` | Side-by-side grid of all 6 states on dark background |
| `Interactive` | Click-to-advance through full state flow; auto-advances non-terminal states after 2.5s; success auto-returns to idle after 3s |
| `DefaultNoName` | Idle with no businessName |

The `Interactive` story is the most important — it's how the owner demos and validates the component feels right end-to-end.

---

## For Lottie-based variants

When a new Lottie file is provided:

1. Place the extracted animation JSON at `src/assets/{variant-name}.json`
2. Create the component at `src/components/{VariantName}.vue`
3. Create stories at `stories/{VariantName}.stories.ts`
4. Control animation per state using:
   - **`anim.setSpeed(n)`** — the primary tool for state personality
   - **CSS `filter`** on the Lottie container — brightness / saturate / hue-rotate
   - **`anim.setLoop(false)` + `goToAndStop`** — for success (plays once, holds last frame)
5. The animation element should fill the 200×200px orb stage, clipped to a circle
6. Overlay layers (rings, pulses, bars, icons) are pure CSS/Vue — same every time

Speed targets per state (starting point — tune by eye):
```
idle:       0.5
connecting: 2.5
listening:  0.8
speaking:   1.8
processing: 3.0
success:    0.3
```

---

## Tech stack

- **Vue 3** with Composition API + `<script setup>` + TypeScript
- **Vite** as build tool
- **Storybook 10** (`@storybook/vue3-vite`)
- **lottie-web** for Lottie animation playback
- **No CSS frameworks** — all styling is scoped component CSS
- Node: via npm

### Dev

```bash
npm run storybook        # start dev server (default port 6006/6007)
npm run build-storybook  # static build
```

---

## File structure

```
Voice Orb Widgets/
├── src/
│   ├── assets/
│   │   └── voice-orb.json          ← Lottie animation JSON (extracted from .lottie)
│   └── components/
│       └── VoiceOrbLottie.vue      ← first Lottie variant
├── stories/
│   └── VoiceOrbLottie.stories.ts   ← Storybook stories for first variant
├── .storybook/
│   ├── main.ts
│   └── preview.ts                  ← dark background default
├── vite.config.ts
├── tsconfig.json
└── package.json
```

Each new variant adds:
- `src/assets/{name}.json`
- `src/components/{Name}.vue`
- `stories/{Name}.stories.ts`

---

## What "world class" means for this project

The owner's bar is high. Look at the original WebGL orb — it is polished, purposeful, and feels alive. Every variant should feel that way. Specifically:

- **Nothing should look like it was bolted on.** The overlay elements (rings, pulses, bars) must feel native to the animation, not floating on top of a video.
- **State transitions must be smooth.** No flicker, no hard cuts, no layout shift.
- **The idle state must be enticing.** It's the first thing a user sees. It should make them want to tap.
- **The speaking state must feel expressive.** This is when the AI is "alive" — it should look it.
- **The success state must feel resolved.** Clean, calm, satisfying.
- **Details matter:** the word-by-word hint animation, the badge fade, the post-call message — these are the things that separate good from great.
