"use client";
/** Top bar: logo, page links and the Study Kit button. */
import { Columns2, Gamepad2, House, MessageSquare, Music, Youtube } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";
import { StudyKitButton } from "./study/StudyKit";

const LINKS = [
  { href: "/", label: "Home", Icon: House },
  { href: "/chat", label: "Study", Icon: MessageSquare },
  { href: "/compare", label: "Compare", Icon: Columns2 },
  { href: "/games", label: "Games", Icon: Gamepad2 },
  { href: "/music", label: "Music", Icon: Music },
  { href: "/videos", label: "Videos", Icon: Youtube },
];

export function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 h-16 border-b border-white/10 bg-paper/60 text-white backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-1 px-3 sm:px-5">
        <Link href="/" className="mr-auto flex items-center gap-2.5 rounded-lg" aria-label="Homeroom Helpers home">
          <Logo />
          <span className="hidden text-[15px] font-semibold tracking-tight min-[420px]:inline">Homeroom Helpers</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-0.5 sm:gap-1">
          {LINKS.map(({ href, label, Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium sm:px-2.5 lg:px-3 transition ${
                  active ? "bg-white/10 text-white" : "text-ink-soft hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon aria-hidden size={18} strokeWidth={1.75} />
                <span className="hidden lg:inline">{label}</span>
                <span className="sr-only lg:hidden">{label}</span>
              </Link>
            );
          })}
        </nav>
        <StudyKitButton />
      </div>
    </header>
  );
}
