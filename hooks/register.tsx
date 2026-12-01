import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, ThemeSound } from 'claude-code'

import { makeColors } from './make-colors.js'
import { buildEverest } from './everest-scene'

const level = atom({ plugin: 'mount-everest', key: 'level' } as const, 0)
const usage = atom({ plugin: 'mount-everest', key: 'usage' } as const, 0)
const week = atom({ plugin: 'mount-everest', key: 'week' } as const, 0)
const resets = atom({ plugin: 'mount-everest', key: 'resets' } as const, '')
const hourForce = atom({ plugin: 'mount-everest', key: 'hourForce' } as const, -1)
const scheme = atom({ plugin: 'mount-everest', key: 'scheme' } as const, 0)
const alerts = atom({ plugin: 'mount-everest', key: 'alerts' } as const, '')
const snowForce = atom({ plugin: 'mount-everest', key: 'snowForce' } as const, -1)
// 0 off, 1 low, 2 medium, 3 high
const soundLevel = atom({ plugin: 'mount-everest', key: 'soundLevel' } as const, 2)
const clock = atom({ plugin: 'mount-everest', key: 'hour' } as const, 12)

function until(iso: string): string {
  const ms = Date.parse(iso) - Date.now()

  if (!iso || Number.isNaN(ms) || ms <= 0) {
    return ''
  }
  const m = Math.round(ms / 60000)

  return m >= 60 ? ` · resets ${Math.floor(m / 60)}h${m % 60}m` : ` · resets ${m}m`
}

const colors = makeColors({
  label: 'Everest',
  roles: { accent: '#2b6cb0', danger: '#c4382b', success: '#2f8a57', warning: '#b57a14', pro: '#6a58a8' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e8eef5',
        'surface-1': '#f1f5fa',
        'surface-2': '#f9fbfe',
        'text-primary': '#122033',
        'text-secondary': '#34475e',
        'text-muted': '#50647c',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a131f',
        'surface-1': '#0f1b2b',
        'surface-2': '#142339',
        'surface-3': '#142339',
        'text-primary': '#e8eff8',
        'text-secondary': '#b8c8dc',
        'text-muted': '#93a8c2',
      },
    },
  },
}).theme

// Dark colours from late dusk to early dawn, light colours in between.
function isNight(hour: number): number {
  return hour < 6.5 || hour >= 18.5 ? 1 : 0
}

// Sound (played only after the speaker button is pressed): quiet, sparse, never a chime.
function soundFor(): ThemeSound {
  const notes = ['D5', 'F#5', 'A5', 'C#6', 'E6']
  const done = ['D5', 'A5', 'E6']

  return {
    cues: {
      send: { layers: [{ wave: 'bell', notes: [notes[2] ?? 'E5'], gain: 0.12, release: 0.25 }] },
      done: { layers: [{ wave: 'bell', notes: done, step: 0.1, gain: 0.16, release: 0.5 }], reverb: 0.2 },
      ask: { layers: [{ wave: 'bell', notes: [notes[3] ?? 'G5', notes[4] ?? 'A5'], step: 0.12, gain: 0.14, release: 0.35 }] },
      error: { layers: [{ wave: 'sine', notes: ['C3'], gain: 0.2, release: 0.6 }] },
      compact: { layers: [{ wave: 'pink', gain: 0.15, filter: { type: 'lowpass', hz: 3000, to: 400 }, attack: 0.05, release: 0.7 }] },
      tool: { layers: [{ wave: 'crackle', gain: 0.05, attack: 0.002, release: 0.04 }] },
      click: { layers: [{ wave: 'bell', notes, gain: 0.15, release: 0.6 }], reverb: 0.3 },
    },
  }
}

function lookFor(dark: number): ThemeSetArgs {
  const tint = dark === 1 ? '#08111d' : '#6f86ab'
  const bubble = dark === 1 ? '#1a2b44' : '#c3d2e8'
  const reply = dark === 1 ? '#0c1726ea' : '#d3deeeee'
  const rowFill = dark === 1 ? '#0f2233e6' : '#cbd8eae6'

  return {
    colors,
    backdrop: { scene: 'everest', glass: { blur: 0, tint, opacity: dark === 1 ? 0.34 : 0.22 } },
    overrideColorScheme: dark === 1 ? 'dark' : 'light',
    sound: soundFor(),
    style: {
      UserMessage: { backgroundColor: bubble, radius: 18, paddingX: 16, paddingY: 10, shadow: { y: 2, blur: 10, color: '#0003' } },
      AssistantMessage: { backgroundColor: reply, radius: 14, paddingX: 16, paddingY: 10, shadow: { y: 2, blur: 10, color: '#0002' } },
      ToolUse: { backgroundColor: rowFill, radius: 8, paddingX: 8 },
    },
  }
}

