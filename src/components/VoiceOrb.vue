<template>
  <div
    :class="[
      'voice-orb-widget',
      `is-${visualState}`,
      { 'voice-orb-widget--hide-active-hint': statusPill === 'idle-only' },
    ]"
  >
    <div
      class="orb-stage"
      @click="handleInteraction"
      @mousemove="onMouseMove"
      @mouseleave="onMouseLeave"
      @blur="onMouseLeave"
      role="button"
      tabindex="0"
      @keydown.enter="handleInteraction"
      @keydown.space.prevent="handleInteraction"
      :aria-label="`Voice AI demo – ${statusText}`"
    >
      <!-- "Try Me" Floating Badge -->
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

      <!-- Colored shadow beneath orb -->
      <div class="orb-shadow" />

      <!-- Ripple rings -->
      <span v-for="i in 3" :key="`ring-${i}`" class="orb-ring" :style="{ animationDelay: `${(i - 1) * 0.6}s` }" />

      <!-- Ambient glow halo -->
      <div class="orb-glow" />

      <!-- WebGL Canvas -->
      <canvas ref="orbCanvas" class="orb-canvas" />

      <!-- CSS fallback sphere when WebGL unavailable -->
      <div v-if="webglFailed" class="orb-fallback" />

      <!-- Overlay elements centered on sphere -->
      <div class="orb-overlay">
        <div class="orb-listen-pulses">
          <span v-for="i in 4" :key="`pulse-${i}`" class="orb-listen-ring" :style="{ animationDelay: `${(i - 1) * 0.5}s` }" />
        </div>

        <div class="orb-bars">
          <span
            v-for="(b, i) in bars"
            :key="`bar-${i}`"
            class="orb-bar"
            :style="{
              '--bar-max': b.max,
              '--bar-dur': b.dur,
              animationDelay: b.delay,
            }"
          />
        </div>

        <div class="orb-success-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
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

      <!-- Center icons (mic / waveform) -->
      <div v-if="showCenterIcon" class="orb-icon">
        <svg class="orb-icon__mic" width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M12 19v3m-4 0h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <svg class="orb-icon__wave" width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 6v12M8 9v6M16 9v6M4 11v2M20 11v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>

      <!-- Hint text (Tap to talk, Connecting, etc.) -->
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
            <em class="hint-word" :style="{ '--word-delay': `${i * 0.06}s` }">{{ word }}</em>
            {{ i < hintWords.length - 1 ? ' ' : '' }}
          </template>
        </template>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export type OrbState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'processing' | 'success'
export type StatusPillVisibility = 'always' | 'idle-only' | 'hidden'

// ── Inline i18n strings (replaces useLocalisation composable) ─────────────────
const STRINGS: Record<string, string> = {
  'voiceOrb.idle':                 'Tap to speak',
  'voiceOrb.connecting':           'Connecting…',
  'voiceOrb.listening':            'Listening…',
  'voiceOrb.speaking':             'Speaking…',
  'voiceOrb.processing':           'Processing…',
  'voiceOrb.success':              'Done!',
  'voiceOrb.badgeDefault':         'Try me',
  'voiceOrb.badgeWithName':        'Try {name}',
  'voiceOrb.hiFrom':               'Hi from {name}',
  'voiceOrb.hiFromYourAi':         'Hi from your AI',
  'voiceOrb.endCall':              'End call',
  'voiceOrb.thanksForCalling':     'Thanks for calling',
  'voiceOrb.thanksForCallingPlain':'Thanks for calling',
  'voiceOrb.thanksForCallingName': 'Thanks for calling, {name}',
}
const t = (key: string) => STRINGS[key] ?? key

const props = withDefaults(
  defineProps<{
    agentName?: string
    businessName?: string
    state?: OrbState
    /** Try Me badge: true = default label, string = custom text, false = hide. */
    tryMeBadge?: boolean | string
    /** Status pill: "always" | "idle-only" | "hidden". */
    statusPill?: StatusPillVisibility
    /** Show center mic/waveform icon. */
    showCenterIcon?: boolean
    /** Use agent name in badge and hints. */
    showAgentName?: boolean
  }>(),
  {
    agentName: '',
    businessName: '',
    state: 'idle',
    tryMeBadge: true,
    statusPill: 'always',
    showCenterIcon: true,
    showAgentName: true,
  }
)

const emit = defineEmits<{ interaction: [] }>()

interface WaveformBar { max: string; dur: string; delay: string }

