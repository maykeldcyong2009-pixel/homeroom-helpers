import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { StarForge } from "@/components/games/StarForge";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("forge")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <StarForge />
      <Footer />
    </>
  );
}
