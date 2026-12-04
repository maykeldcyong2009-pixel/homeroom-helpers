import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-paper/50 px-5 py-8 text-sm text-ink-soft backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 text-center">
        <p className="flex items-center gap-2 font-semibold text-white">
          <Logo size={20} /> Homeroom Helpers
        </p>
        <p>Helpers can make mistakes, so double-check important facts. Every Helper here is free.</p>
      </div>
    </footer>
  );
}
