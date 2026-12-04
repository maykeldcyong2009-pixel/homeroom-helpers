import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Pinpoint } from "@/components/games/Pinpoint";
import { gameById } from "@/components/games/registry";

export const metadata: Metadata = { title: `${gameById("geo")!.name} · Games · Homeroom Helpers` };

export default function Page() {
  return (
    <>
      <Pinpoint />
      <Footer />
    </>
  );
}