// Sound and style are extras: if a build refuses them, the theme still sets without, and the
// reason is shown once so it can be fixed. (The ambience is the file loop below, not the theme.)
async function applyLook($: EngineInterface, dark: number): Promise<void> {
  try {
    await $.theme.set(lookFor(dark))

    return
  } catch (err) {
    $.ui.toast(`Everest sound refused: ${String((err as Error)?.message ?? err).slice(0, 160)}`)
  }
  const { sound: _sound, ...look } = lookFor(dark)

  try {
    await $.theme.set(look)
  } catch {
    const { style: _style, ...bare } = look
    await $.theme.set(bare)
  }
}

// The ambience is a real audio file played by the engine, so it keeps going when the window is
// in the background (the theme's own ambience pauses there). One loop at a time.
let loop: AbortController | undefined

const GAIN = [0, 0.3, 0.8, 1.8] as const

async function startSound($: EngineInterface, lvl: number): Promise<void> {
  if (lvl <= 0) {
    stopSound()

    return
  }
  loop?.abort()
  const mine = new AbortController()
  loop = mine

  try {
    await $.audio.play({ asset: 'sounds/everest.wav' }, { shouldLoop: true, gain: GAIN[Math.min(3, lvl)] ?? 0.8, signal: mine.signal })
  } catch (err) {
    if (loop === mine) {
      loop = undefined
    }
    $.ui.toast(`Everest sound could not play: ${String((err as Error)?.message ?? err).slice(0, 120)}`)
  }
}

function stopSound(): void {
  loop?.abort()
  loop = undefined
}

// One toast per threshold crossing; the mark is cleared once usage falls well below it.
async function alertOnce($: EngineInterface, sent: string, key: string, value: number, limit: number, text: string): Promise<string> {
  if (value >= limit && !sent.includes(key)) {
    $.ui.toast(text)

    return `${sent}${key},`
  }

  return value < limit - 10 ? sent.replace(`${key},`, '') : sent
}

type Limit = { kind: string; percentUsed: number; resetsAt?: string }

async function apply($: EngineInterface, ctxPct: number, limits: readonly Limit[]): Promise<void> {
  const five = limits.find(r => r.kind === 'five_hour')
  const seven = limits.find(r => r.kind === 'seven_day')

  const sf = await read($, snowForce)
  await update($, level, () => (sf >= 0 ? sf : Math.round(ctxPct)))
  await update($, usage, () => Math.round(five?.percentUsed ?? 0))
  await update($, week, () => Math.round(seven?.percentUsed ?? 0))
  await update($, resets, () => five?.resetsAt ?? '')

  let sent = await read($, alerts)
  sent = await alertOnce($, sent, 'u80', five?.percentUsed ?? 0, 80, 'Storm warning: 5-hour usage is at 80%')
  sent = await alertOnce($, sent, 'u95', five?.percentUsed ?? 0, 95, 'Whiteout: 5-hour usage is almost full')
  sent = await alertOnce($, sent, 'c85', ctxPct, 85, 'Context is 85% full: consider /compact')
  sent = await alertOnce($, sent, 'w90', seven?.percentUsed ?? 0, 90, 'Weekly usage is at 90%')
  await update($, alerts, () => sent)
}

// The scene is always Everest; the hour of day sets the light and the colour scheme.
async function syncClock($: EngineInterface): Promise<void> {
  const d = new Date(await $.clock.now())
  const hf = await read($, hourForce)
  const hour = hf >= 0 ? hf : d.getHours() + d.getMinutes() / 60
  const dark = isNight(hour)
  const prevDark = await read($, scheme)

  await update($, clock, () => hour)

  if (dark !== prevDark) {
    await update($, scheme, () => dark)
    await applyLook($, dark)
  }
}

