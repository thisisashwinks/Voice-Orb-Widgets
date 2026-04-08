<template>
  <div
    :class="['voice-orb-lottie', `is-${computedClass}`, { 'voice-orb-lottie--hide-active-hint': statusPill === 'idle-only' }]"
    @keydown.enter="handleInteraction"
    @keydown.space.prevent="handleInteraction"
    :aria-label="`Voice AI – ${stateLabel}`"
  >
    <!-- Orb stage: click target -->
    <div
      class="orb-stage"
      role="button"
      tabindex="0"
      @click="handleInteraction"
      @mousemove="onMouseMove"
      @mouseleave="onMouseLeave"
    >
      <!-- Try Me badge (idle only, before first interaction) -->
      <div v-if="tryMeBadge !== false" :class="['try-me-badge', { 'is-hidden': computedClass !== 'idle' || hasInteracted }]">
        <svg class="try-me-icon" width="12" height="12" viewBox="0 0 24 24" fill="none">
          <path d="M12 2l2.09 6.26L20.18 9l-5.09 3.74L16.18 19 12 15.27 7.82 19l1.09-6.26L3.82 9l6.09-.74L12 2z" fill="currentColor" />
        </svg>
        <span class="try-me-text">{{ badgeLabel }}</span>
      </div>

      <!-- Shadow -->
      <div class="orb-shadow" />

      <!-- Rings (3 staggered) -->
      <span v-for="i in 3" :key="`ring-${i}`" class="orb-ring" :style="{ animationDelay: `${(i - 1) * 0.6}s` }" />

      <!-- Glow -->
      <div class="orb-glow" />

      <!-- Lottie container -->
      <div ref="lottieContainer" class="orb-lottie" />

      <!-- Overlay: listen pulses, speaking bars, success icon -->
      <div class="orb-overlay">
        <div class="orb-listen-pulses">
          <span v-for="i in 4" :key="`pulse-${i}`" class="orb-listen-ring" :style="{ animationDelay: `${(i - 1) * 0.5}s` }" />
        </div>
        <div class="orb-bars">
          <span
            v-for="(bar, idx) in BARS"
            :key="`bar-${idx}`"
            class="orb-bar"
            :style="{ '--bar-max': bar.max, '--bar-dur': bar.dur, animationDelay: bar.delay }"
          />
        </div>
        <div class="orb-success-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none">
            <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
      </div>

      <!-- Hover zone (end call detection) -->
      <div
        class="orb-hover-zone"
        @mouseenter="isHovered = true"
        @focusin="isHovered = true"
        @mouseleave="isHovered = false"
        @focusout="isHovered = false"
      />

      <!-- Center icon: mic (idle) / waveform (active) -->
      <div v-if="showCenterIcon" class="orb-icon">
        <svg class="orb-icon__mic" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M12 19v3m-4 0h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <svg class="orb-icon__wave" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <path d="M12 6v12M8 9v6M16 9v6M4 11v2M20 11v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>
    </div>

    <!-- Status pill / hint text -->
    <p
      v-if="statusPill !== 'hidden'"
      :class="['orb-hint-inner', `hint--${computedClass}`, { 'hint-visible': hintVisible, 'orb-hint-postcall': !!postCallMsg }]"
    >
      <template v-if="postCallMsg">
        <span class="hint-line hint-line-1">{{ postCallThankYou }}</span>
        <span v-if="postCallName" class="hint-line hint-line-2">{{ postCallName }}</span>
      </template>
      <template v-else>
        <template v-for="(word, idx) in hintWords" :key="`hint-${hintKey}-${idx}`">
          <em class="hint-word" :style="{ '--word-delay': `${idx * 0.06}s` }">{{ word }}</em>{{ idx < hintWords.length - 1 ? ' ' : '' }}
        </template>
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'
import animationData from '../assets/voice-orb.json'

export type OrbState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'processing' | 'success'
export type StatusPillVisibility = 'always' | 'idle-only' | 'hidden'

const props = withDefaults(defineProps<{
  agentName?: string
  businessName?: string
  state?: OrbState
  tryMeBadge?: boolean | string
  statusPill?: StatusPillVisibility
  showCenterIcon?: boolean
  showAgentName?: boolean
}>(), {
  agentName: '',
  businessName: '',
  state: 'idle',
  tryMeBadge: true,
  statusPill: 'always',
  showCenterIcon: true,
  showAgentName: true,
})

const emit = defineEmits<{ interaction: [] }>()

