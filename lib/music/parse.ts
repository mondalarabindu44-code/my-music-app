/**
 * Turns a natural-language description into a deterministic musical spec.
 * The same prompt always yields the same track (seeded RNG).
 */

export type LeadVoice = 'piano' | 'pluck' | 'bell' | 'saw' | 'none'
export type DrumStyle = 'none' | 'soft' | 'four-on-floor' | 'boombap' | 'breaks'
export type ScaleName = 'minor' | 'major' | 'dorian' | 'lydian' | 'phrygian'

export type TrackSpec = {
  prompt: string
  seed: number
  genre: string
  mood: string
  bpm: number
  bars: number
  duration: number
  keyLabel: string
  rootMidi: number
  scale: number[]
  scaleName: ScaleName
  progression: number[]
  lead: LeadVoice
  arp: boolean
  drums: DrumStyle
  bass: boolean
  pad: boolean
  brightness: number
  reverb: number
  swing: number
  density: number
  vinyl: number
  instruments: string[]
}

const SCALES: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

type GenrePreset = {
  name: string
  keywords: string[]
  bpm: number
  scale: ScaleName
  progression: number[]
  lead: LeadVoice
  arp: boolean
  drums: DrumStyle
  bass: boolean
  pad: boolean
  brightness: number
  reverb: number
  swing: number
  density: number
  vinyl: number
  instruments: string[]
}

const GENRES: GenrePreset[] = [
  {
    name: 'Lo-fi',
    keywords: ['lofi', 'lo-fi', 'lo fi', 'chillhop', 'study', 'boom bap', 'jazzhop'],
    bpm: 78,
    scale: 'dorian',
    progression: [0, 3, 5, 4],
    lead: 'piano',
    arp: false,
    drums: 'boombap',
    bass: true,
    pad: true,
    brightness: 0.62,
    reverb: 0.3,
    swing: 0.22,
    density: 0.5,
    vinyl: 0.05,
    instruments: ['dusty piano', 'upright bass', 'boom-bap kit', 'tape pad'],
  },
  {
    name: 'Ambient',
    keywords: ['ambient', 'drone', 'meditation', 'sleep', 'spa', 'atmospheric', 'soundscape'],
    bpm: 62,
    scale: 'lydian',
    progression: [0, 5, 3, 5],
    lead: 'bell',
    arp: false,
    drums: 'none',
    bass: true,
    pad: true,
    brightness: 0.5,
    reverb: 0.85,
    swing: 0,
    density: 0.22,
    vinyl: 0,
    instruments: ['glass pad', 'bell tones', 'sub drone'],
  },
  {
    name: 'Cinematic',
    keywords: ['cinematic', 'epic', 'trailer', 'film', 'score', 'orchestral', 'strings', 'emotional'],
    bpm: 84,
    scale: 'minor',
    progression: [0, 5, 3, 4],
    lead: 'piano',
    arp: false,
    drums: 'soft',
    bass: true,
    pad: true,
    brightness: 0.58,
    reverb: 0.6,
    swing: 0,
    density: 0.42,
    vinyl: 0,
    instruments: ['string ensemble', 'felt piano', 'low brass', 'timpani'],
  },
  {
    name: 'Synthwave',
    keywords: ['synthwave', 'retrowave', '80s', 'eighties', 'outrun', 'vaporwave', 'neon'],
    bpm: 102,
    scale: 'minor',
    progression: [0, 4, 5, 3],
    lead: 'saw',
    arp: true,
    drums: 'four-on-floor',
    bass: true,
    pad: true,
    brightness: 0.8,
    reverb: 0.45,
    swing: 0,
    density: 0.7,
    vinyl: 0,
    instruments: ['analog saw lead', 'poly pad', 'gated drums', 'synth bass'],
  },
  {
    name: 'House',
    keywords: ['house', 'techno', 'edm', 'dance', 'club', 'deep house', 'electronic beat', 'trance'],
    bpm: 124,
    scale: 'minor',
    progression: [0, 5, 3, 4],
    lead: 'pluck',
    arp: true,
    drums: 'four-on-floor',
    bass: true,
    pad: true,
    brightness: 0.85,
    reverb: 0.32,
    swing: 0,
    density: 0.78,
    vinyl: 0,
    instruments: ['pluck stab', 'sub bass', 'four-on-the-floor kit', 'wide pad'],
  },
  {
    name: 'Jazz',
    keywords: ['jazz', 'bossa', 'swing', 'blues', 'noir', 'saxophone', 'lounge'],
    bpm: 96,
    scale: 'dorian',
    progression: [1, 4, 0, 3],
    lead: 'piano',
    arp: false,
    drums: 'breaks',
    bass: true,
    pad: false,
    brightness: 0.7,
    reverb: 0.35,
    swing: 0.3,
    density: 0.58,
    vinyl: 0.02,
    instruments: ['jazz piano', 'walking bass', 'brushed drums'],
  },
  {
    name: 'Post-rock',
    keywords: ['rock', 'guitar', 'post rock', 'indie', 'shoegaze', 'anthem'],
    bpm: 108,
    scale: 'major',
    progression: [0, 4, 5, 3],
    lead: 'pluck',
    arp: true,
    drums: 'breaks',
    bass: true,
    pad: true,
    brightness: 0.75,
    reverb: 0.5,
    swing: 0,
    density: 0.66,
    vinyl: 0,
    instruments: ['delayed guitar', 'bass', 'live kit', 'swelling pad'],
  },
]

