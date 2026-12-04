import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { GalaxyTycoon } from "@/components/games/GalaxyTycoon";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("tycoon")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <GalaxyTycoon />
      <Footer />
    </>
  );
}