async function tick($: EngineInterface): Promise<void> {
  await syncClock($)
  $.clock.after(60000, () => tick($))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const d = new Date(await $.clock.now())
    const hour = d.getHours() + d.getMinutes() / 60
    await update($, clock, () => hour)
    await update($, scheme, () => isNight(hour))
    await applyLook($, isNight(hour))
    await $.command.register({ name: 'scene', description: 'Preview a time of day: /scene 6, /scene 18 or /scene auto' })

    await $.command.register({ name: 'snow', description: 'Preview snowfall: /snow 99 (context %), /snow auto' })

    await $.command.register({ name: 'sound', description: 'Mountain ambience volume: /sound off, low, medium or high' })

    void startSound($, await read($, soundLevel))

    $.clock.after(60000, () => tick($))

    try {
      const u = await $.session.usage()
      await apply($, u.context.percent ?? 0, u.rateLimits)
    } catch {
      // No reading yet: the first response will bring one.
    }

    return next(e)
  })

  on('command.run', { command: 'scene' }, async ($, e, next) => {
    const word = e.args.trim().toLowerCase().split(/\s+/).pop() ?? ''
    const hr = Number(word)

    if (word === 'auto' || word === '') {
      await update($, hourForce, () => -1)
      await syncClock($)

      return { text: 'The light follows your clock again.' }
    }

    if (!Number.isFinite(hr) || hr < 0 || hr >= 24) {
      return { text: 'Usage: /scene <hour 0-23> previews that time of day (6 sunrise, 12 noon, 18 sunset, 22 night); /scene auto follows your clock' }
    }
    await update($, hourForce, () => hr)
    await syncClock($)

    return { text: `Showing ${hr}:00 until you run /scene auto.` }
  })

  on('command.run', { command: 'sound' }, async ($, e, next) => {
    const word = e.args.trim().toLowerCase()
    const pick = { off: 0, low: 1, medium: 2, med: 2, on: 2, high: 3 }[word as 'off']

    if (pick === undefined) {
      return { text: 'Usage: /sound off | low | medium | high (or use the Sound buttons above the prompt)' }
    }
    await update($, soundLevel, () => pick)
    void startSound($, pick)

    return { text: pick === 0 ? 'Mountain ambience off.' : 'Mountain ambience on. It keeps playing when the app is in the background.' }
  })

  on('command.run', { command: 'snow' }, async ($, e, next) => {
    const word = e.args.trim().toLowerCase()
    const n = Number(word)

    if (word === 'auto' || word === '') {
      await update($, snowForce, () => -1)
      try {
        const u = await $.session.usage()
        await update($, level, () => Math.round(u.context.percent ?? 0))
      } catch {
        // The next response brings a reading.
      }

      return { text: 'Snow follows your real context fill again.' }
    }

    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { text: 'Usage: /snow <0-100> previews that context fill; /snow auto goes back to the real one' }
    }
    await update($, snowForce, () => Math.round(n))
    await update($, level, () => Math.round(n))

    return { text: `Showing snow at ${Math.round(n)}% until you run /snow auto.` }
  })

  on('session.measure', async ($, e, next) => {
    await apply($, e.context.percent ?? 0, e.rateLimits)
    await syncClock($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    const sl = await read($, soundLevel)
    const c = await read($, level)
    const f = await read($, usage)
    const w = await read($, week)
    const r = await read($, resets)

    return (
      <Box>
        <Text>
          Context {c}%  ·  5h usage {f}%{until(r)}  ·  Week {w}%  ·  Sound{' '}
        </Text>
        {(['Off', 'Low', 'Med', 'High'] as const).map((name, i) => (
          <Button
            key={name}
            label={sl === i ? `[${name}]` : name}
            onPress={async () => {
              await update($, soundLevel, () => i)
              void startSound($, i)
            }}
          />
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== 'mount-everest') {
      return next(e)
    }
    const lvl = await read($, level)
    const use = await read($, usage)
    const hour = await read($, clock)

    if (e.surface === 'desktop') {
      const { Shader, Svg } = $.ui.resolve(e)

      return (
        <Shader module="./everest.ts" values={{ level: lvl, tod: Math.min(23.99, Math.max(0, hour)), wx: use }}>
          <Svg source={buildEverest(lvl, use)} alt="Mount Everest at altitude" isInteractive />
        </Shader>
      )
    }

    if (e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)

      return <Svg source={buildEverest(lvl, use)} alt="Mount Everest at altitude" isInteractive />
    }

    return next(e)
  })
}
