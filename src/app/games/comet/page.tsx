import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { CometTrail } from "@/components/games/CometTrail";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("comet")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <CometTrail />
      <Footer />
    </>
  );
}