const DEFAULT_GENRE: GenrePreset = {
  name: 'Electronic',
  keywords: [],
  bpm: 110,
  scale: 'minor',
  progression: [0, 5, 3, 4],
  lead: 'pluck',
  arp: true,
  drums: 'soft',
  bass: true,
  pad: true,
  brightness: 0.74,
  reverb: 0.4,
  swing: 0,
  density: 0.6,
  vinyl: 0,
  instruments: ['synth pluck', 'pad', 'bass', 'light percussion'],
}

type MoodPreset = {
  name: string
  keywords: string[]
  scale?: ScaleName
  brightness?: number
  bpmScale?: number
  density?: number
  reverb?: number
}

const MOODS: MoodPreset[] = [
  {
    name: 'Dark',
    keywords: ['dark', 'ominous', 'menacing', 'sinister', 'horror', 'tense', 'gritty'],
    scale: 'phrygian',
    brightness: 0.38,
    density: 0.5,
  },
  {
    name: 'Melancholy',
    keywords: ['sad', 'melancholy', 'sombre', 'somber', 'lonely', 'nostalgic', 'wistful', 'rain'],
    scale: 'minor',
    brightness: 0.5,
    bpmScale: 0.92,
  },
  {
    name: 'Uplifting',
    keywords: ['uplifting', 'happy', 'bright', 'joyful', 'hopeful', 'sunny', 'triumphant'],
    scale: 'major',
    brightness: 0.9,
  },
  {
    name: 'Dreamy',
    keywords: ['dreamy', 'ethereal', 'floaty', 'hazy', 'lush', 'underwater', 'celestial'],
    scale: 'lydian',
    brightness: 0.6,
    reverb: 0.7,
    density: 0.4,
  },
  {
    name: 'Energetic',
    keywords: ['energetic', 'driving', 'intense', 'aggressive', 'workout', 'powerful', 'fast'],
    brightness: 0.88,
    bpmScale: 1.14,
    density: 0.85,
  },
  {
    name: 'Calm',
    keywords: ['calm', 'relaxing', 'peaceful', 'gentle', 'soft', 'chill', 'mellow', 'focus'],
    brightness: 0.55,
    bpmScale: 0.88,
    density: 0.36,
    reverb: 0.55,
  },
]

