import type { Metadata } from "next";
import { ChatView } from "@/components/ChatView";

export const metadata: Metadata = { title: "Study · Homeroom Helpers" };

/** /chat?helper=<id>&subject=<math|writing|science|history|coding> */
export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <ChatView initialHelperId={one(sp.helper)} initialSubject={one(sp.subject)} />;
}