// ─── Bar config (symmetric arc, same as original) ────────────────────────────
const BARS = [
  { max: '14px', dur: '0.8s',  delay: '0s'    },
  { max: '24px', dur: '0.7s',  delay: '0.1s'  },
  { max: '36px', dur: '0.85s', delay: '0.18s' },
  { max: '44px', dur: '0.65s', delay: '0.06s' },
  { max: '52px', dur: '0.75s', delay: '0.14s' },
  { max: '44px', dur: '0.68s', delay: '0.08s' },
  { max: '36px', dur: '0.8s',  delay: '0.16s' },
  { max: '24px', dur: '0.72s', delay: '0.12s' },
  { max: '14px', dur: '0.78s', delay: '0.04s' },
]

// ─── Per-state Lottie playback speed ─────────────────────────────────────────
const STATE_SPEED: Record<OrbState, number> = {
  idle:       0.5,
  connecting: 2.5,
  listening:  0.8,
  speaking:   1.8,
  processing: 3.0,
  success:    0.3,
}

// ─── Computed state (processing → connecting for CSS) ────────────────────────
const computedClass = computed<string>(() => {
  const s = props.state
  if (s === 'connecting' || s === 'processing') return 'connecting'
  if (s === 'success') return 'success'
  return s
})

const isActiveState = computed(() =>
  props.state === 'listening' || props.state === 'speaking' || props.state === 'connecting'
)

// ─── Hint text ────────────────────────────────────────────────────────────────
const displayName = computed(() => (props.agentName || props.businessName || '').trim())

const idleHints = computed(() => {
  const name = props.showAgentName ? displayName.value : ''
  const hi = name ? `Hi from ${name}` : 'Hi from your AI'
  return ['Tap to speak', hi]
})

const stateLabel = computed(() => ({
  idle:       'Tap to speak',
  connecting: 'Connecting…',
  listening:  'Listening…',
  speaking:   'Speaking…',
  processing: 'Processing…',
  success:    'Done!',
} as Record<OrbState, string>)[props.state])

const hintKey   = ref(0)
const idleIndex = ref(0)
const postCallMsg  = ref('')
const postCallThankYou = computed(() =>
  displayName.value && props.showAgentName ? `Thanks for calling` : `Thanks for calling`
)
const postCallName = computed(() =>
  postCallMsg.value && displayName.value && props.showAgentName ? displayName.value : ''
)

const currentHint = computed(() => {
  if (postCallMsg.value) return postCallMsg.value
  if (props.state === 'idle') return idleHints.value[idleIndex.value]
  return stateLabel.value
})

const hintWords = computed(() => currentHint.value.split(/\s+/).filter(Boolean))

// ─── Badge label ──────────────────────────────────────────────────────────────
const badgeLabel = computed(() => {
  if (typeof props.tryMeBadge === 'string') return props.tryMeBadge
  if (!props.showAgentName) return 'Try me'
  const name = displayName.value
  if (!name) return 'Try me'
  const short = name.length > 25 ? name.split(/[\s,]+/)[0] : name
  return `Try ${short}`
})

// ─── Interaction state ────────────────────────────────────────────────────────
const hasInteracted = ref(false)
const isHovered     = ref(false)
const hintVisible   = ref(false)

const isEndCallVisible = computed(() => isActiveState.value && isHovered.value)

function handleInteraction() {
  hasInteracted.value = true
  postCallMsg.value = ''
  emit('interaction')
}

// Show "Thanks for calling" when transitioning speaking → idle
watch(() => props.state, (next, prev) => {
  hintKey.value++
  if (next === 'idle' && prev === 'speaking') {
    const name = displayName.value
    postCallMsg.value = name && props.showAgentName
      ? `Thanks for calling ${name}`
      : 'Thanks for calling'
    setTimeout(() => { postCallMsg.value = '' }, 4000)
  }
})

// Cycle idle hint every 7s
let idleCycle: ReturnType<typeof setInterval> | null = null
function startIdleCycle() {
  idleCycle = setInterval(() => {
    if (props.state === 'idle' && !postCallMsg.value) {
      idleIndex.value = (idleIndex.value + 1) % idleHints.value.length
      hintKey.value++
    }
  }, 7000)
}

// ─── Mouse parallax ──────────────────────────────────────────────────────────
const lottieContainer = ref<HTMLDivElement | null>(null)
const mouseX = ref(0)
const mouseY = ref(0)

