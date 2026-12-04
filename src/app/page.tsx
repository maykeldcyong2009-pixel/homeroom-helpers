import { ArrowRight, Columns2, Gamepad2 } from "lucide-react";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { HomeHelpers } from "@/components/HomeHelpers";
import { SubjectIcon } from "@/components/icons";
import { SUBJECTS } from "@/lib/shared/subjects";

export default function HomePage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-10 sm:px-6 sm:py-20">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="flex max-w-3xl flex-col items-start">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-ink-soft">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Free · No sign-up
          </p>
          <h1 id="hero-title" className="mt-6 text-5xl leading-[1.05] font-semibold tracking-tight text-white sm:text-7xl">
            Homeroom Helpers
          </h1>
          <p className="mt-4 text-xl text-white/90 sm:text-2xl">Your study squad, always free</p>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
            Helpers for math, writing, science, history and coding. Upload a photo of your work, compare answers side by side and keep your best notes.
          </p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/chat" className="btn btn-pencil min-h-12 px-6">
              Start Studying <ArrowRight aria-hidden size={18} />
            </Link>
            <Link href="/compare" className="btn btn-ghost min-h-12 px-6">
              <Columns2 aria-hidden size={18} strokeWidth={1.75} /> Compare Helpers
            </Link>
          </div>
        </section>

        {/* Subject quick-starts */}
        <section aria-labelledby="subjects-title" className="flex flex-col gap-4">
          <h2 id="subjects-title" className="text-lg font-semibold text-white">Jump into a subject</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {SUBJECTS.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/chat?subject=${s.id}`}
                  className="group flex min-h-28 flex-col justify-between rounded-2xl border border-white/10 bg-panel/60 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-white/25"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white">
                    <SubjectIcon id={s.id} size={18} />
                  </span>
                  <span className="flex items-center justify-between text-base font-medium text-white">
                    {s.name}
                    <ArrowRight aria-hidden size={16} className="text-ink-soft transition group-hover:translate-x-0.5 group-hover:text-white" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Games */}
        <Link
          href="/games"
          className="chalkboard group flex flex-col items-start gap-4 rounded-2xl p-6 transition hover:-translate-y-0.5 sm:flex-row sm:items-center"
        >
          <span aria-hidden className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white">
            <Gamepad2 size={24} strokeWidth={1.75} />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-semibold text-white">Need a brain break?</span>
            <span className="block text-sm text-ink-soft">Typing practice, word puzzles, math sprints and more quick games.</span>
          </span>
          <span className="btn btn-pencil">
            Play games <ArrowRight aria-hidden size={18} className="transition group-hover:translate-x-0.5" />
          </span>
        </Link>

        {/* Helper grid */}
        <section aria-labelledby="helpers-title" className="flex flex-col gap-4">
          <div>
            <h2 id="helpers-title" className="text-2xl font-semibold tracking-tight text-white">Meet your Helpers</h2>
            <p className="mt-1 text-ink-soft">Pick anyone to study with. Busy Helpers are just on a short break.</p>
          </div>
          <HomeHelpers />
        </section>
      </div>
      <Footer />
    </>
  );
}
