import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { WordOrbit } from "@/components/games/WordOrbit";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("words")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <WordOrbit />
      <Footer />
    </>
  );
}