const bars: WaveformBar[] = [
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

const visualState = computed<string>(() => {
  const s = props.state
  if (s === 'connecting' || s === 'processing') return 'connecting'
  if (s === 'success') return 'success'
  return s
})

const isActiveCallState = computed(() =>
  props.state === 'listening' || props.state === 'speaking' || props.state === 'connecting'
)

const statusText = computed(() => {
  const map: Record<OrbState, string> = {
    idle:       t('voiceOrb.idle'),
    connecting: t('voiceOrb.connecting'),
    listening:  t('voiceOrb.listening'),
    speaking:   t('voiceOrb.speaking'),
    processing: t('voiceOrb.processing'),
    success:    t('voiceOrb.success'),
  }
  return map[props.state]
})

const effectiveAgentName = computed(() => (props.agentName || props.businessName || '').trim())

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

const hintBase = computed(() => {
  if (postCallGreeting.value) return postCallGreeting.value
  if (isShowingEndCallHint.value) return t('voiceOrb.endCall')
  if (props.state === 'idle')       return idleHintLines.value[idleHintIndex.value]
  if (props.state === 'connecting') return t('voiceOrb.connecting')
  if (props.state === 'listening')  return t('voiceOrb.listening')
  if (props.state === 'processing') return t('voiceOrb.processing')
  if (props.state === 'success')    return t('voiceOrb.success')
  return t('voiceOrb.speaking')
})

const hintWords = computed(() => hintBase.value.split(/\s+/).filter(Boolean))

const postCallLine1 = computed(() =>
  postCallGreeting.value
    ? props.showAgentName && effectiveAgentName.value
      ? t('voiceOrb.thanksForCalling')
      : t('voiceOrb.thanksForCallingPlain')
    : ''
)
const postCallLine2 = computed(() =>
  postCallGreeting.value && props.showAgentName && effectiveAgentName.value
    ? effectiveAgentName.value
    : ''
)

const hintAnimationKey = ref(0)
const hintVisible       = ref(false)
const hasInteracted     = ref(false)
const isOrbStageHovered = ref(false)
let idleHintInterval: ReturnType<typeof setInterval> | null = null

const isShowingEndCallHint = computed(() => isActiveCallState.value && isOrbStageHovered.value)

let hintVisibilityTimeout: ReturnType<typeof setTimeout> | null = null

function showPostCallGreeting() {
  if (postCallTimeout) { clearTimeout(postCallTimeout); postCallTimeout = null }
  const name = props.showAgentName ? effectiveAgentName.value : ''
  postCallGreeting.value = name
    ? t('voiceOrb.thanksForCallingName').replace('{name}', name)
    : t('voiceOrb.thanksForCallingPlain')
  hintAnimationKey.value += 1
  postCallTimeout = setTimeout(() => {
    postCallTimeout = null
    postCallGreeting.value = ''
  }, 4000)
}

function handleInteraction() {
  hasInteracted.value = true
  postCallGreeting.value = ''
  emit('interaction')
}

/* ═══════════════════════════════════════
   WebGL Shader Sphere
   ═══════════════════════════════════════ */

const orbCanvas  = ref<HTMLCanvasElement | null>(null)
const webglFailed = ref(false)

type RGB = [number, number, number]

const P: Record<number, RGB> = {
  300: [0.741, 0.706, 0.996],
  400: [0.608, 0.541, 0.984],
  500: [0.478, 0.353, 0.973],
  600: [0.412, 0.22,  0.937],
  700: [0.349, 0.145, 0.863],
  800: [0.29,  0.122, 0.722],
  900: [0.243, 0.11,  0.588],
}

interface RenderParams {
  rotSpeed: number; breathFreq: number; breathAmp: number; distortion: number
  speakAmt: number; listenAmt: number; pointSize: number; glowStrength: number
  lineAlpha: number; dotColor: RGB; glowColor: RGB; lineColor: RGB
}

const STATES: Record<string, RenderParams> = {
  idle: {
    rotSpeed: 0.15, breathFreq: 0.8, breathAmp: 0.025, distortion: 0.02,
    speakAmt: 0, listenAmt: 0, pointSize: 5.5, glowStrength: 0.4, lineAlpha: 0.18,
    dotColor: P[500], glowColor: P[400], lineColor: P[700],
  },
  connecting: {
    rotSpeed: 0.8, breathFreq: 2.0, breathAmp: 0.04, distortion: 0.01,
    speakAmt: 0, listenAmt: 0, pointSize: 5, glowStrength: 0.5, lineAlpha: 0.22,
    dotColor: P[400], glowColor: P[300], lineColor: P[600],
  },
  listening: {
    rotSpeed: 0.18, breathFreq: 0.9, breathAmp: 0.018, distortion: 0.015,
    speakAmt: 0, listenAmt: 0.4, pointSize: 5.8, glowStrength: 0.5, lineAlpha: 0.19,
    dotColor: P[400], glowColor: P[300], lineColor: P[600],
  },
  speaking: {
    rotSpeed: 0.2, breathFreq: 0.4, breathAmp: 0.01, distortion: 0.008,
    speakAmt: 0.6, listenAmt: 0, pointSize: 5.5, glowStrength: 0.45, lineAlpha: 0.16,
    dotColor: P[600], glowColor: P[400], lineColor: P[700],
  },
  success: {
    rotSpeed: 0.1, breathFreq: 0.5, breathAmp: 0.01, distortion: 0,
    speakAmt: 0, listenAmt: 0, pointSize: 7, glowStrength: 0.7, lineAlpha: 0.25,
    dotColor: P[400], glowColor: P[300], lineColor: P[500],
  },
}

function cloneRP(s: RenderParams): RenderParams {
  return { ...s, dotColor: [...s.dotColor] as RGB, glowColor: [...s.glowColor] as RGB, lineColor: [...s.lineColor] as RGB }
}

const cur = cloneRP(STATES.idle)
const tgt = cloneRP(STATES.idle)

function lerpRP(dt: number) {
  const t = Math.min(dt * 4, 1)
  const numKeys: (keyof RenderParams)[] = ['rotSpeed','breathFreq','breathAmp','distortion','speakAmt','listenAmt','pointSize','glowStrength','lineAlpha']
  for (const k of numKeys) (cur[k] as number) += ((tgt[k] as number) - (cur[k] as number)) * t
  for (const k of ['dotColor', 'glowColor', 'lineColor'] as const)
    for (let i = 0; i < 3; i++) cur[k][i] += (tgt[k][i] - cur[k][i]) * t
}

function setTarget(state: string) {
  Object.assign(tgt, cloneRP(STATES[state] || STATES.idle))
}

// ── Matrix math (column-major) ──────────────────────────────────────────────
type M4 = Float32Array

function m4Identity(): M4 {
  const o = new Float32Array(16)
  o[0] = o[5] = o[10] = o[15] = 1
  return o
}

function m4Perspective(fov: number, aspect: number, near: number, far: number): M4 {
  const o = new Float32Array(16)
  const f = 1 / Math.tan(fov * 0.5)
  const ri = 1 / (near - far)
  o[0] = f / aspect; o[5] = f; o[10] = (near + far) * ri; o[11] = -1; o[14] = 2 * near * far * ri
  return o
}

function m4RotateY(rad: number): M4 {
  const o = m4Identity(), c = Math.cos(rad), s = Math.sin(rad)
  o[0] = c; o[2] = -s; o[8] = s; o[10] = c
  return o
}

function m4RotateX(rad: number): M4 {
  const o = m4Identity(), c = Math.cos(rad), s = Math.sin(rad)
  o[5] = c; o[6] = s; o[9] = -s; o[10] = c
  return o
}

function m4Translate(x: number, y: number, z: number): M4 {
  const o = m4Identity()
  o[12] = x; o[13] = y; o[14] = z
  return o
}

function m4Mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let v = 0
      for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k]
      o[c * 4 + r] = v
    }
  return o
}