function onMouseMove(e: MouseEvent) {
  if (!lottieContainer.value) return
  const rect = lottieContainer.value.getBoundingClientRect()
  mouseX.value = ((e.clientX - rect.left) / rect.width - 0.5) * 12
  mouseY.value = ((e.clientY - rect.top)  / rect.height - 0.5) * 12
}
function onMouseLeave() {
  mouseX.value = 0
  mouseY.value = 0
  isHovered.value = false
}

// ─── Lottie setup ─────────────────────────────────────────────────────────────
let anim: AnimationItem | null = null

onMounted(() => {
  if (!lottieContainer.value) return

  anim = lottie.loadAnimation({
    container: lottieContainer.value,
    renderer:  'svg',
    loop:      true,
    autoplay:  true,
    animationData,
  })
  anim.setSpeed(STATE_SPEED[props.state])

  // Reveal hint pill after 4s
  setTimeout(() => { hintVisible.value = true }, 4000)
  startIdleCycle()
})

onUnmounted(() => {
  anim?.destroy()
  anim = null
  if (idleCycle) clearInterval(idleCycle)
})

// Update Lottie speed when state changes
watch(() => props.state, (s) => {
  anim?.setSpeed(STATE_SPEED[s])
  // Success: play once then pause on last frame
  if (s === 'success') {
    anim?.setLoop(false)
    anim?.play()
    anim?.addEventListener('complete', () => {
      anim?.goToAndStop(anim.totalFrames - 1, true)
    })
  } else {
    anim?.setLoop(true)
    anim?.play()
  }
})
</script>

<style scoped>
/* ── Root ──────────────────────────────────────────────────────────────────── */
.voice-orb-lottie {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 220px;
  user-select: none;
}

/* ── Orb stage ─────────────────────────────────────────────────────────────── */
.orb-stage {
  position: relative;
  width: 200px;
  height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 50%;
  outline: none;
}

/* ── Try Me badge ──────────────────────────────────────────────────────────── */
.try-me-badge {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  background: rgba(123, 87, 249, 0.18);
  border: 1px solid rgba(123, 87, 249, 0.35);
  border-radius: 20px;
  font-size: 11px;
  font-weight: 600;
  color: #c4b0ff;
  white-space: nowrap;
  z-index: 10;
  transition: opacity 0.4s ease, transform 0.4s ease;
  backdrop-filter: blur(4px);
}
.try-me-badge.is-hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateX(-50%) translateY(-4px);
}
.try-me-icon {
  color: #c4b0ff;
  flex-shrink: 0;
}

/* ── Shadow ────────────────────────────────────────────────────────────────── */
.orb-shadow {
  position: absolute;
  bottom: -16px;
  left: 50%;
  transform: translateX(-50%);
  width: 120px;
  height: 24px;
  background: radial-gradient(ellipse, rgba(88, 28, 220, 0.35) 0%, transparent 70%);
  filter: blur(6px);
  transition: width 0.4s ease, opacity 0.4s ease;
  z-index: 0;
}
.is-speaking .orb-shadow,
.is-listening .orb-shadow { width: 140px; }
.is-success .orb-shadow   { opacity: 0.5; }

/* ── Rings ─────────────────────────────────────────────────────────────────── */
.orb-ring {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1.5px solid rgba(149, 101, 255, 0.22);
  animation: orbRingPulse 2.4s ease-in-out infinite;
  opacity: 0;
  pointer-events: none;
}
.is-connecting .orb-ring,
.is-listening  .orb-ring,
.is-speaking   .orb-ring {
  border-color: rgba(149, 101, 255, 0.35);
  animation-duration: 1.4s;
}
.is-success .orb-ring { animation: none; opacity: 0; }

@keyframes orbRingPulse {
  0%   { transform: scale(1);    opacity: 0; }
  30%  { opacity: 0.7; }
  100% { transform: scale(1.55); opacity: 0; }
}

/* ── Glow ──────────────────────────────────────────────────────────────────── */
.orb-glow {
  position: absolute;
  inset: 10px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(149, 101, 255, 0.18) 0%, transparent 70%);
  transition: opacity 0.6s ease;
  pointer-events: none;
}
.is-connecting .orb-glow { opacity: 1.5; }
.is-speaking   .orb-glow { opacity: 1.8; background: radial-gradient(circle, rgba(149, 101, 255, 0.28) 0%, transparent 70%); }
.is-success    .orb-glow { opacity: 2.5; background: radial-gradient(circle, rgba(149, 101, 255, 0.45) 0%, transparent 70%); }

