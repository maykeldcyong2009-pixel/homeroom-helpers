import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/Footer";
import { MusicView } from "@/components/music/MusicView";

export const metadata: Metadata = { title: "Music · Homeroom Helpers" };

export default function MusicPage() {
  return (
    <>
      {/* MusicView reads ?q=, ?g= and friends from the URL. */}
      <Suspense>
        <MusicView />
      </Suspense>
      <Footer />
    </>
  );
}
