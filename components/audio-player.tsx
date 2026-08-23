'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Pause, Play, Repeat, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Track = {
  id: string
  prompt: string
  url: string
  peaks: number[]
  duration: number
  genre: string
  mood: string
  bpm: number
  keyLabel: string
  instruments: string[]
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function AudioPlayer({ track }: { track: Track }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(true)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(track.duration)

  const progress = duration > 0 ? time / duration : 0

  // waveform painting
  const draw = useCallback(
    (ratio: number) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr
        canvas.height = height * dpr
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const bars = track.peaks.length
      const gap = 2
      const barWidth = Math.max(1.5, width / bars - gap)
      const mid = height / 2

      const played = ctx.createLinearGradient(0, 0, width, 0)
      played.addColorStop(0, 'oklch(0.68 0.17 250)')
      played.addColorStop(0.6, 'oklch(0.62 0.22 295)')
      played.addColorStop(1, 'oklch(0.74 0.16 320)')

      for (let i = 0; i < bars; i++) {
        const x = i * (barWidth + gap)
        const amp = Math.max(0.04, track.peaks[i])
        const h = amp * (height * 0.86)
        ctx.fillStyle = i / bars <= ratio ? played : 'oklch(0.99 0 0 / 0.14)'
        const r = Math.min(barWidth / 2, 2)
        ctx.beginPath()
        ctx.roundRect(x, mid - h / 2, barWidth, h, r)
        ctx.fill()
      }
    },
    [track.peaks],
  )

  useEffect(() => {
    draw(progress)
  }, [draw, progress])

  useEffect(() => {
    const onResize = () => draw(progress)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [draw, progress])

  // reset when a new track arrives
  useEffect(() => {
    setTime(0)
    setPlaying(false)
    setDuration(track.duration)
  }, [track.id, track.duration])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    let frame = 0
    const tick = () => {
      setTime(audio.currentTime)
      frame = requestAnimationFrame(tick)
    }
    if (playing) frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      await audio.play()
      setPlaying(true)
    } else {
      audio.pause()
      setPlaying(false)
    }
  }

  const seek = (event: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current
    if (!audio) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    audio.currentTime = ratio * duration
    setTime(audio.currentTime)
  }

  const restart = () => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = 0
    setTime(0)
  }

  return (
    <section
      aria-label="Generated track player"
      className="rounded-2xl border border-border bg-card/70 p-5 backdrop-blur-sm sm:p-6"
    >
      <audio
        ref={audioRef}
        src={track.url}
        loop={loop}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d) && d > 0) setDuration(d)
        }}
        onEnded={() => setPlaying(false)}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-base font-medium text-foreground">{track.prompt}</p>
          <p className="mt-1 font-mono text-xs uppercase tracking-wider text-muted-foreground">
            {track.genre} · {track.mood} · {track.bpm} BPM · {track.keyLabel}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {track.instruments.map((instrument) => (
            <span
              key={instrument}
              className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs text-muted-foreground"
            >
              {instrument}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pause track' : 'Play track'}
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-primary text-primary-foreground shadow-lg shadow-primary/30 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          {playing ? (
            <Pause className="size-6" fill="currentColor" />
          ) : (
            <Play className="ml-0.5 size-6" fill="currentColor" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(time)}
            onClick={seek}
            onKeyDown={(e) => {
              const audio = audioRef.current
              if (!audio) return
              if (e.key === 'ArrowRight') audio.currentTime = Math.min(duration, audio.currentTime + 2)
              if (e.key === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 2)
              setTime(audio.currentTime)
            }}
            className="h-20 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <canvas ref={canvasRef} className="size-full" />
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-xs text-muted-foreground">
            <span>{formatTime(time)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2">
          <button
            type="button"
            onClick={() => setLoop((l) => !l)}
            aria-pressed={loop}
            aria-label="Loop track"
            className={cn(
              'flex size-9 items-center justify-center rounded-lg border border-border transition hover:bg-secondary',
              loop ? 'bg-primary/20 text-primary' : 'text-muted-foreground',
            )}
          >
            <Repeat className="size-4" />
          </button>
          <button
            type="button"
            onClick={restart}
            aria-label="Restart track"
            className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-secondary"
          >
            <RotateCcw className="size-4" />
          </button>
          <a
            href={track.url}
            download={`${track.genre.toLowerCase()}-${track.bpm}bpm.wav`}
            aria-label="Download WAV"
            className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-secondary"
          >
            <Download className="size-4" />
          </a>
        </div>
      </div>
    </section>
  )
}
