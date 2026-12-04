import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Fusion } from "@/components/games/Fusion";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("fusion")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <Fusion />
      <Footer />
    </>
  );
}