function hashString(input: string) {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function parsePrompt(prompt: string, targetDuration = 30): TrackSpec {
  const text = prompt.toLowerCase()
  const seed = hashString(prompt.trim().toLowerCase() || 'instrumental')
  const rand = mulberry32(seed)

  const genre =
    GENRES.find((g) => g.keywords.some((k) => text.includes(k))) ?? DEFAULT_GENRE
  const mood = MOODS.find((m) => m.keywords.some((k) => text.includes(k)))

  let bpm = genre.bpm
  if (mood?.bpmScale) bpm *= mood.bpmScale
  if (/\bslow(er)?\b|\bdowntempo\b|\bhalf.?time\b/.test(text)) bpm *= 0.8
  if (/\bupbeat\b|\buptempo\b|\bquick\b/.test(text)) bpm *= 1.12
  const explicitBpm = text.match(/(\d{2,3})\s*(?:bpm|beats per minute)/)
  if (explicitBpm) bpm = Number(explicitBpm[1])
  bpm = Math.round(clamp(bpm, 50, 170))

  const scaleName: ScaleName = /\bmajor\b/.test(text)
    ? 'major'
    : /\bminor\b/.test(text)
      ? 'minor'
      : (mood?.scale ?? genre.scale)

  // Root note: explicit key if mentioned, otherwise seeded pick from a comfy range.
  const keyMatch = text.match(/\b(?:key of\s*)?([a-g])(#|b|\s?sharp|\s?flat)?\s*(?:major|minor)\b/)
  let rootPitch = Math.floor(rand() * 12)
  if (keyMatch) {
    const base = NOTE_NAMES.indexOf(keyMatch[1].toUpperCase())
    const mod = keyMatch[2]?.trim()
    rootPitch = (base + (mod?.startsWith('#') || mod === 'sharp' ? 1 : mod ? -1 : 0) + 12) % 12
  }
  const rootMidi = 48 + rootPitch // C3..B3

  let lead = genre.lead
  if (/\bpiano\b|\bkeys\b|\bfelt\b/.test(text)) lead = 'piano'
  if (/\bguitar\b|\bharp\b|\bpluck\b|\bkalimba\b|\bmarimba\b/.test(text)) lead = 'pluck'
  if (/\bbell\b|\bbells\b|\bglockenspiel\b|\bchimes\b|\bmusic box\b/.test(text)) lead = 'bell'
  if (/\bsynth lead\b|\bsaw\b|\blead synth\b|\barpeggio\b|\barp\b/.test(text)) lead = 'saw'
  if (/\bpad only\b|\bdrone only\b|\bjust pads?\b/.test(text)) lead = 'none'

  let drums = genre.drums
  if (/\bno drums?\b|\bdrumless\b|\bwithout drums?\b|\bno percussion\b/.test(text)) drums = 'none'
  else if (/\bfour on the floor\b|\bfour-on-the-floor\b|\bclub beat\b/.test(text)) drums = 'four-on-floor'
  else if (/\bboom bap\b|\bhip hop\b|\bhip-hop\b|\bswung drums?\b/.test(text)) drums = 'boombap'
  else if (/\bbreakbeat\b|\bbreaks\b|\blive drums?\b|\bacoustic drums?\b/.test(text)) drums = 'breaks'

  const brightness = clamp(mood?.brightness ?? genre.brightness, 0.3, 0.95)
  const reverb = clamp(mood?.reverb ?? genre.reverb, 0.1, 0.9)
  const density = clamp(mood?.density ?? genre.density, 0.2, 0.9)
  const arp = genre.arp || /\barp(eggio)?\b|\bsequenc\w+\b/.test(text)
  const pad = genre.pad || /\bpad\b|\bstrings?\b|\bambient\b|\blush\b/.test(text)
  const vinyl = /\bvinyl\b|\btape\b|\bdusty\b|\bcrackle\b|\bwarm\b/.test(text)
    ? Math.max(genre.vinyl, 0.06)
    : genre.vinyl

  // Rotate the progression so distinct prompts open differently.
  const rotate = Math.floor(rand() * genre.progression.length)
  const progression = [
    ...genre.progression.slice(rotate),
    ...genre.progression.slice(0, rotate),
  ]

  const barSeconds = (4 * 60) / bpm
  const bars = Math.max(4, Math.round(targetDuration / barSeconds))

  const instruments = [...genre.instruments]

  return {
    prompt: prompt.trim(),
    seed,
    genre: genre.name,
    mood: mood?.name ?? 'Neutral',
    bpm,
    bars,
    duration: bars * barSeconds + 2.5,
    keyLabel: `${NOTE_NAMES[rootPitch]} ${scaleName}`,
    rootMidi,
    scale: SCALES[scaleName],
    scaleName,
    progression,
    lead,
    arp,
    drums,
    bass: genre.bass,
    pad,
    brightness,
    reverb,
    swing: genre.swing,
    density,
    vinyl,
    instruments,
  }
}