// ── Sphere geometry ──────────────────────────────────────────────────────────
function createSphere(latBands: number, lonBands: number, radius: number) {
  const pos: number[] = [], sizes: number[] = [], lineIdx: number[] = []
  for (let lat = 0; lat <= latBands; lat++) {
    const theta = (lat / latBands) * Math.PI
    const st = Math.sin(theta), ct = Math.cos(theta)
    for (let lon = 0; lon <= lonBands; lon++) {
      const phi = (lon / lonBands) * Math.PI * 2
      pos.push(radius * st * Math.cos(phi), radius * ct, radius * st * Math.sin(phi))
      sizes.push(2 + st * 5)
      const cur = lat * (lonBands + 1) + lon
      if (lon < lonBands) lineIdx.push(cur, cur + 1)
      if (lat < latBands) lineIdx.push(cur, cur + (lonBands + 1))
    }
  }
  return {
    positions: new Float32Array(pos),
    sizes: new Float32Array(sizes),
    lineIndices: new Uint16Array(lineIdx),
    pointCount: pos.length / 3,
    lineIndexCount: lineIdx.length,
  }
}

// ── Shaders ──────────────────────────────────────────────────────────────────
const TRANSFORM_GLSL = `
float noise3(vec3 p, float t) {
  return sin(p.x * 2.7 + t * 0.8) * sin(p.y * 3.1 + t * 0.6) * sin(p.z * 1.9 + t * 1.1) * 0.5
       + sin(p.x * 1.3 + p.z * 2.4 + t * 0.4) * 0.25;
}
vec3 xform(vec3 pos, float t, float bf, float ba, float da, float sa, float la) {
  vec3 n = normalize(pos);
  float b = 1.0 + sin(t * bf) * ba;
  float nd = noise3(pos, t) * da;
  float sd = sin(pos.y * 4.0 + t * 4.5) * sin(pos.y * 2.0 - t * 2.8) * sa * 0.05;
  float ld = (sin(length(pos) * 10.0 - t * 4.0) * 0.5 + 0.5) * la * 0.04;
  return pos * b + n * (nd + sd + ld);
}
`

const DOT_VS = `
attribute vec3 aPos;
attribute float aSize;
uniform mat4 uMVP;
uniform float uTime, uBF, uBA, uDA, uSA, uLA, uPS, uPR;
uniform vec2 uMouse;
uniform float uMouseActive;
varying float vFacing;
varying float vMouseProx;
${TRANSFORM_GLSL}
void main() {
  vec3 p = xform(aPos, uTime, uBF, uBA, uDA, uSA, uLA);
  vec3 n = normalize(p);
  vec4 clipPos = uMVP * vec4(p, 1.0);
  vec2 ndc = clipPos.xy / clipPos.w;
  float mDist = length(ndc - uMouse);
  float mInfl = smoothstep(0.45, 0.0, mDist) * uMouseActive;
  vMouseProx = mInfl;
  vec2 pushDir = mDist > 0.001 ? normalize(ndc - uMouse) : vec2(0.0);
  clipPos.xy += pushDir * mInfl * 0.06 * clipPos.w;
  gl_Position = clipPos;
  gl_PointSize = max(aSize * uPS * uPR / gl_Position.w * (1.0 + mInfl * 0.8), 1.0);
  vFacing = dot(n, vec3(0.0, 0.0, 1.0));
}
`

