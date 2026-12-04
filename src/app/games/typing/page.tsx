import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { StarTyper } from "@/components/games/StarTyper";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("typing")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <StarTyper />
      <Footer />
    </>
  );
}
