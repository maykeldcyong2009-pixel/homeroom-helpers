import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { Header } from "@/components/Header";
import { StudyKitDrawer } from "@/components/study/StudyKit";
import { HelpersProvider } from "@/lib/client/helpers-context";
import { StarField } from "@/components/StarField";
import { StudyKitProvider } from "@/lib/client/study";
import { MusicProvider } from "@/lib/client/music";
import { MusicDock } from "@/components/music/MusicDock";

// One clean, modern family for everything; the mono cut is for code.
const sans = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Homeroom Helpers: your study squad, always free",
  description: "Chat with a whole classroom of free study Helpers. Homework help, flashcards and a study timer in one place.",
};

export const viewport: Viewport = {
  themeColor: "#0A0614",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <StarField />
        <a href="#main" className="sr-only z-50 rounded-lg bg-chalk px-4 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to content
        </a>
        <HelpersProvider>
          <StudyKitProvider>
            <MusicProvider>
              <Header />
              <main id="main" className="flex flex-1 flex-col">
                {children}
              </main>
              <StudyKitDrawer />
              <MusicDock />
            </MusicProvider>
          </StudyKitProvider>
        </HelpersProvider>
      </body>
    </html>
  );
}
