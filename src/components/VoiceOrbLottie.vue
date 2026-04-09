<template>
  <div
    :class="[
      'voice-orb-lottie',
      `is-${visualState}`,
      { 'voice-orb-lottie--hide-active-hint': statusPill === 'idle-only' },
    ]"
  >
    <div
      ref="orbStage"
      class="orb-stage"
      role="button"
      tabindex="0"
      @click="handleInteraction"
      @mousemove="onMouseMove"
      @mouseleave="onMouseLeave"
      @blur="onMouseLeave"
      @keydown.enter="handleInteraction"
      @keydown.space.prevent="handleInteraction"
      :aria-label="`Voice AI demo – ${statusText}`"
    >
      <!-- Try Me badge -->
      <div
        v-if="tryMeBadge !== false"
        class="try-me-badge"
        :class="{ 'is-hidden': visualState !== 'idle' || hasInteracted }"
      >
        <svg class="try-me-icon" width="12" height="12" viewBox="0 0 24 24" fill="none">
          <path d="M12 2l2.09 6.26L20.18 9l-5.09 3.74L16.18 19 12 15.27 7.82 19l1.09-6.26L3.82 9l6.09-.74L12 2z" fill="currentColor" />
        </svg>
        <span class="try-me-text">{{ badgeLabel }}</span>
      </div>

      <!-- Colored shadow -->
      <div class="orb-shadow" />

      <!-- Ripple rings -->
      <span v-for="i in 3" :key="`ring-${i}`" class="orb-ring" :style="{ animationDelay: `${(i - 1) * 0.6}s` }" />

      <!-- Ambient glow halo -->
      <div class="orb-glow" />

      <!-- Lottie animation container (mirrors .orb-canvas position/size) -->
      <div
        ref="lottieContainer"
        class="orb-lottie"
        :style="{ transform: lottieTransform }"
      />

      <!-- Overlay: pulses, bars, success icon (identical to original) -->
      <div class="orb-overlay">
        <div class="orb-listen-pulses">
          <span v-for="i in 4" :key="`pulse-${i}`" class="orb-listen-ring" :style="{ animationDelay: `${(i - 1) * 0.5}s` }" />
        </div>
        <div class="orb-bars">
          <span
            v-for="(b, i) in BARS"
            :key="`bar-${i}`"
            class="orb-bar"
            :style="{ '--bar-max': b.max, '--bar-dur': b.dur, animationDelay: b.delay }"
          />
        </div>
        <div class="orb-success-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none">
            <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
      </div>

      <!-- Hover zone -->
      <div
        class="orb-hover-zone"
        @mouseenter="isOrbStageHovered = true"
        @focusin="isOrbStageHovered = true"
        @mouseleave="isOrbStageHovered = false"
        @focusout="isOrbStageHovered = false"
      />

      <!-- Center icon: mic ↔ waveform -->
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

      <!-- Hint pill (same position/style as original, inside stage) -->
      <p
        v-if="statusPill !== 'hidden'"
        class="orb-hint-inner"
        :class="[`hint--${visualState}`, { 'hint-visible': hintVisible }, { 'orb-hint-postcall': !!postCallGreeting }]"
      >
        <template v-if="postCallGreeting">
          <span class="hint-line hint-line-1">{{ postCallLine1 }}</span>
          <span v-if="postCallLine2" class="hint-line hint-line-2">{{ postCallLine2 }}</span>
        </template>
        <template v-else>
          <template v-for="(word, i) in hintWords" :key="`hint-${hintAnimationKey}-${i}`">
            <em class="hint-word" :style="{ '--word-delay': `${i * 0.06}s` }">{{ word }}</em>{{ i < hintWords.length - 1 ? ' ' : '' }}
          </template>
        </template>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'
import animationData from '../assets/voice-orb.json'

export type OrbState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'processing' | 'success'
export type StatusPillVisibility = 'always' | 'idle-only' | 'hidden'

