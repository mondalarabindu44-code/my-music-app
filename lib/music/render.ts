/**
 * Offline instrumental renderer. Everything is synthesized from scratch with the
 * Web Audio API into an AudioBuffer — no samples, no network, no API keys.
 */

import { mulberry32, type TrackSpec } from './parse'

const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

function scaleNote(spec: TrackSpec, degree: number) {
  const len = spec.scale.length
  const octave = Math.floor(degree / len)
  const index = ((degree % len) + len) % len
  return spec.rootMidi + 12 * octave + spec.scale[index]
}

function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 2) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

function makeImpulseResponse(ctx: BaseAudioContext, seconds: number, decay: number) {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) {
      const t = i / length
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay)
    }
  }
  return buffer
}

type VoiceCtx = {
  ctx: OfflineAudioContext
  dry: AudioNode
  wet: AudioNode
  noise: AudioBuffer
}

function connectOut(v: VoiceCtx, node: AudioNode, wetAmount: number) {
  node.connect(v.dry)
  if (wetAmount > 0) {
    const send = v.ctx.createGain()
    send.gain.value = wetAmount
    node.connect(send)
    send.connect(v.wet)
  }
}

function panner(ctx: OfflineAudioContext, pan: number) {
  const node = ctx.createStereoPanner()
  node.pan.value = pan
  return node
}

/* ---------------------------------- voices --------------------------------- */

function pad(v: VoiceCtx, t: number, dur: number, midi: number, gain: number, cutoff: number) {
  const out = v.ctx.createGain()
  const filter = v.ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  filter.Q.value = 0.6
  filter.connect(out)

  const freq = midiToFreq(midi)
  for (const detune of [-7, 0, 7]) {
    const osc = v.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    osc.detune.value = detune
    const g = v.ctx.createGain()
    g.gain.value = 0.22
    osc.connect(g).connect(filter)
    osc.start(t)
    osc.stop(t + dur + 0.2)
  }

  const attack = Math.min(1.4, dur * 0.4)
  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime(gain, t + attack)
  out.gain.setValueAtTime(gain, t + dur * 0.7)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15)

  connectOut(v, out, 0.55)
}

function piano(v: VoiceCtx, t: number, dur: number, midi: number, gain: number, pan = 0) {
  const out = v.ctx.createGain()
  const tone = v.ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 3200
  tone.connect(out)

  const freq = midiToFreq(midi)
  const partials: Array<[number, number]> = [
    [1, 1],
    [2, 0.32],
    [3, 0.14],
    [4.02, 0.06],
  ]
  for (const [mult, amp] of partials) {
    const osc = v.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq * mult
    const g = v.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (mult > 2 ? 0.55 : 1))
    osc.connect(g).connect(tone)
    osc.start(t)
    osc.stop(t + dur + 0.05)
  }

  out.gain.setValueAtTime(gain, t)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  const pan_ = panner(v.ctx, pan)
  out.connect(pan_)
  connectOut(v, pan_, 0.35)
}

function pluck(v: VoiceCtx, t: number, dur: number, midi: number, gain: number, pan = 0) {
  const out = v.ctx.createGain()
  const filter = v.ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(5200, t)
  filter.frequency.exponentialRampToValueAtTime(900, t + dur)
  filter.connect(out)

  const freq = midiToFreq(midi)
  const osc = v.ctx.createOscillator()
  osc.type = 'triangle'
  osc.frequency.value = freq
  const sub = v.ctx.createOscillator()
  sub.type = 'sawtooth'
  sub.frequency.value = freq
  sub.detune.value = 6
  const subGain = v.ctx.createGain()
  subGain.gain.value = 0.35

  osc.connect(filter)
  sub.connect(subGain).connect(filter)
  osc.start(t)
  sub.start(t)
  osc.stop(t + dur + 0.05)
  sub.stop(t + dur + 0.05)

  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime(gain, t + 0.006)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  const pan_ = panner(v.ctx, pan)
  out.connect(pan_)
  connectOut(v, pan_, 0.5)
}

function bell(v: VoiceCtx, t: number, dur: number, midi: number, gain: number, pan = 0) {
  const out = v.ctx.createGain()
  const freq = midiToFreq(midi)
  for (const [mult, amp] of [
    [1, 1],
    [2.76, 0.3],
    [5.4, 0.12],
  ] as Array<[number, number]>) {
    const osc = v.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq * mult
    const g = v.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(out)
    osc.start(t)
    osc.stop(t + dur + 0.05)
  }
  out.gain.value = gain

  const pan_ = panner(v.ctx, pan)
  out.connect(pan_)
  connectOut(v, pan_, 0.7)
}

