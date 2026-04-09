import type { Meta, StoryObj } from '@storybook/vue3'
import { ref } from 'vue'
import VoiceOrbLottieGlowRings, { type OrbState } from '../src/components/VoiceOrbLottieGlowRings.vue'

const ORB_STATES: OrbState[] = ['idle', 'connecting', 'listening', 'speaking', 'processing', 'success']

const meta: Meta<typeof VoiceOrbLottieGlowRings> = {
  title: 'Voice Orb / Variants / 06 · Glow Rings',
  component: VoiceOrbLottieGlowRings,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    backgrounds: {
      default: 'dark',
      values: [
        { name: 'dark',  value: '#0d0a1a' },
        { name: 'light', value: '#f5f3ff' },
      ],
    },
    docs: {
      description: {
        component:
          'Lottie-powered Voice Orb variant — Glow Rings. Features six concentric ellipse layers with radial gradient fills that pulse outward at 30fps. Gradients transition from a white glowing centre through purple-400 to purple-600 at the outer rim. Originally red/pink; all colours replaced at the JSON level with the Highrise purple palette.',
      },
    },
  },
  argTypes: {
    businessName:   { control: 'text',    description: 'Business or agent name shown in badge and hints' },
    state: {
      control: 'select',
      options: ORB_STATES,
      description: 'Current orb state — drives Lottie speed, filters, and overlays',
    },
    tryMeBadge:    { control: 'boolean', description: 'Show/hide the Try Me star badge' },
    statusPill:    { control: 'select',  options: ['always', 'idle-only', 'hidden'], description: 'Hint text visibility' },
    showCenterIcon:{ control: 'boolean', description: 'Show mic / waveform icon in centre' },
    showAgentName: { control: 'boolean', description: 'Include name in badge and hints' },
    onInteraction: { action: 'interaction' },
  },
}
export default meta

type Story = StoryObj<typeof VoiceOrbLottieGlowRings>

// ─── Individual state stories ─────────────────────────────────────────────────

export const Idle: Story = {
  args: { businessName: "Mitul's Escape", state: 'idle' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

export const Connecting: Story = {
  args: { businessName: "Mitul's Escape", state: 'connecting' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

export const Listening: Story = {
  args: { businessName: "Mitul's Escape", state: 'listening' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

export const Speaking: Story = {
  args: { businessName: "Mitul's Escape", state: 'speaking' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

export const Processing: Story = {
  args: { businessName: "Mitul's Escape", state: 'processing' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

export const Success: Story = {
  args: { businessName: "Mitul's Escape", state: 'success' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}

// ─── All States grid ──────────────────────────────────────────────────────────

export const AllStates: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { states: ORB_STATES } },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:40px;justify-content:center;padding:32px;">
        <div
          v-for="state in states"
          :key="state"
          style="display:flex;flex-direction:column;align-items:center;gap:10px;"
        >
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#7c5cbf;">
            {{ state }}
          </span>
          <VoiceOrbLottieGlowRings business-name="Mitul's Escape" :state="state" />
        </div>
      </div>
    `,
  }),
}

// ─── Interactive walkthrough ──────────────────────────────────────────────────

export const Interactive: Story = {
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story:
          'Click the orb to walk through all states in sequence. Demonstrates the full interaction flow: idle → connecting → listening → speaking → processing → success → idle.',
      },
    },
  },
  render: () => ({
    components: { VoiceOrbLottieGlowRings },
    setup() {
      const FLOW: OrbState[] = ['idle', 'connecting', 'listening', 'speaking', 'processing', 'success']
      const currentState = ref<OrbState>('idle')
      const stateIndex   = ref(0)
      let timer: ReturnType<typeof setTimeout> | null = null

      function advance() {
        if (timer) clearTimeout(timer)
        stateIndex.value = (stateIndex.value + 1) % FLOW.length
        currentState.value = FLOW[stateIndex.value]

        if (currentState.value !== 'idle' && currentState.value !== 'success') {
          timer = setTimeout(advance, 2500)
        } else if (currentState.value === 'success') {
          timer = setTimeout(() => {
            stateIndex.value = 0
            currentState.value = 'idle'
          }, 3000)
        }
      }

      return { currentState, advance }
    },
    template: `
      <div style="display:flex;flex-direction:column;align-items:center;gap:24px;padding:32px;">
        <p style="margin:0;font-size:12px;font-weight:600;color:#7c5cbf;text-transform:uppercase;letter-spacing:0.08em;">
          Click the orb to start
        </p>
        <VoiceOrbLottieGlowRings
          business-name="Mitul's Escape"
          :state="currentState"
          @interaction="advance"
        />
        <p style="margin:0;font-size:13px;color:#4a3870;">
          State: <strong style="color:#c4b0ff;">{{ currentState }}</strong>
        </p>
      </div>
    `,
  }),
}

// ─── Default (no business name) ───────────────────────────────────────────────

export const DefaultNoName: Story = {
  args: { businessName: '', state: 'idle' },
  render: (args) => ({
    components: { VoiceOrbLottieGlowRings },
    setup() { return { args } },
    template: `<VoiceOrbLottieGlowRings v-bind="args" @interaction="args.onInteraction" />`,
  }),
}