// ── Inline strings (mirrors useLocalisation) ────────────────────────────────
const t = (key: string) => ({
  'voiceOrb.idle':                  'Tap to speak',
  'voiceOrb.connecting':            'Connecting…',
  'voiceOrb.listening':             'Listening…',
  'voiceOrb.speaking':              'Speaking…',
  'voiceOrb.processing':            'Processing…',
  'voiceOrb.success':               'Done!',
  'voiceOrb.badgeDefault':          'Try me',
  'voiceOrb.badgeWithName':         'Try {name}',
  'voiceOrb.hiFrom':                'Hi from {name}',
  'voiceOrb.hiFromYourAi':          'Hi from your AI',
  'voiceOrb.endCall':               'End call',
  'voiceOrb.thanksForCalling':      'Thanks for calling',
  'voiceOrb.thanksForCallingPlain': 'Thanks for calling',
  'voiceOrb.thanksForCallingName':  'Thanks for calling, {name}',
} as Record<string, string>)[key] ?? key

const props = withDefaults(defineProps<{
  agentName?: string
  businessName?: string
  state?: OrbState
  tryMeBadge?: boolean | string
  statusPill?: StatusPillVisibility
  showCenterIcon?: boolean
  showAgentName?: boolean
}>(), {
  agentName: '', businessName: '', state: 'idle',
  tryMeBadge: true, statusPill: 'always', showCenterIcon: true, showAgentName: true,
})

const emit = defineEmits<{ interaction: [] }>()

// ── Bar config (symmetric arc — identical to original) ───────────────────────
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

// ── Lottie speed per state ───────────────────────────────────────────────────
// mirrors the original's rotSpeed philosophy: slow=calm, fast=active
const STATE_SPEED: Record<OrbState, number> = {
  idle:       0.45,
  connecting: 1.1,
  listening:  0.65,
  speaking:   0.9,
  processing: 1.4,
  success:    0.3,
}

// ── Visual state (same mapping as original) ──────────────────────────────────
const visualState = computed<string>(() => {
  const s = props.state
  if (s === 'connecting' || s === 'processing') return 'connecting'
  if (s === 'success') return 'success'
  return s
})

const isActiveCallState = computed(() =>
  props.state === 'listening' || props.state === 'speaking' || props.state === 'connecting'
)

// ── Text / hints (identical logic to original) ───────────────────────────────
const effectiveAgentName = computed(() => (props.agentName || props.businessName || '').trim())

const statusText = computed(() => ({
  idle: t('voiceOrb.idle'), connecting: t('voiceOrb.connecting'),
  listening: t('voiceOrb.listening'), speaking: t('voiceOrb.speaking'),
  processing: t('voiceOrb.processing'), success: t('voiceOrb.success'),
} as Record<OrbState, string>)[props.state])

const badgeLabel = computed(() => {
  if (typeof props.tryMeBadge === 'string') return props.tryMeBadge
  if (!props.showAgentName) return t('voiceOrb.badgeDefault')
  const name = effectiveAgentName.value
  if (!name) return t('voiceOrb.badgeDefault')
  const display = name.length > 25 ? name.split(/[\s,]+/)[0] : name
  return t('voiceOrb.badgeWithName').replace('{name}', display)
})

const postCallGreeting = ref('')
let postCallTimeout: ReturnType<typeof setTimeout> | null = null

const idleHintIndex = ref(0)
const idleHintLines = computed(() => {
  const name = props.showAgentName ? effectiveAgentName.value : ''
  const secondLine = name ? t('voiceOrb.hiFrom').replace('{name}', name) : t('voiceOrb.hiFromYourAi')
  return [t('voiceOrb.idle'), secondLine]
})

const isOrbStageHovered = ref(false)
const isShowingEndCallHint = computed(() => isActiveCallState.value && isOrbStageHovered.value)

const hintBase = computed(() => {
  if (postCallGreeting.value)     return postCallGreeting.value
  if (isShowingEndCallHint.value) return t('voiceOrb.endCall')
  if (props.state === 'idle')       return idleHintLines.value[idleHintIndex.value]
  if (props.state === 'connecting') return t('voiceOrb.connecting')
  if (props.state === 'listening')  return t('voiceOrb.listening')
  if (props.state === 'processing') return t('voiceOrb.processing')
  if (props.state === 'success')    return t('voiceOrb.success')
  return t('voiceOrb.speaking')
})