function saw(v: VoiceCtx, t: number, dur: number, midi: number, gain: number, pan = 0) {
  const out = v.ctx.createGain()
  const filter = v.ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(4200, t)
  filter.frequency.exponentialRampToValueAtTime(1400, t + dur)
  filter.Q.value = 3
  filter.connect(out)

  const freq = midiToFreq(midi)
  for (const detune of [-9, 9]) {
    const osc = v.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    osc.detune.value = detune
    const g = v.ctx.createGain()
    g.gain.value = 0.5
    osc.connect(g).connect(filter)
    osc.start(t)
    osc.stop(t + dur + 0.05)
  }

  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime(gain, t + 0.02)
  out.gain.setValueAtTime(gain, t + dur * 0.6)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  const pan_ = panner(v.ctx, pan)
  out.connect(pan_)
  connectOut(v, pan_, 0.45)
}

function bassNote(v: VoiceCtx, t: number, dur: number, midi: number, gain: number) {
  const out = v.ctx.createGain()
  const filter = v.ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 420
  filter.connect(out)

  const freq = midiToFreq(midi)
  const osc = v.ctx.createOscillator()
  osc.type = 'triangle'
  osc.frequency.value = freq
  const sub = v.ctx.createOscillator()
  sub.type = 'sine'
  sub.frequency.value = freq / 2
  const subGain = v.ctx.createGain()
  subGain.gain.value = 0.55

  osc.connect(filter)
  sub.connect(subGain).connect(filter)
  osc.start(t)
  sub.start(t)
  osc.stop(t + dur + 0.05)
  sub.stop(t + dur + 0.05)

  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime(gain, t + 0.015)
  out.gain.setValueAtTime(gain * 0.8, t + dur * 0.5)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  connectOut(v, out, 0.12)
}

function kick(v: VoiceCtx, t: number, gain: number) {
  const out = v.ctx.createGain()
  const osc = v.ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(150, t)
  osc.frequency.exponentialRampToValueAtTime(46, t + 0.13)
  out.gain.setValueAtTime(gain, t)
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.38)
  osc.connect(out)
  osc.start(t)
  osc.stop(t + 0.4)
  connectOut(v, out, 0.05)
}

function snare(v: VoiceCtx, t: number, gain: number) {
  const out = v.ctx.createGain()
  const src = v.ctx.createBufferSource()
  src.buffer = v.noise
  const band = v.ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1900
  band.Q.value = 0.9
  out.gain.setValueAtTime(gain, t)
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  src.connect(band).connect(out)
  src.start(t, Math.random(), 0.3)
  connectOut(v, out, 0.35)
}

function hat(v: VoiceCtx, t: number, gain: number, open = false) {
  const out = v.ctx.createGain()
  const src = v.ctx.createBufferSource()
  src.buffer = v.noise
  const hp = v.ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 7800
  const dur = open ? 0.22 : 0.055
  out.gain.setValueAtTime(gain, t)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(hp).connect(out)
  src.start(t, Math.random(), dur + 0.05)

  const pan_ = panner(v.ctx, 0.15)
  out.connect(pan_)
  connectOut(v, pan_, 0.2)
}

/* -------------------------------- arrangement ------------------------------- */