const DOT_FS = `
precision highp float;
uniform vec3 uDotColor, uGlowColor;
uniform float uGlowStr;
varying float vFacing;
varying float vMouseProx;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float alpha = smoothstep(1.0, 0.15, d);
  float fa = mix(0.18, 1.0, smoothstep(-0.6, 0.4, vFacing));
  float rim = pow(1.0 - abs(vFacing), 3.0) * 0.25;
  vec3 color = mix(uDotColor * 0.3, uDotColor, smoothstep(-0.5, 0.5, vFacing));
  float glow = exp(-d * 2.5) * uGlowStr;
  color += uGlowColor * (glow + rim);
  color *= 1.0 - vMouseProx * 0.55;
  float mouseAlphaBoost = vMouseProx * 0.4;
  gl_FragColor = vec4(color, alpha * min(fa + mouseAlphaBoost, 1.0));
}
`

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uMVP;
uniform float uTime, uBF, uBA, uDA, uSA, uLA;
uniform vec2 uMouse;
uniform float uMouseActive;
varying float vFacing;
varying float vMouseProx;
${TRANSFORM_GLSL}
void main() {
  vec3 p = xform(aPos, uTime, uBF, uBA, uDA, uSA, uLA);
  vec3 n = normalize(p);
  vec4 clipPos = uMVP * vec4(p, 1.0);
  vec2 ndc = clipPos.xy / clipPos.w;
  float mDist = length(ndc - uMouse);
  float mInfl = smoothstep(0.45, 0.0, mDist) * uMouseActive;
  vMouseProx = mInfl;
  vec2 pushDir = mDist > 0.001 ? normalize(ndc - uMouse) : vec2(0.0);
  clipPos.xy += pushDir * mInfl * 0.06 * clipPos.w;
  gl_Position = clipPos;
  vFacing = dot(n, vec3(0.0, 0.0, 1.0));
}
`

const LINE_FS = `
precision highp float;
uniform vec3 uLineColor;
uniform float uLineAlpha;
varying float vFacing;
varying float vMouseProx;
void main() {
  float fa = mix(0.1, 1.0, smoothstep(-0.6, 0.3, vFacing));
  float a = fa * uLineAlpha + vMouseProx * 0.2;
  vec3 color = uLineColor * (1.0 - vMouseProx * 0.4);
  gl_FragColor = vec4(color, a);
}
`

// ── WebGL state ──────────────────────────────────────────────────────────────
let gl: WebGLRenderingContext | null = null
let dotProg: WebGLProgram | null = null
let lineProg: WebGLProgram | null = null
let posBuf: WebGLBuffer | null = null
let sizeBuf: WebGLBuffer | null = null
let lineIdxBuf: WebGLBuffer | null = null
let pointCount = 0
let lineIdxCount = 0
let raf = 0
let lastTime = 0
let rotY = 0

const mouseNDC: [number, number] = [99, 99]
let mouseActive = 0
let mouseActiveTarget = 0

function onMouseMove(e: MouseEvent) {
  const canvas = orbCanvas.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  mouseNDC[0] = ((e.clientX - rect.left) / rect.width) * 2 - 1
  mouseNDC[1] = -(((e.clientY - rect.top) / rect.height) * 2 - 1)
  mouseActiveTarget = 1
}

function onMouseLeave() {
  mouseActiveTarget = 0
  isOrbStageHovered.value = false
}

interface Locs {
  aPos: number; aSize?: number
  uMVP: WebGLUniformLocation | null; uTime: WebGLUniformLocation | null
  uBF: WebGLUniformLocation | null; uBA: WebGLUniformLocation | null
  uDA: WebGLUniformLocation | null; uSA: WebGLUniformLocation | null
  uLA: WebGLUniformLocation | null; uMouse: WebGLUniformLocation | null
  uMouseActive: WebGLUniformLocation | null
  uPS?: WebGLUniformLocation | null; uPR?: WebGLUniformLocation | null
  uDotColor?: WebGLUniformLocation | null; uGlowColor?: WebGLUniformLocation | null
  uGlowStr?: WebGLUniformLocation | null; uLineColor?: WebGLUniformLocation | null
  uLineAlpha?: WebGLUniformLocation | null
}

let dotLocs: Locs | null = null
let lineLocs: Locs | null = null

function compileShader(g: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = g.createShader(type)
  if (!s) return null
  g.shaderSource(s, src); g.compileShader(s)
  if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
    console.error('Shader compile error:', g.getShaderInfoLog(s)); g.deleteShader(s); return null
  }
  return s
}

function linkProgram(g: WebGLRenderingContext, vs: string, fs: string): WebGLProgram | null {
  const v = compileShader(g, g.VERTEX_SHADER, vs)
  const f = compileShader(g, g.FRAGMENT_SHADER, fs)
  if (!v || !f) return null
  const p = g.createProgram()
  if (!p) return null
  g.attachShader(p, v); g.attachShader(p, f); g.linkProgram(p)
  g.deleteShader(v); g.deleteShader(f)
  if (!g.getProgramParameter(p, g.LINK_STATUS)) {
    console.error('Program link error:', g.getProgramInfoLog(p)); g.deleteProgram(p); return null
  }
  return p
}

function getLocs(g: WebGLRenderingContext, prog: WebGLProgram, isDot: boolean): Locs {
  const base: Locs = {
    aPos: g.getAttribLocation(prog, 'aPos'),
    uMVP: g.getUniformLocation(prog, 'uMVP'),
    uTime: g.getUniformLocation(prog, 'uTime'),
    uBF: g.getUniformLocation(prog, 'uBF'),
    uBA: g.getUniformLocation(prog, 'uBA'),
    uDA: g.getUniformLocation(prog, 'uDA'),
    uSA: g.getUniformLocation(prog, 'uSA'),
    uLA: g.getUniformLocation(prog, 'uLA'),
    uMouse: g.getUniformLocation(prog, 'uMouse'),
    uMouseActive: g.getUniformLocation(prog, 'uMouseActive'),
  }
  if (isDot) {
    base.aSize = g.getAttribLocation(prog, 'aSize')
    base.uPS = g.getUniformLocation(prog, 'uPS')
    base.uPR = g.getUniformLocation(prog, 'uPR')
    base.uDotColor = g.getUniformLocation(prog, 'uDotColor')
    base.uGlowColor = g.getUniformLocation(prog, 'uGlowColor')
    base.uGlowStr = g.getUniformLocation(prog, 'uGlowStr')
  } else {
    base.uLineColor = g.getUniformLocation(prog, 'uLineColor')
    base.uLineAlpha = g.getUniformLocation(prog, 'uLineAlpha')
  }
  return base
}

function initWebGL() {
  const canvas = orbCanvas.value
  if (!canvas) return
  const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true })
  if (!g) { webglFailed.value = true; return }
  gl = g
  dotProg = linkProgram(g, DOT_VS, DOT_FS)
  lineProg = linkProgram(g, LINE_VS, LINE_FS)
  if (!dotProg || !lineProg) { webglFailed.value = true; return }
  dotLocs = getLocs(g, dotProg, true)
  lineLocs = getLocs(g, lineProg, false)
  const sphere = createSphere(22, 36, 1.0)
  pointCount = sphere.pointCount
  lineIdxCount = sphere.lineIndexCount
  posBuf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, posBuf); g.bufferData(g.ARRAY_BUFFER, sphere.positions, g.STATIC_DRAW)
  sizeBuf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, sizeBuf); g.bufferData(g.ARRAY_BUFFER, sphere.sizes, g.STATIC_DRAW)
  lineIdxBuf = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, lineIdxBuf); g.bufferData(g.ELEMENT_ARRAY_BUFFER, sphere.lineIndices, g.STATIC_DRAW)
  g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.clearColor(0, 0, 0, 0)
  lastTime = performance.now() * 0.001
  raf = requestAnimationFrame(render)
}

function resizeCanvas() {
  const canvas = orbCanvas.value
  if (!canvas || !gl) return
  const dpr = window.devicePixelRatio || 1
  const rect = canvas.getBoundingClientRect()
  const w = Math.floor(rect.width * dpr), h = Math.floor(rect.height * dpr)
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
}

function setSharedUniforms(g: WebGLRenderingContext, locs: Locs, mvp: M4, time: number) {
  g.uniformMatrix4fv(locs.uMVP, false, mvp)
  g.uniform1f(locs.uTime, time)
  g.uniform1f(locs.uBF, cur.breathFreq); g.uniform1f(locs.uBA, cur.breathAmp)
  g.uniform1f(locs.uDA, cur.distortion); g.uniform1f(locs.uSA, cur.speakAmt); g.uniform1f(locs.uLA, cur.listenAmt)
  g.uniform2fv(locs.uMouse, mouseNDC); g.uniform1f(locs.uMouseActive, mouseActive)
}

function render() {
  if (!gl || !dotProg || !lineProg || !dotLocs || !lineLocs) return
  const now = performance.now() * 0.001
  const dt = Math.min(now - lastTime, 0.1)
  lastTime = now
  lerpRP(dt)
  rotY += cur.rotSpeed * dt
  mouseActive += (mouseActiveTarget - mouseActive) * Math.min(dt * 6, 1)
  resizeCanvas()
  const proj = m4Perspective(Math.PI / 4.5, 1.0, 0.1, 10.0)
  const view = m4Translate(0, 0, -3.0)
  const model = m4Mul(m4RotateY(rotY), m4RotateX(-0.25))
  const mvp = m4Mul(proj, m4Mul(view, model))
  const g = gl
  g.clear(g.COLOR_BUFFER_BIT)
  // Draw grid lines
  g.useProgram(lineProg)
  setSharedUniforms(g, lineLocs, mvp, now)
  g.uniform3fv(lineLocs.uLineColor!, cur.lineColor); g.uniform1f(lineLocs.uLineAlpha!, cur.lineAlpha)
  g.bindBuffer(g.ARRAY_BUFFER, posBuf); g.enableVertexAttribArray(lineLocs.aPos); g.vertexAttribPointer(lineLocs.aPos, 3, g.FLOAT, false, 0, 0)
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, lineIdxBuf); g.drawElements(g.LINES, lineIdxCount, g.UNSIGNED_SHORT, 0)
  g.disableVertexAttribArray(lineLocs.aPos)
  // Draw dots
  g.useProgram(dotProg)
  setSharedUniforms(g, dotLocs, mvp, now)
  g.uniform1f(dotLocs.uPS!, cur.pointSize); g.uniform1f(dotLocs.uPR!, window.devicePixelRatio || 1)
  g.uniform3fv(dotLocs.uDotColor!, cur.dotColor); g.uniform3fv(dotLocs.uGlowColor!, cur.glowColor); g.uniform1f(dotLocs.uGlowStr!, cur.glowStrength)
  g.bindBuffer(g.ARRAY_BUFFER, posBuf); g.enableVertexAttribArray(dotLocs.aPos); g.vertexAttribPointer(dotLocs.aPos, 3, g.FLOAT, false, 0, 0)
  g.bindBuffer(g.ARRAY_BUFFER, sizeBuf); g.enableVertexAttribArray(dotLocs.aSize!); g.vertexAttribPointer(dotLocs.aSize!, 1, g.FLOAT, false, 0, 0)
  g.drawArrays(g.POINTS, 0, pointCount)
  g.disableVertexAttribArray(dotLocs.aPos); g.disableVertexAttribArray(dotLocs.aSize!)
  raf = requestAnimationFrame(render)
}

function disposeWebGL() {
  if (raf) cancelAnimationFrame(raf)
  if (gl) {
    if (posBuf)    gl.deleteBuffer(posBuf)
    if (sizeBuf)   gl.deleteBuffer(sizeBuf)
    if (lineIdxBuf) gl.deleteBuffer(lineIdxBuf)
    if (dotProg)   gl.deleteProgram(dotProg)
    if (lineProg)  gl.deleteProgram(lineProg)
  }
  gl = null; dotProg = null; lineProg = null; posBuf = null; sizeBuf = null; lineIdxBuf = null
}

// ── Lifecycle ────────────────────────────────────────────────────────────────
onMounted(() => {
  hintVisibilityTimeout = setTimeout(() => { hintVisibilityTimeout = null; hintVisible.value = true }, 4000)
  idleHintInterval = setInterval(() => {
    if (props.state === 'idle' && !postCallGreeting.value) {
      idleHintIndex.value = (idleHintIndex.value + 1) % idleHintLines.value.length
      hintAnimationKey.value += 1
    }
  }, 7000)
  initWebGL()
})

watch(() => props.state, (newState, oldState) => {
  hintAnimationKey.value += 1
  if (newState === 'idle' && oldState === 'speaking') showPostCallGreeting()
})

watch(visualState, s => setTarget(s), { immediate: true })

onBeforeUnmount(() => {
  if (postCallTimeout)      { clearTimeout(postCallTimeout);      postCallTimeout = null }
  if (hintVisibilityTimeout){ clearTimeout(hintVisibilityTimeout); hintVisibilityTimeout = null }
  if (idleHintInterval)     { clearInterval(idleHintInterval);    idleHintInterval = null }
  disposeWebGL()
})
</script>

<style scoped>
  /* ───── Widget ───── */
  .voice-orb-widget {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    padding: 0;
    user-select: none;
    flex-shrink: 0;
    position: relative;
  }

  /* ───── Stage ───── */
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

  .orb-stage:hover .orb-canvas {
    transform: translate(-50%, -50%) scale(1.07);
  }
  .orb-stage:active .orb-canvas {
    transform: translate(-50%, -50%) scale(0.97) !important;
    filter: brightness(0.95);
  }

  /* ───── WebGL Canvas ───── */
  .orb-canvas {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 370px;
    height: 370px;
    z-index: 2;
    pointer-events: none;
    transition: filter 0.2s ease, transform 0.3s ease;
  }

  .orb-fallback {
    position: absolute;
    width: 255px;
    height: 255px;
    border-radius: 50%;
    background: conic-gradient(from 0deg, #3e1c96, #7a5af8, #bdb4fe, #d9d6fe, #bdb4fe, #7a5af8, #3e1c96);
    filter: blur(8px);
    z-index: 2;
    animation: rotateEnergy 10s linear infinite;
  }

  /* ───── Ambient glow halo ───── */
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
    opacity: 1;
    transform: scale(1);
  }
  .is-idle .orb-stage:hover .orb-glow {
    background: radial-gradient(circle, rgba(122, 90, 248, 0.3) 0%, rgba(122, 90, 248, 0.12) 45%, transparent 70%);
    transform: scale(1.05);
  }
  .is-listening .orb-glow {
    background: radial-gradient(circle, rgba(155, 138, 251, 0.16) 0%, rgba(155, 138, 251, 0.05) 45%, transparent 70%);
    opacity: 1;
    transform: scale(1);
  }
  .is-speaking .orb-glow {
    background: radial-gradient(circle, rgba(105, 56, 239, 0.24) 0%, rgba(105, 56, 239, 0.08) 45%, transparent 70%);
    opacity: 1;
    transform: scale(1);
  }
  .is-connecting .orb-glow {
    background: radial-gradient(circle, rgba(122, 90, 248, 0.2) 0%, transparent 65%);
    opacity: 1;
    transform: scale(1);
    animation: glowPulse 1.4s ease-in-out infinite;
  }
  .is-success .orb-glow {
    background: radial-gradient(circle, rgba(155, 138, 251, 0.28) 0%, rgba(155, 138, 251, 0.1) 45%, transparent 70%);
    opacity: 1;
    transform: scale(1.1);
  }

  /* ───── Try Me Badge ───── */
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
    background: rgba(255, 255, 255, 1);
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
    font-size: 13px;
    font-weight: 600;
    color: #6938ef;
    letter-spacing: 0.01em;
  }
  .try-me-icon {
    color: #6938ef;
  }

  /* ───── Shadow beneath orb ───── */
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
    background: #7a5af8;
    width: 265px;
    height: 75px;
    opacity: 0.6;
    filter: blur(24px);
    animation: shadowPulse 3s ease-in-out infinite;
  }
  .is-listening .orb-shadow {
    background: #9b8afb;
    opacity: 0.4;
    animation: shadowPulse 3s ease-in-out infinite;
  }
  .is-speaking .orb-shadow {
    background: #6938ef;
    opacity: 0.5;
    animation: shadowPulse 1.6s ease-in-out infinite;
  }
  .is-connecting .orb-shadow {
    background: #7a5af8;
    opacity: 0.5;
    animation: shadowPulse 1.2s ease-in-out infinite;
  }
  .is-success .orb-shadow {
    background: #9b8afb;
    width: 265px;
    height: 75px;
    opacity: 0.6;
    filter: blur(28px);
    animation: shadowPulse 3s ease-in-out infinite;
  }

  /* ───── Ripple rings ───── */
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
    border-color: rgba(122, 90, 248, 0.4);
    animation: breatheRing 1.3s ease-in-out infinite;
  }
  .is-listening .orb-ring {
    border-color: rgba(155, 138, 251, 0.15);
    animation: expandRing 2.8s ease-out infinite;
  }
  .is-speaking .orb-ring {
    border-color: rgba(105, 56, 239, 0.25);
    animation: expandRing 1.6s ease-out infinite;
  }
  .is-connecting .orb-ring {
    border-color: rgba(122, 90, 248, 0.3);
    animation: expandRing 1.4s ease-out infinite;
  }
  .is-success .orb-ring {
    border-color: rgba(155, 138, 251, 0.4);
    animation: breatheRing 2s ease-in-out infinite;
  }

  /* ───── Overlay (centered on sphere) ───── */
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

  /* ───── Hover zone ───── */
  .orb-hover-zone {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 285px;
    height: 285px;
    margin-left: -142px;
    margin-top: -142px;
    border-radius: 50%;
    z-index: 4;
    pointer-events: auto;
  }

  /* ───── Center icon ───── */
  .orb-icon {
    position: absolute;
    z-index: 5;
    width: 80px;
    height: 80px;
    display: flex;
    align-items: center;
    justify-content: center;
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
  .orb-icon__mic,
  .orb-icon__wave {
    position: absolute;
    transition: opacity 0.35s ease, transform 0.35s ease;
  }
  .orb-icon__wave {
    opacity: 0;
    transform: scale(0.7);
  }
  .is-listening .orb-icon__mic  { opacity: 0; transform: scale(0.7); }
  .is-listening .orb-icon__wave { opacity: 1; transform: scale(1); }
  .is-speaking .orb-icon {
    opacity: 0;
    pointer-events: none;
  }
  .is-connecting .orb-icon__mic {
    opacity: 0.5;
    animation: connectingMicPulse 1.5s ease-in-out infinite;
  }
  .is-success .orb-icon__mic,
  .is-success .orb-icon__wave {
    opacity: 0;
    transform: scale(0.5);
    pointer-events: none;
  }

  /* ───── Success checkmark ───── */
  .orb-success-icon {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 5;
    color: #fff;
    opacity: 0;
    transform: scale(0.5);
    transition: opacity 0.4s ease, transform 0.4s ease;
    pointer-events: none;
  }
  .is-success .orb-success-icon {
    opacity: 1;
    transform: scale(1);
  }

  /* ───── Listening: concentric pulse rings ───── */
  .orb-listen-pulses {
    position: absolute;
    inset: 0;
    z-index: 4;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.4s ease;
  }
  .is-listening .orb-listen-pulses { opacity: 1; }

  .orb-listen-ring {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 40px;
    height: 40px;
    margin: -20px 0 0 -20px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.3);
    animation: listenRipple 2.8s ease-out infinite;
    opacity: 0;
  }

  /* ───── Speaking: waveform bars ───── */
  .orb-bars {
    position: absolute;
    bottom: 50%;
    left: 50%;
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
    width: 6px;
    height: 8px;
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

  /* ───── Hint text ───── */
  .orb-hint-inner {
    position: absolute;
    top: calc(50% + 60px);
    bottom: auto;
    left: 50%;
    transform: translateX(-50%);
    text-align: center;
    font-size: 15px;
    font-weight: 600;
    font-style: italic;
    letter-spacing: 0.06em;
    margin: 0;
    pointer-events: none;
    z-index: 5;
    min-height: 1.4em;
    white-space: nowrap;
    color: #fff;
    padding: 8px 24px;
    background: linear-gradient(135deg, #5925dc 0%, #6938ef 40%, #3e1c96 70%, #5925dc 100%);
    background-size: 200% 100%;
    animation: hintGradientShift 3s ease-in-out infinite;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    border-radius: 24px;
    overflow: hidden;
    box-shadow: 0 0 16px rgba(89, 37, 220, 0.6), 0 0 40px rgba(62, 28, 150, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
    opacity: 0;
    transition: opacity 0.5s ease;
  }
  .orb-hint-inner.hint-visible { opacity: 1; }

  .orb-hint-inner::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 24px;
    padding: 1.5px;
    background: linear-gradient(90deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.6) 25%, rgba(189,180,254,0.9) 50%, rgba(255,255,255,0.6) 75%, rgba(255,255,255,0.1) 100%);
    background-size: 300% 100%;
    animation: shimmerBorder 2.4s linear infinite;
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
  .orb-hint-inner::after {
    content: '';
    position: absolute;
    top: 0;
    left: -100%;
    width: 60%;
    height: 100%;
    background: linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.08) 35%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0.08) 65%, transparent 80%);
    animation: shimmerSweep 2.8s ease-in-out infinite;
    pointer-events: none;
    border-radius: 24px;
  }

  .voice-orb-widget--hide-active-hint.is-listening .orb-hint-inner,
  .voice-orb-widget--hide-active-hint.is-speaking .orb-hint-inner,
  .voice-orb-widget--hide-active-hint.is-connecting .orb-hint-inner {
    opacity: 0 !important;
    pointer-events: none;
    visibility: hidden;
  }

  .orb-hint-inner.orb-hint-postcall {
    font-size: 11px;
    font-weight: 500;
    font-style: normal;
    letter-spacing: 0.12em;
    line-height: 1.35;
    text-transform: uppercase;
    white-space: normal;
    animation: hintLineFadeIn 0.35s ease-out forwards;
  }
  .orb-hint-inner.orb-hint-postcall .hint-line { display: block; }
  .orb-hint-inner.orb-hint-postcall .hint-line-1 { font-size: 1em; letter-spacing: 0.14em; opacity: 0.92; }
  .orb-hint-inner.orb-hint-postcall .hint-line-2 { margin-top: 6px; font-size: 1.18em; font-weight: 600; letter-spacing: 0.06em; text-transform: none; }

  .hint-word {
    display: inline;
    color: rgba(255, 255, 255, 0);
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

  /* ═══ Hover states ═══ */
  .is-idle .orb-stage:hover .orb-canvas {
    filter: brightness(1.25) drop-shadow(0 0 40px rgba(122, 90, 248, 0.35));
    transform: translate(-50%, -50%) scale(1.07);
  }
  .is-idle .orb-stage:hover .orb-shadow {
    width: 285px;
    height: 80px;
    opacity: 0.75;
    filter: blur(36px);
    animation: shadowPulse 0.8s ease-in-out infinite !important;
  }
  .orb-stage:hover .try-me-badge {
    animation: floatBadgeHover 0.65s ease-in-out infinite !important;
    box-shadow: 0 8px 36px rgba(122, 90, 248, 0.65), 0 2px 8px rgba(0, 0, 0, 0.1);
  }
  .is-listening .orb-stage:active .orb-canvas,
  .is-speaking .orb-stage:active .orb-canvas {
    transform: translate(-50%, -50%) scale(0.95) !important;
    transition: transform 0.08s ease;
  }

  /* ═══ Keyframes ═══ */
  @keyframes glowPulse {
    0%, 100% { opacity: 0.8; transform: scale(1); }
    50%       { opacity: 1;   transform: scale(1.08); }
  }
  @keyframes shadowPulse {
    0%, 100% { transform: scale(1);   opacity: 0.3; }
    50%       { transform: scale(1.1); opacity: 0.45; }
  }
  @keyframes breatheRing {
    0%, 100% { transform: scale(1);   opacity: 0.1; }
    50%       { transform: scale(1.1); opacity: 0.25; }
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
    0%   { width: 40px;  height: 40px;  margin: -20px 0 0 -20px;   opacity: 0.35; border-color: rgba(255,255,255,0.3); }
    100% { width: 220px; height: 220px; margin: -110px 0 0 -110px; opacity: 0;    border-color: rgba(189,180,254,0.08); }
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
  @keyframes rotateEnergy {
    to { transform: rotate(360deg); }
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
    0%          { left: -100%; }
    60%, 100%   { left: 120%; }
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