const hintWords    = computed(() => hintBase.value.split(/\s+/).filter(Boolean))
const postCallLine1 = computed(() =>
  postCallGreeting.value
    ? props.showAgentName && effectiveAgentName.value ? t('voiceOrb.thanksForCalling') : t('voiceOrb.thanksForCallingPlain')
    : ''
)
const postCallLine2 = computed(() =>
  postCallGreeting.value && props.showAgentName && effectiveAgentName.value ? effectiveAgentName.value : ''
)

const hintAnimationKey = ref(0)
const hintVisible      = ref(false)
const hasInteracted    = ref(false)

let hintVisibilityTimeout: ReturnType<typeof setTimeout> | null = null
let idleHintInterval:      ReturnType<typeof setInterval> | null = null

function showPostCallGreeting() {
  if (postCallTimeout) { clearTimeout(postCallTimeout); postCallTimeout = null }
  const name = props.showAgentName ? effectiveAgentName.value : ''
  postCallGreeting.value = name
    ? t('voiceOrb.thanksForCallingName').replace('{name}', name)
    : t('voiceOrb.thanksForCallingPlain')
  hintAnimationKey.value += 1
  postCallTimeout = setTimeout(() => { postCallTimeout = null; postCallGreeting.value = '' }, 4000)
}

function handleInteraction() {
  hasInteracted.value = true
  postCallGreeting.value = ''
  emit('interaction')
}

// ── Mouse parallax (mirrors original's mouseNDC → dot displacement) ──────────
// Here we translate the Lottie container rather than displacing GLSL vertices.
const orbStage       = ref<HTMLDivElement | null>(null)
const lottieContainer = ref<HTMLDivElement | null>(null)
const mouseX         = ref(0)
const mouseY         = ref(0)
let   mouseRaf       = 0
let   targetMX       = 0
let   targetMY       = 0
const isHovering     = ref(false)

function lerp(a: number, b: number, t: number) { return a + (b - a) * t }

function tickMouse() {
  mouseX.value = parseFloat(lerp(mouseX.value, targetMX, 0.1).toFixed(2))
  mouseY.value = parseFloat(lerp(mouseY.value, targetMY, 0.1).toFixed(2))
  mouseRaf = requestAnimationFrame(tickMouse)
}

function onMouseMove(e: MouseEvent) {
  const stage = orbStage.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  targetMX = ((e.clientX - rect.left) / rect.width  - 0.5) * 18
  targetMY = ((e.clientY - rect.top)  / rect.height - 0.5) * 18
  isHovering.value = true
}

function onMouseLeave() {
  targetMX = 0
  targetMY = 0
  isHovering.value = false
  isOrbStageHovered.value = false
}

// The full CSS transform for the Lottie element.
// Mirrors the original: base centre-positioning + parallax offset + hover scale.
const lottieTransform = computed(() => {
  const scale = isHovering.value ? 1.07 : 1
  return `translate(calc(-50% + ${mouseX.value}px), calc(-50% + ${mouseY.value}px)) scale(${scale})`
})

// ── Lottie setup ─────────────────────────────────────────────────────────────
let anim: AnimationItem | null = null

onMounted(() => {
  if (!lottieContainer.value) return

  anim = lottie.loadAnimation({
    container:     lottieContainer.value,
    renderer:      'svg',
    loop:          true,
    autoplay:      true,
    animationData,
  })
  anim.setSpeed(STATE_SPEED[props.state])

  hintVisibilityTimeout = setTimeout(() => { hintVisibilityTimeout = null; hintVisible.value = true }, 4000)
  idleHintInterval = setInterval(() => {
    if (props.state === 'idle' && !postCallGreeting.value) {
      idleHintIndex.value = (idleHintIndex.value + 1) % idleHintLines.value.length
      hintAnimationKey.value += 1
    }
  }, 7000)

  mouseRaf = requestAnimationFrame(tickMouse)
})