export async function renderTrack(spec: TrackSpec, sampleRate = 44100): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(spec.duration * sampleRate), sampleRate)
  const rand = mulberry32(spec.seed)

  const master = ctx.createGain()
  master.gain.value = 0.92
  master.connect(ctx.destination)

  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.knee.value = 14
  comp.ratio.value = 3.2
  comp.attack.value = 0.008
  comp.release.value = 0.25
  comp.connect(master)

  const dry = ctx.createGain()
  dry.gain.value = 1
  dry.connect(comp)

  const reverb = ctx.createConvolver()
  reverb.buffer = makeImpulseResponse(ctx, spec.reverb > 0.6 ? 3.4 : 2.1, 2.6)
  const wet = ctx.createGain()
  wet.gain.value = 0.35 + spec.reverb * 0.75
  wet.connect(reverb)
  reverb.connect(comp)

  const v: VoiceCtx = { ctx, dry, wet, noise: makeNoiseBuffer(ctx) }

  // tape/vinyl noise floor
  if (spec.vinyl > 0) {
    const src = ctx.createBufferSource()
    src.buffer = v.noise
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 1800
    const g = ctx.createGain()
    g.gain.value = spec.vinyl * 0.5
    src.connect(hp).connect(g).connect(dry)
    src.start(0)
    src.stop(spec.duration)
  }

  const beat = 60 / spec.bpm
  const barDur = beat * 4
  const swing = spec.swing * beat * 0.25
  const cutoffBase = 400 + spec.brightness * 2600

  for (let bar = 0; bar < spec.bars; bar++) {
    const barTime = 0.4 + bar * barDur
    const degree = spec.progression[bar % spec.progression.length]
    const chordDegrees = [degree, degree + 2, degree + 4]
    const chord = chordDegrees.map((d) => scaleNote(spec, d))
    const isIntro = bar === 0
    const isOutro = bar >= spec.bars - 1
    const energy = isIntro ? 0.45 : isOutro ? 0.7 : 1

    // pads hold the harmony
    if (spec.pad) {
      chord.forEach((midi, i) => {
        pad(v, barTime, barDur * 0.98, midi + 12, 0.075 * energy, cutoffBase + i * 220)
      })
      if (!isIntro) pad(v, barTime, barDur * 0.98, chord[0] + 24, 0.035 * energy, cutoffBase + 900)
    }

    // bass
    if (spec.bass && !isIntro) {
      const rootLow = chord[0] - 12
      if (spec.drums === 'four-on-floor') {
        for (let i = 0; i < 8; i++) {
          if (i % 2 === 1 || rand() > 0.35) {
            bassNote(v, barTime + i * beat * 0.5, beat * 0.42, rootLow, 0.3)
          }
        }
      } else {
        bassNote(v, barTime, beat * 1.6, rootLow, 0.32)
        bassNote(v, barTime + beat * 2, beat * 1.2, rootLow + (rand() > 0.6 ? 7 : 0), 0.26)
        if (rand() > 0.55) bassNote(v, barTime + beat * 3.5, beat * 0.4, rootLow + 5, 0.2)
      }
    }

    // lead line / arpeggio
    if (spec.lead !== 'none' && !isIntro) {
      const play = (t: number, dur: number, midi: number, gain: number, pan: number) => {
        if (spec.lead === 'piano') piano(v, t, dur, midi, gain, pan)
        else if (spec.lead === 'bell') bell(v, t, dur, midi, gain, pan)
        else if (spec.lead === 'saw') saw(v, t, dur, midi, gain, pan)
        else pluck(v, t, dur, midi, gain, pan)
      }

      if (spec.arp) {
        const steps = 16
        for (let i = 0; i < steps; i++) {
          if (rand() > spec.density + 0.15) continue
          const tone = chordDegrees[i % 3] + (i % 8 >= 4 ? 7 : 0)
          const midi = scaleNote(spec, tone) + 12
          play(
            barTime + i * (barDur / steps),
            barDur / steps * 1.4,
            midi,
            0.13 * energy,
            (i % 4) * 0.12 - 0.18,
          )
        }
      } else {
        const steps = 8
        let center = degree + 7
        for (let i = 0; i < steps; i++) {
          if (rand() > spec.density) continue
          center += Math.round((rand() - 0.5) * 3)
          center = Math.max(degree + 2, Math.min(degree + 12, center))
          const useChordTone = i === 0 || rand() > 0.55
          const midi = useChordTone
            ? scaleNote(spec, chordDegrees[Math.floor(rand() * 3)] + 7)
            : scaleNote(spec, center)
          const offset = i % 2 === 1 ? swing : 0
          play(
            barTime + i * (barDur / steps) + offset,
            (barDur / steps) * (rand() > 0.7 ? 2.2 : 1.3),
            midi,
            (0.17 + rand() * 0.06) * energy,
            (rand() - 0.5) * 0.35,
          )
        }
      }
    }

    // drums
    if (spec.drums !== 'none' && !isIntro) {
      const g = energy
      if (spec.drums === 'four-on-floor') {
        for (let i = 0; i < 4; i++) kick(v, barTime + i * beat, 0.72 * g)
        for (let i = 0; i < 8; i++) hat(v, barTime + i * beat * 0.5, i % 2 ? 0.16 * g : 0.07 * g, i % 4 === 3)
        snare(v, barTime + beat, 0.24 * g)
        snare(v, barTime + beat * 3, 0.24 * g)
      } else if (spec.drums === 'boombap') {
        kick(v, barTime, 0.68 * g)
        kick(v, barTime + beat * 2.5, 0.58 * g)
        snare(v, barTime + beat, 0.3 * g)
        snare(v, barTime + beat * 3, 0.3 * g)
        for (let i = 0; i < 8; i++) {
          hat(v, barTime + i * beat * 0.5 + (i % 2 ? swing : 0), i % 2 ? 0.1 * g : 0.15 * g)
        }
      } else if (spec.drums === 'breaks') {
        kick(v, barTime, 0.66 * g)
        kick(v, barTime + beat * 2.75, 0.5 * g)
        snare(v, barTime + beat, 0.28 * g)
        snare(v, barTime + beat * 3, 0.28 * g)
        if (rand() > 0.5) snare(v, barTime + beat * 3.5, 0.16 * g)
        for (let i = 0; i < 8; i++) hat(v, barTime + i * beat * 0.5 + (i % 2 ? swing : 0), 0.09 * g)
      } else {
        kick(v, barTime, 0.5 * g)
        snare(v, barTime + beat * 2, 0.16 * g)
        for (let i = 0; i < 4; i++) hat(v, barTime + i * beat + beat * 0.5, 0.07 * g)
      }
    }
  }

  // gentle fade in / out so the export never clicks
  master.gain.setValueAtTime(0.0001, 0)
  master.gain.linearRampToValueAtTime(0.92, 0.6)
  master.gain.setValueAtTime(0.92, Math.max(0.7, spec.duration - 2.2))
  master.gain.linearRampToValueAtTime(0.0001, spec.duration - 0.05)

  return ctx.startRendering()
}
