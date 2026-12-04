import { ArrowRight, Columns2, Gamepad2 } from "lucide-react";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { HomeHelpers } from "@/components/HomeHelpers";
import { SubjectIcon } from "@/components/icons";
import { SUBJECTS } from "@/lib/shared/subjects";

export default function HomePage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-7 sm:gap-16 sm:px-6 sm:py-20">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="flex max-w-3xl flex-col items-start">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-ink-soft">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Free · No sign-up
          </p>
          <h1 id="hero-title" className="mt-4 text-[2.5rem] leading-[1.05] font-semibold tracking-tight text-white sm:mt-6 sm:text-7xl">
            Homeroom Helpers
          </h1>
          <p className="mt-3 text-lg text-white/90 sm:mt-4 sm:text-2xl">Your study squad, always free</p>
          <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-ink-soft sm:mt-4 sm:text-lg">
            Helpers for math, writing, science, history and coding. Upload a photo of your work, compare answers side by side and keep your best notes.
          </p>
          <div className="mt-6 flex w-full flex-row gap-2 sm:mt-8 sm:w-auto sm:gap-3">
            <Link href="/chat" className="btn btn-pencil min-h-11 flex-1 px-4 sm:min-h-12 sm:flex-none sm:px-6">
              Start Studying <ArrowRight aria-hidden size={18} />
            </Link>
            <Link href="/compare" className="btn btn-ghost min-h-11 flex-1 px-4 sm:min-h-12 sm:flex-none sm:px-6">
              <Columns2 aria-hidden size={18} strokeWidth={1.75} /> Compare Helpers
            </Link>
          </div>
        </section>

        {/* Subject quick-starts */}
        <section aria-labelledby="subjects-title" className="flex flex-col gap-4">
          <h2 id="subjects-title" className="text-lg font-semibold text-white">Jump into a subject</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {SUBJECTS.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/chat?subject=${s.id}`}
                  className="group flex flex-row items-center gap-2.5 rounded-xl border border-white/10 bg-panel/60 p-2.5 backdrop-blur-md sm:min-h-28 sm:flex-col sm:items-stretch sm:justify-between sm:gap-0 sm:rounded-2xl sm:p-4 transition hover:-translate-y-0.5 hover:border-white/25"
                >
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white sm:size-9">
                    <SubjectIcon id={s.id} size={18} />
                  </span>
                  <span className="flex flex-1 items-center justify-between text-sm font-medium text-white sm:text-base">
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
          className="chalkboard group flex flex-row items-center gap-3 rounded-2xl p-4 transition hover:-translate-y-0.5 sm:gap-4 sm:p-6"
        >
          <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white sm:size-12">
            <Gamepad2 size={24} strokeWidth={1.75} />
          </span>
          <span className="flex-1">
            <span className="block text-base font-semibold text-white sm:text-lg">Need a brain break?</span>
            <span className="block text-xs text-ink-soft sm:text-sm">Typing practice, word puzzles, math sprints and more quick games.</span>
          </span>
          <span className="btn btn-pencil hidden sm:inline-flex">
            Play games <ArrowRight aria-hidden size={18} className="transition group-hover:translate-x-0.5" />
          </span>
        </Link>

        {/* Helper grid */}
        <section aria-labelledby="helpers-title" className="flex flex-col gap-4">
          <div>
            <h2 id="helpers-title" className="text-xl sm:text-2xl font-semibold tracking-tight text-white">Meet your Helpers</h2>
            <p className="mt-1 text-ink-soft">Pick anyone to study with. Busy Helpers are just on a short break.</p>
          </div>
          <HomeHelpers />
        </section>
      </div>
      <Footer />
    </>
  );
}
