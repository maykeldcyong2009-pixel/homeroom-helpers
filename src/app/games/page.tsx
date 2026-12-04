import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { GamesHub } from "@/components/games/GamesHub";

export const metadata: Metadata = { title: "Games · Homeroom Helpers" };

export default function GamesPage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:gap-8 sm:px-6 sm:py-16">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">Games</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:mt-3 sm:text-lg">
            Quick brain breaks between study sessions. Sharpen your typing, words and math. Best scores stay on this device.
          </p>
        </div>
        <GamesHub />
      </div>
      <Footer />
    </>
  );
}
