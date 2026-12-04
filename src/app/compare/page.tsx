import type { Metadata } from "next";
import { CompareView } from "@/components/CompareView";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { title: "Compare Helpers · Homeroom Helpers" };

export default function ComparePage() {
  return (
    <>
      <CompareView />
      <Footer />
    </>
  );
}
