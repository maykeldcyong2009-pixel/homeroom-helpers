import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { MathSprint } from "@/components/games/MathSprint";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("math")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <MathSprint />
      <Footer />
    </>
  );
}