onBeforeUnmount(() => {
  anim?.destroy(); anim = null
  if (postCallTimeout)      { clearTimeout(postCallTimeout);       postCallTimeout = null }
  if (hintVisibilityTimeout){ clearTimeout(hintVisibilityTimeout); hintVisibilityTimeout = null }
  if (idleHintInterval)     { clearInterval(idleHintInterval);     idleHintInterval = null }
  if (mouseRaf)             { cancelAnimationFrame(mouseRaf);      mouseRaf = 0 }
})

// Update Lottie when state changes
watch(() => props.state, (s, prev) => {
  hintAnimationKey.value += 1
  if (s === 'idle' && prev === 'speaking') showPostCallGreeting()
  anim?.setSpeed(STATE_SPEED[s])
  if (s === 'success') {
    anim?.setLoop(false)
    anim?.play()
    anim?.addEventListener('complete', () => anim?.goToAndStop(anim.totalFrames - 1, true))
  } else {
    anim?.setLoop(true)
    anim?.play()
  }
})
</script>

<style scoped>
/* ── Root ────────────────────────────────────────────────────────────────────*/
.voice-orb-lottie {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 0 0 40px;
  user-select: none;
  flex-shrink: 0;
  position: relative;
  font-family: var(--hr-font-family-base, "Inter var", sans-serif);
}

/* ── Stage (same size as original) ──────────────────────────────────────────*/
.orb-stage {
  position: relative;
  width: 460px;
  height: 460px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  outline: none;
}

