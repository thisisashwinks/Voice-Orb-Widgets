import type { Meta, StoryObj } from '@storybook/vue3'
import { ref } from 'vue'
import VoiceOrb, { type OrbState } from '../src/components/VoiceOrb.vue'

const ORB_STATES: OrbState[] = ['idle', 'connecting', 'listening', 'speaking', 'processing', 'success']

const meta: Meta<typeof VoiceOrb> = {
  title: 'Voice Orb / Original',
  component: VoiceOrb,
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
          'The original Voice Orb — custom WebGL sphere with GLSL shaders. No Three.js. Dots and wireframe lines morph per state via smooth uniform interpolation. Mouse proximity pushes dots in real time.',
      },
    },
  },
  argTypes: {
    businessName:   { control: 'text',    description: 'Business or agent name shown in badge and hints' },
    state:          { control: 'select',  options: ORB_STATES, description: 'Current orb state' },
    tryMeBadge:     { control: 'boolean', description: 'Show/hide the Try Me star badge' },
    statusPill:     { control: 'select',  options: ['always', 'idle-only', 'hidden'], description: 'Hint text visibility' },
    showCenterIcon: { control: 'boolean', description: 'Show mic / waveform icon in centre' },
    showAgentName:  { control: 'boolean', description: 'Include name in badge and hints' },
    onInteraction:  { action: 'interaction' },
  },
}
export default meta

type Story = StoryObj<typeof VoiceOrb>

const render = (args: typeof meta['args']) => ({
  components: { VoiceOrb },
  setup() { return { args } },
  template: `<VoiceOrb v-bind="args" @interaction="args.onInteraction" />`,
})

export const Idle: Story = {
  args: { businessName: "Mitul's Escape", state: 'idle' },
  render,
}

export const Connecting: Story = {
  args: { businessName: "Mitul's Escape", state: 'connecting' },
  render,
}

export const Listening: Story = {
  args: { businessName: "Mitul's Escape", state: 'listening' },
  render,
}

export const Speaking: Story = {
  args: { businessName: "Mitul's Escape", state: 'speaking' },
  render,
}

export const Processing: Story = {
  args: { businessName: "Mitul's Escape", state: 'processing' },
  render,
}

export const Success: Story = {
  args: { businessName: "Mitul's Escape", state: 'success' },
  render,
}

export const AllStates: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    components: { VoiceOrb },
    setup() { return { states: ORB_STATES } },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:0;justify-content:center;padding:32px;background:#0d0a1a;border-radius:16px;">
        <div v-for="state in states" :key="state" style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#7c5cbf;">{{ state }}</span>
          <VoiceOrb business-name="Mitul's Escape" :state="state" />
        </div>
      </div>
    `,
  }),
}

export const Interactive: Story = {
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: 'Click the orb to walk through all states. Auto-advances through active states, returns to idle after success.',
      },
    },
  },
  render: () => ({
    components: { VoiceOrb },
    setup() {
      const FLOW: OrbState[] = ['idle', 'connecting', 'listening', 'speaking', 'processing', 'success']
      const currentState = ref<OrbState>('idle')
      const idx = ref(0)
      let timer: ReturnType<typeof setTimeout> | null = null

      function advance() {
        if (timer) clearTimeout(timer)
        idx.value = (idx.value + 1) % FLOW.length
        currentState.value = FLOW[idx.value]
        if (currentState.value !== 'idle' && currentState.value !== 'success')
          timer = setTimeout(advance, 2500)
        else if (currentState.value === 'success')
          timer = setTimeout(() => { idx.value = 0; currentState.value = 'idle' }, 3000)
      }

      return { currentState, advance }
    },
    template: `
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:48px 32px;background:#0d0a1a;border-radius:16px;">
        <p style="margin:0;font-size:11px;font-weight:700;color:#7c5cbf;text-transform:uppercase;letter-spacing:0.1em;">Click the orb to start</p>
        <VoiceOrb business-name="Mitul's Escape" :state="currentState" @interaction="advance" />
        <p style="margin:0;font-size:12px;color:#4a3870;">State: <strong style="color:#c4b0ff;">{{ currentState }}</strong></p>
      </div>
    `,
  }),
}

export const DefaultNoName: Story = {
  args: { businessName: '', state: 'idle' },
  render,
}
