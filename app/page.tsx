import { Studio } from '@/components/studio'

export default function HomePage() {
  return (
    <main className="aurora min-h-svh">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-5 py-14 sm:py-20">
        <header className="flex flex-col gap-5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-8 items-end justify-center gap-0.5 rounded-lg bg-gradient-to-br from-accent to-primary pb-2"
            >
              <span className="block h-2.5 w-0.5 rounded-full bg-primary-foreground" />
              <span className="block h-4 w-0.5 rounded-full bg-primary-foreground" />
              <span className="block h-1.5 w-0.5 rounded-full bg-primary-foreground" />
            </span>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Resonate
            </span>
          </div>

          <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            Turn a sentence into an <span className="text-gradient">instrumental</span>
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-pretty text-muted-foreground">
            Describe a genre, mood, instrument palette and tempo. Every track is composed and
            synthesized from scratch — chords, bass, lead and drums — then rendered to a downloadable
            WAV.
          </p>
        </header>

        <Studio />

        <footer className="border-t border-border pt-6 font-mono text-xs leading-relaxed text-muted-foreground">
          Audio is generated locally with the Web Audio API. Connect a hosted music model later to
          swap in neural generation without changing this UI.
        </footer>
      </div>
    </main>
  )
}