/* ── Lottie element (mirrors .orb-canvas from original) ─────────────────────*/
.orb-lottie {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 370px;
  height: 370px;
  border-radius: 50%;
  overflow: hidden;
  z-index: 2;
  pointer-events: none;
  /* transform set via :style binding for parallax + hover scale */
  transition: filter 0.45s ease, transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.orb-lottie :deep(svg) {
  width: 100% !important;
  height: 100% !important;
}

/* State-specific filters — calibrated to keep the orb clearly purple in every state */
.is-idle       .orb-lottie { filter: brightness(0.92) saturate(1.15); }
.is-connecting .orb-lottie { filter: brightness(1.10) saturate(1.30) hue-rotate(-5deg); }
.is-listening  .orb-lottie { filter: brightness(1.10) saturate(1.30) hue-rotate(-5deg); }
.is-speaking   .orb-lottie { filter: brightness(1.20) saturate(1.55) hue-rotate(-5deg); }
.is-success    .orb-lottie { filter: brightness(1.20) saturate(1.25) hue-rotate(-5deg); }

/* Hover brightness boost (original: brightness(1.25) drop-shadow on canvas hover) */
.is-idle .orb-stage:hover .orb-lottie {
  filter: brightness(1.22) saturate(1.1) drop-shadow(0 0 40px rgba(122, 90, 248, 0.35));
}
.orb-stage:active .orb-lottie {
  transform: translate(calc(-50% + 0px), calc(-50% + 0px)) scale(0.97) !important;
  filter: brightness(0.95) !important;
  transition: transform 0.08s ease, filter 0.08s ease !important;
}
/* Active states: tighter press feedback */
.is-listening .orb-stage:active .orb-lottie,
.is-speaking  .orb-stage:active .orb-lottie {
  transform: translate(calc(-50% + 0px), calc(-50% + 0px)) scale(0.95) !important;
  transition: transform 0.08s ease !important;
}

/* ── Shadow (exact same per-state animation as original) ─────────────────────*/
.orb-shadow {
  position: absolute;
  width: 230px;
  height: 65px;
  bottom: 20px;
  border-radius: 50%;
  filter: blur(24px);
  opacity: 0.4;
  pointer-events: none;
  transition: background 0.6s ease, opacity 0.6s ease, width 0.4s ease, height 0.4s ease, filter 0.4s ease;
}
.is-idle .orb-shadow {
  background: var(--violet-400, #a48afb);
  width: 265px; height: 75px; opacity: 0.55; filter: blur(30px);
  animation: shadowPulse 3s ease-in-out infinite;
}
.is-listening .orb-shadow {
  background: var(--violet-300, #c3b5fd);
  opacity: 0.5;
  animation: shadowPulse 3s ease-in-out infinite;
}
.is-speaking .orb-shadow {
  background: var(--purple-400, #9b8afb);
  opacity: 0.5;
  animation: shadowPulse 2.4s ease-in-out infinite;
}
.is-connecting .orb-shadow {
  background: var(--violet-400, #a48afb);
  opacity: 0.5;
  animation: shadowPulse 2.2s ease-in-out infinite;
}
.is-success .orb-shadow {
  background: var(--violet-300, #c3b5fd);
  width: 265px; height: 75px; opacity: 0.55; filter: blur(32px);
  animation: shadowPulse 3s ease-in-out infinite;
}

/* ── Rings (exact same as original) ─────────────────────────────────────────*/
.orb-ring {
  position: absolute;
  width: 270px;
  height: 270px;
  border-radius: 50%;
  border: 1px solid transparent;
  pointer-events: none;
  opacity: 0;
}
.is-idle .orb-ring {
  border-color: rgba(164, 138, 251, 0.7);
  animation: breatheRing 2.2s ease-in-out infinite;
}
.is-listening .orb-ring {
  border-color: rgba(164, 138, 251, 0.65);
  animation: expandRing 3.4s ease-out infinite;
}
.is-speaking .orb-ring {
  border-color: rgba(122, 90, 248, 0.70);
  animation: expandRing 2.6s ease-out infinite;
}
.is-connecting .orb-ring {
  border-color: rgba(164, 138, 251, 0.65);
  animation: expandRing 2.2s ease-out infinite;
}
.is-success .orb-ring {
  border-color: rgba(195, 181, 253, 0.75);
  animation: breatheRing 2s ease-in-out infinite;
}

/* ── Glow (exact same per-state radial as original) ─────────────────────────*/
.orb-glow {
  position: absolute;
  width: 320px;
  height: 320px;
  border-radius: 50%;
  pointer-events: none;
  z-index: 1;
  transition: opacity 0.6s ease, background 0.6s ease;
  opacity: 0;
  transform: scale(0.5);
}
.is-idle .orb-glow {
  background: radial-gradient(circle, rgba(122, 90, 248, 0.18) 0%, rgba(122, 90, 248, 0.06) 45%, transparent 70%);
  opacity: 1; transform: scale(1);
}
.is-idle .orb-stage:hover .orb-glow {
  background: radial-gradient(circle, rgba(122, 90, 248, 0.30) 0%, rgba(122, 90, 248, 0.12) 45%, transparent 70%);
  transform: scale(1.05);
}
.is-listening .orb-glow {
  background: radial-gradient(circle, rgba(155, 138, 251, 0.16) 0%, rgba(155, 138, 251, 0.05) 45%, transparent 70%);
  opacity: 1; transform: scale(1);
}
.is-speaking .orb-glow {
  background: radial-gradient(circle, rgba(105, 56, 239, 0.24) 0%, rgba(105, 56, 239, 0.08) 45%, transparent 70%);
  opacity: 1; transform: scale(1);
}
.is-connecting .orb-glow {
  background: radial-gradient(circle, rgba(122, 90, 248, 0.20) 0%, transparent 65%);
  opacity: 1; transform: scale(1);
  animation: glowPulse 2.4s ease-in-out infinite;
}
.is-success .orb-glow {
  background: radial-gradient(circle, rgba(155, 138, 251, 0.28) 0%, rgba(155, 138, 251, 0.10) 45%, transparent 70%);
  opacity: 1; transform: scale(1.1);
}

/* ── Try Me badge (exact same as original) ───────────────────────────────────*/
.try-me-badge {
  position: absolute;
  top: auto;
  bottom: -18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  background: #ffffff;
  backdrop-filter: blur(8px);
  border: 1px solid rgba(122, 90, 248, 0.25);
  border-radius: 100px;
  box-shadow: 0 6px 30px rgba(122, 90, 248, 0.55), 0 2px 6px rgba(0, 0, 0, 0.08);
  animation: floatBadge 4s ease-in-out infinite;
  transition: opacity 0.4s ease, box-shadow 0.3s ease, transform 0.3s ease;
  pointer-events: none;
  white-space: nowrap;
}
.try-me-badge.is-hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateX(-50%) translateY(-8px);
}
.try-me-text {
  font-size: var(--hr-font-size-sm, 13px);
  font-weight: var(--hr-font-weight-semibold, 600);
  color: var(--purple-600, #6938ef);
  letter-spacing: 0.01em;
}
.try-me-icon { color: var(--purple-600, #6938ef); }

.orb-stage:hover .try-me-badge {
  animation: floatBadgeHover 0.65s ease-in-out infinite !important;
  box-shadow: 0 8px 36px rgba(122, 90, 248, 0.65), 0 2px 8px rgba(0, 0, 0, 0.1);
}

/* ── Overlay (same dimensions as original) ───────────────────────────────────*/
.orb-overlay {
  position: absolute;
  width: 255px;
  height: 255px;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  overflow: hidden;
  z-index: 3;
  pointer-events: none;
}

/* ── Hover zone ──────────────────────────────────────────────────────────────*/
.orb-hover-zone {
  position: absolute;
  left: 50%; top: 50%;
  width: 285px; height: 285px;
  margin-left: -142px; margin-top: -142px;
  border-radius: 50%;
  z-index: 4;
  pointer-events: auto;
}

/* ── Center icon: glassmorphism (identical to original) ──────────────────────*/
.orb-icon {
  position: absolute;
  z-index: 5;
  width: 80px; height: 80px;
  display: flex; align-items: center; justify-content: center;
  color: #fff;
  border-radius: 50%;
  background: rgba(62, 28, 150, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  transition: background 0.4s ease, border-color 0.4s ease;
}
.orb-stage:hover .orb-icon {
  background: rgba(62, 28, 150, 0.52);
  border-color: rgba(255, 255, 255, 0.2);
}
.orb-icon__mic, .orb-icon__wave {
  position: absolute;
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.orb-icon__wave { opacity: 0; transform: scale(0.7); }

.is-listening .orb-icon__mic  { opacity: 0; transform: scale(0.7); }
.is-listening .orb-icon__wave { opacity: 1; transform: scale(1); }
.is-speaking  .orb-icon       { opacity: 0; pointer-events: none; }
.is-connecting .orb-icon__mic {
  opacity: 0.5;
  animation: connectingMicPulse 1.5s ease-in-out infinite;
}
.is-success .orb-icon__mic,
.is-success .orb-icon__wave { opacity: 0; transform: scale(0.5); pointer-events: none; }

/* ── Listen pulses (identical to original) ───────────────────────────────────*/
.orb-listen-pulses {
  position: absolute;
  inset: 0; z-index: 4;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.is-listening .orb-listen-pulses { opacity: 1; }

.orb-listen-ring {
  position: absolute;
  top: 50%; left: 50%;
  width: 40px; height: 40px;
  margin: -20px 0 0 -20px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.3);
  animation: listenRipple 2.8s ease-out infinite;
  opacity: 0;
}

/* ── Speaking bars (identical to original) ───────────────────────────────────*/
.orb-bars {
  position: absolute;
  bottom: 50%; left: 50%;
  transform: translate(-50%, 50%);
  display: flex;
  gap: 4px;
  align-items: center;
  height: 80px;
  z-index: 4;
  opacity: 0;
  transition: opacity 0.4s ease;
  pointer-events: none;
}
.is-speaking .orb-bars { opacity: 1; }

.orb-bar {
  width: 6px; height: 8px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.9);
  animation: freqBounce var(--bar-dur) ease-in-out infinite alternate;
  animation-play-state: paused;
  transition: box-shadow 0.6s ease;
}
.is-speaking .orb-bar {
  animation-play-state: running;
  box-shadow: 0 0 12px rgba(122, 90, 248, 0.8), 0 0 4px rgba(255, 255, 255, 0.4);
}

/* ── Success icon (identical to original) ────────────────────────────────────*/
.orb-success-icon {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  z-index: 5;
  color: #fff;
  opacity: 0; transform: scale(0.5);
  transition: opacity 0.4s ease, transform 0.4s ease;
  pointer-events: none;
}
.is-success .orb-success-icon { opacity: 1; transform: scale(1); }

/* ── Hint pill (exact same shimmer pill as original) ─────────────────────────*/
.orb-hint-inner {
  position: absolute;
  top: calc(50% + 60px);
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  font-size: var(--hr-font-size-xl, 15px);
  font-weight: var(--hr-font-weight-semibold, 600);
  font-style: italic;
  letter-spacing: 0.06em;
  margin: 0;
  pointer-events: none;
  z-index: 5;
  min-height: 1.4em;
  white-space: nowrap;
  color: #fff;
  padding: 8px 24px;
  background: linear-gradient(135deg, var(--purple-700, #5925dc) 0%, var(--purple-600, #6938ef) 40%, var(--purple-900, #3e1c96) 70%, var(--purple-700, #5925dc) 100%);
  background-size: 200% 100%;
  animation: hintGradientShift 3s ease-in-out infinite;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-radius: 24px;
  overflow: hidden;
  box-shadow:
    0 0 16px rgba(89, 37, 220, 0.6),
    0 0 40px rgba(62, 28, 150, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.15);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  opacity: 0;
  transition: opacity 0.5s ease;
}
.orb-hint-inner.hint-visible { opacity: 1; }

/* Shimmer border sweep */
.orb-hint-inner::before {
  content: '';
  position: absolute; inset: 0;
  border-radius: 24px;
  padding: 1.5px;
  background: linear-gradient(90deg,
    rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.6) 25%,
    rgba(189,180,254,0.9) 50%, rgba(255,255,255,0.6) 75%,
    rgba(255,255,255,0.1) 100%);
  background-size: 300% 100%;
  animation: shimmerBorder 2.4s linear infinite;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

/* Shimmer light sweep */
.orb-hint-inner::after {
  content: '';
  position: absolute;
  top: 0; left: -100%;
  width: 60%; height: 100%;
  background: linear-gradient(105deg,
    transparent 20%, rgba(255,255,255,0.08) 35%,
    rgba(255,255,255,0.35) 50%, rgba(255,255,255,0.08) 65%,
    transparent 80%);
  animation: shimmerSweep 2.8s ease-in-out infinite;
  pointer-events: none;
  border-radius: 24px;
}

/* Post-call layout */
.orb-hint-inner.orb-hint-postcall {
  font-size: var(--hr-font-size-xs, 11px);
  font-weight: var(--hr-font-weight-medium, 500);
  font-style: normal;
  letter-spacing: 0.12em;
  line-height: 1.35;
  text-transform: uppercase;
  white-space: normal;
  animation: hintLineFadeIn 0.35s ease-out forwards;
}
.orb-hint-inner.orb-hint-postcall .hint-line   { display: block; }
.orb-hint-inner.orb-hint-postcall .hint-line-1 { font-size: 1em; letter-spacing: 0.14em; opacity: 0.92; }
.orb-hint-inner.orb-hint-postcall .hint-line-2 { margin-top: 6px; font-size: 1.18em; font-weight: var(--hr-font-weight-bold, 700); letter-spacing: 0.06em; text-transform: none; }

/* Word-by-word animation */
.hint-word {
  display: inline;
  color: rgba(255,255,255,0);
  transform: translateY(6px);
  animation: hintWordIn 0.5s ease-out forwards;
  animation-delay: var(--word-delay, 0s);
  animation-fill-mode: both;
}
.orb-hint-inner.hint-visible.hint--idle .hint-word        { animation-name: hintWordInIdle; }
.orb-hint-inner.hint-visible.hint--listening .hint-word,
.orb-hint-inner.hint-visible.hint--speaking .hint-word,
.orb-hint-inner.hint-visible.hint--connecting .hint-word  { animation-name: hintWordInActive; }
.orb-hint-inner.hint-visible.hint--success .hint-word     { animation-name: hintWordInActive; }
.orb-hint-inner.hint-visible.hint--idle {
  animation: hintLineFadeIn 0.6s ease-out forwards, hintPulseGlow 2.5s ease-in-out infinite;
}

/* Hide active hints when statusPill = 'idle-only' */
.voice-orb-lottie--hide-active-hint.is-listening .orb-hint-inner,
.voice-orb-lottie--hide-active-hint.is-speaking  .orb-hint-inner,
.voice-orb-lottie--hide-active-hint.is-connecting .orb-hint-inner {
  opacity: 0 !important; pointer-events: none; visibility: hidden;
}

/* ── Idle hover: shadow boost ────────────────────────────────────────────────*/
.is-idle .orb-stage:hover .orb-shadow {
  background: var(--violet-300, #c3b5fd);
  width: 285px; height: 80px; opacity: 0.65; filter: blur(36px);
  animation: shadowPulse 1.8s ease-in-out infinite !important;
}

/* ═══ Keyframes (identical to original) ══════════════════════════════════════*/
@keyframes glowPulse {
  0%, 100% { opacity: 0.8; transform: scale(1); }
  50%       { opacity: 1;   transform: scale(1.08); }
}
@keyframes shadowPulse {
  0%, 100% { transform: scale(1);   opacity: 0.3; }
  50%       { transform: scale(1.1); opacity: 0.45; }
}
@keyframes breatheRing {
  0%, 100% { transform: scale(1);   opacity: 0.3; }
  50%       { transform: scale(1.1); opacity: 0.6; }
}
@keyframes expandRing {
  0%   { transform: scale(0.8); opacity: 0.6; }
  100% { transform: scale(2.0); opacity: 0; }
}
@keyframes freqBounce {
  0%   { height: 8px; }
  100% { height: var(--bar-max); }
}
@keyframes listenRipple {
  0%   { width: 40px;  height: 40px;  margin: -20px 0 0 -20px;   opacity: 0.6; border-color: rgba(164,138,251,0.7); }
  100% { width: 220px; height: 220px; margin: -110px 0 0 -110px; opacity: 0;   border-color: rgba(164,138,251,0.05); }
}
@keyframes floatBadge {
  0%, 100% { transform: translateX(-50%) translateY(0); }
  50%       { transform: translateX(-50%) translateY(6px); }
}
@keyframes floatBadgeHover {
  0%, 100% { transform: translateX(-50%) translateY(0)  scale(1.05); }
  50%       { transform: translateX(-50%) translateY(8px) scale(1.07); }
}
@keyframes connectingMicPulse {
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50%       { opacity: 0.8; transform: scale(1.1); }
}
@keyframes hintWordInIdle {
  from { color: rgba(255,255,255,0); transform: translateY(6px); }
  to   { color: rgba(255,255,255,0.88); transform: translateY(0); }
}
@keyframes hintWordInActive {
  from { color: rgba(255,255,255,0); transform: translateY(4px); }
  to   { color: rgba(255,255,255,0.95); transform: translateY(0); }
}
@keyframes hintWordIn {
  from { color: rgba(255,255,255,0); transform: translateY(6px); }
  to   { color: inherit; transform: translateY(0); }
}
@keyframes hintLineFadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes shimmerSweep {
  0%        { left: -100%; }
  60%, 100% { left: 120%; }
}
@keyframes shimmerBorder {
  0%   { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes hintGradientShift {
  0%, 100% { background-position: 0% 50%; }
  50%       { background-position: 100% 50%; }
}
@keyframes hintPulseGlow {
  0%, 100% {
    box-shadow: 0 0 16px rgba(89,37,220,0.6), 0 0 40px rgba(62,28,150,0.35), inset 0 1px 0 rgba(255,255,255,0.15);
  }
  50% {
    box-shadow: 0 0 24px rgba(89,37,220,0.8), 0 0 56px rgba(62,28,150,0.5), 0 0 80px rgba(89,37,220,0.25), inset 0 1px 0 rgba(255,255,255,0.2);
  }
}
</style>
