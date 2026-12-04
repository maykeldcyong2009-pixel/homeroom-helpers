import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { MusicView } from "@/components/music/MusicView";

export const metadata: Metadata = { title: "Music · Homeroom Helpers" };

export default function MusicPage() {
  return (
    <>
      <MusicView />
      <Footer />
    </>
  );
}
