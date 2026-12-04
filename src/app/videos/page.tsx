import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/Footer";
import { VideosView } from "@/components/videos/VideosView";

export const metadata: Metadata = { title: "Videos · Homeroom Helpers" };

export default function VideosPage() {
  return (
    <>
      {/* VideosView reads ?v=, ?q= and friends from the URL. */}
      <Suspense>
        <VideosView />
      </Suspense>
      <Footer />
    </>
  );
}
