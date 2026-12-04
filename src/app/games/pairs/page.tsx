import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { StarPairs } from "@/components/games/StarPairs";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("pairs")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <StarPairs />
      <Footer />
    </>
  );
}
