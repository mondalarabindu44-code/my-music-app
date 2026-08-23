'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioWaveform, Loader2, Music4, Sparkles } from 'lucide-react'
import { AudioPlayer, type Track } from '@/components/audio-player'
import { parsePrompt } from '@/lib/music/parse'
import { renderTrack } from '@/lib/music/render'
import { encodeWav, extractPeaks } from '@/lib/music/wav'
import { cn } from '@/lib/utils'

const PRESETS = [
  'Dreamy lo-fi piano with dusty boom-bap drums, 78 bpm',
  'Dark cinematic strings, slow and ominous, no drums',
  'Uplifting synthwave arpeggio with neon bass, 102 bpm',
  'Calm ambient bells and glass pads for deep focus',
  'Energetic deep house groove with plucks, 124 bpm',
]

const LENGTHS = [
  { label: '20s', value: 20 },
  { label: '30s', value: 30 },
  { label: '45s', value: 45 },
]

const STAGES = [
  'Interpreting your prompt',
  'Choosing key, tempo & chords',
  'Synthesizing instruments',
  'Mixing and mastering',
]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function Studio() {
  const [prompt, setPrompt] = useState('')
  const [length, setLength] = useState(30)
  const [stage, setStage] = useState<number>(-1)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [track, setTrack] = useState<Track | null>(null)
  const [history, setHistory] = useState<Track[]>([])
  const urlsRef = useRef<string[]>([])

  const loading = stage >= 0

  useEffect(() => {
    if (!loading) return
    const started = Date.now()
    const id = setInterval(() => setElapsed((Date.now() - started) / 1000), 100)
    return () => clearInterval(id)
  }, [loading])

  useEffect(() => {
    const urls = urlsRef.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const generate = useCallback(async () => {
    const description = prompt.trim()
    if (!description || loading) return

    setError(null)
    setElapsed(0)
    setStage(0)

       try {
      setStage(0)
      await sleep(300)

      setStage(1)
      const spec = parsePrompt(description, length)
      await sleep(300)

      setStage(2)
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: description, duration: length }),
      })

      const data = await res.json()
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Generation failed')
      }

      const audioUrl = Array.isArray(data.audioUrl) ? data.audioUrl[0] : data.audioUrl

      setStage(3)
      const audioRes = await fetch(audioUrl)
      const arrayBuffer = await audioRes.arrayBuffer()
      const audioCtx = new AudioContext()
      const buffer = await audioCtx.decodeAudioData(arrayBuffer)
      const peaks = extractPeaks(buffer)

      const next: Track = {
        id: `${Date.now()}`,
        prompt: description,
        url: audioUrl,
        peaks,
        duration: buffer.duration,
        genre: spec.genre,
        mood: spec.mood,
        bpm: spec.bpm,
        keyLabel: spec.keyLabel,
        instruments: spec.instruments,
      }

      setTrack(next)
      setHistory((prev) => [next, ...prev].slice(0, 6))
    } catch (err) {
      console.log('[v0] generation failed:', err)
      setError(
        err instanceof Error
          ? `Could not render audio: ${err.message}`
          : 'Could not render audio in this browser.',
      )
    } finally {
      setStage(-1)
    }
  }, [length, loading, prompt])

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-border bg-card/70 p-5 backdrop-blur-sm sm:p-6">
        <label htmlFor="prompt" className="text-sm font-medium text-foreground">
          Describe your track
        </label>
        <p className="mt-1 text-sm text-muted-foreground">
          Mention genre, mood, instruments and tempo — the engine maps them to key, chords, and
          rhythm.
        </p>

        <textarea
          id="prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              (e.metaKey || e.ctrlKey) &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault()
              void generate()
            }
          }}
          rows={3}
          placeholder="Warm lo-fi piano with soft boom-bap drums, rainy and nostalgic, 78 bpm"
          className="mt-4 w-full resize-none rounded-xl border border-input bg-background/60 p-4 text-base leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setPrompt(preset)}
              className="rounded-full border border-border bg-secondary/50 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Length
            </span>
            <div className="flex gap-1 rounded-lg border border-border bg-background/60 p-1">
              {LENGTHS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setLength(option.value)}
                  aria-pressed={length === option.value}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-mono text-xs transition',
                    length === option.value
                      ? 'bg-primary/25 text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={generate}
            disabled={loading || prompt.trim().length === 0}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-accent via-primary to-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {loading ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </div>

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-primary/30 bg-card/70 p-6 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AudioWaveform className="size-5 animate-pulse text-primary" />
              <p className="text-sm font-medium text-foreground">{STAGES[stage] ?? STAGES[0]}</p>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              {elapsed.toFixed(1)}s
            </span>
          </div>

          <ol className="mt-5 flex flex-col gap-2">
            {STAGES.map((label, index) => (
              <li
                key={label}
                className={cn(
                  'flex items-center gap-3 text-sm transition',
                  index < stage
                    ? 'text-muted-foreground'
                    : index === stage
                      ? 'text-foreground'
                      : 'text-muted-foreground/50',
                )}
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    index < stage
                      ? 'bg-accent'
                      : index === stage
                        ? 'animate-pulse bg-primary'
                        : 'bg-muted',
                  )}
                />
                {label}
              </li>
            ))}
          </ol>

          <div className="mt-5 h-1 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent to-primary transition-[width] duration-500"
              style={{ width: `${((stage + 1) / STAGES.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
        >
          {error}
        </p>
      )}

      {track && !loading && <AudioPlayer track={track} />}

      {!track && !loading && !error && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
          <Music4 className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Nothing rendered yet. Describe a mood and hit Generate.
          </p>
        </div>
      )}

      {history.length > 1 && (
        <section aria-label="Recent renders" className="flex flex-col gap-2">
          <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Recent renders
          </h2>
          <ul className="flex flex-col gap-2">
            {history.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setTrack(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-4 rounded-xl border border-border bg-card/50 px-4 py-3 text-left transition hover:border-primary/50',
                    track?.id === item.id && 'border-primary/60 bg-card',
                  )}
                >
                  <span className="truncate text-sm text-foreground">{item.prompt}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {item.genre} · {item.bpm} BPM
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
