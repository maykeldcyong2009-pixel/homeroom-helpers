import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { VideosView } from "@/components/videos/VideosView";

export const metadata: Metadata = { title: "Videos · Homeroom Helpers" };

export default function VideosPage() {
  return (
    <>
      <VideosView />
      <Footer />
    </>
  );
}
