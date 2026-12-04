import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { CometCafe } from "@/components/games/CometCafe";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("cafe")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <CometCafe />
      <Footer />
    </>
  );
}
