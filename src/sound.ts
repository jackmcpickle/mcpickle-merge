/** Small synthesised sounds, so there are no audio files to load. */
let ctx: AudioContext | null = null
export const sound = { on: true }
const SCALE = [0, 2, 4, 7, 9]

function note(freq: number, at: number, len: number, gain: number, type: OscillatorType = 'triangle') {
  if (!ctx) return
  const o = ctx.createOscillator(),
    g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(ctx.destination)
  o.start(at)
  o.stop(at + len)
}
/** Plays one step of a pentatonic scale, so a growing streak climbs in pitch. */
export function chime(step: number, delay = 0, gain = 0.12) {
  if (!sound.on) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    return
  }
  const s = Math.min(step, 19)
  const freq = 330 * 2 ** ((SCALE[s % 5]! + 12 * Math.floor(s / 5)) / 12)
  note(freq, ctx.currentTime + delay, 0.35, gain)
  note(freq * 2, ctx.currentTime + delay, 0.18, gain * 0.35, 'sine')
}
export const fanfare = () => [5, 7, 9, 12].forEach((s, i) => chime(s, i * 0.09))