/* ── Lottie container ──────────────────────────────────────────────────────── */
.orb-lottie {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  overflow: hidden;
  transition: filter 0.5s ease, transform 0.15s ease;
}
.orb-lottie :deep(svg) {
  width: 100% !important;
  height: 100% !important;
}

/* State-specific filters */
.is-idle       .orb-lottie { filter: brightness(0.7) saturate(0.85); }
.is-connecting .orb-lottie { filter: brightness(1.3) saturate(1.5) hue-rotate(8deg); }
.is-listening  .orb-lottie { filter: brightness(1.1) saturate(1.3) hue-rotate(-6deg); }
.is-speaking   .orb-lottie { filter: brightness(1.25) saturate(1.6) hue-rotate(15deg); }
.is-success    .orb-lottie { filter: brightness(1.5) saturate(0.7) hue-rotate(-12deg); }

/* ── Overlay ───────────────────────────────────────────────────────────────── */
.orb-overlay {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  overflow: hidden;
}

/* Listen pulses (visible in listening state) */
.orb-listen-pulses {
  position: absolute;
  inset: -20px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.is-listening .orb-listen-pulses { opacity: 1; }

.orb-listen-ring {
  position: absolute;
  border-radius: 50%;
  border: 2px solid rgba(149, 101, 255, 0.5);
  animation: listenPulse 2s ease-out infinite;
  opacity: 0;
}
.orb-listen-ring:nth-child(1) { inset: 25%; }
.orb-listen-ring:nth-child(2) { inset: 15%; }
.orb-listen-ring:nth-child(3) { inset: 5%; }
.orb-listen-ring:nth-child(4) { inset: -5%; }

@keyframes listenPulse {
  0%   { opacity: 0.8; transform: scale(1); }
  100% { opacity: 0;   transform: scale(1.3); }
}

/* Speaking bars (visible in speaking state) */
.orb-bars {
  position: absolute;
  bottom: 22%;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: flex-end;
  gap: 3px;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.is-speaking .orb-bars { opacity: 1; }

.orb-bar {
  width: 3px;
  height: 6px;
  border-radius: 2px;
  background: rgba(220, 200, 255, 0.9);
  animation: barBounce var(--bar-dur, 0.75s) ease-in-out infinite alternate;
}

@keyframes barBounce {
  0%   { height: 4px; }
  100% { height: var(--bar-max, 20px); }
}

/* Success icon */
.orb-success-icon {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.5s ease;
  color: rgba(220, 200, 255, 0.95);
}
.is-success .orb-success-icon { opacity: 1; }

/* ── Hover zone ────────────────────────────────────────────────────────────── */
.orb-hover-zone {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  z-index: 5;
}

/* ── Center icon ───────────────────────────────────────────────────────────── */
.orb-icon {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 6;
  color: rgba(220, 200, 255, 0.85);
  pointer-events: none;
  transition: opacity 0.3s ease;
}
.is-success .orb-icon { opacity: 0; }

/* Mic: visible in idle */
.orb-icon__mic  { display: block; transition: opacity 0.3s ease; }
.orb-icon__wave { display: none;  transition: opacity 0.3s ease; }

.is-connecting .orb-icon__mic,
.is-listening  .orb-icon__mic,
.is-speaking   .orb-icon__mic { display: none; }
.is-connecting .orb-icon__wave,
.is-listening  .orb-icon__wave,
.is-speaking   .orb-icon__wave { display: block; }

/* ── Status pill / hint text ───────────────────────────────────────────────── */
.orb-hint-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 4px;
  min-height: 22px;
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: rgba(196, 176, 255, 0.9);
  text-align: center;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.orb-hint-inner.hint-visible { opacity: 1; }

.hint-word {
  font-style: normal;
  opacity: 0;
  transform: translateY(4px);
  animation: hintWordIn 0.35s ease forwards;
  animation-delay: var(--word-delay, 0s);
}

@keyframes hintWordIn {
  to { opacity: 1; transform: translateY(0); }
}

.orb-hint-postcall {
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.hint-line { font-style: normal; font-size: 13px; }
.hint-line-2 { font-weight: 600; color: rgba(196, 176, 255, 1); }

/* Hide active hint when statusPill = 'idle-only' */
.voice-orb-lottie--hide-active-hint .hint--connecting,
.voice-orb-lottie--hide-active-hint .hint--listening,
.voice-orb-lottie--hide-active-hint .hint--speaking,
.voice-orb-lottie--hide-active-hint .hint--success { opacity: 0 !important; }
</style>
