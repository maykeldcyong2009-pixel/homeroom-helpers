"use client";
/**
 * Gear button + small settings panel for the chat: Auto-pick, Team mode and
 * Token saver. The panel is a non-modal popover: Esc, clicking outside or
 * tabbing away closes it, and focus goes back to the gear.
 */
import { Gauge, Settings, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ChatSettings } from "@/lib/shared/types";

const OPTIONS: Array<{ key: keyof ChatSettings; label: string; help: string; Icon: LucideIcon }> = [
  { key: "auto", label: "Auto-pick", help: "Pick the best helper for each question.", Icon: Sparkles },
  { key: "team", label: "Team mode", help: "All helpers work together for the best answer (slower, uses more tokens).", Icon: Users },
  { key: "saver", label: "Token saver", help: "Short, to-the-point answers that use fewer tokens.", Icon: Gauge },
];

interface Props {
  settings: ChatSettings;
  onChange: (key: keyof ChatSettings, value: boolean) => void;
}

export function SettingsMenu({ settings, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const on = OPTIONS.filter((o) => settings[o.key]).length;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("[role=switch]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className="relative shrink-0"
      onBlur={(e) => {
        // Tabbing to something outside the panel closes it. A blur with no new
        // focus target is ignored: on iPhone Safari, tapping a button doesn't
        // focus it, so a tap on a switch would otherwise close the panel before
        // the tap lands. Taps outside are handled by the pointerdown listener.
        const next = e.relatedTarget as Node | null;
        if (open && next && !wrapRef.current?.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-ghost h-14 px-3"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((o) => !o)}
      >
        <Settings aria-hidden size={18} strokeWidth={1.75} />
        <span className="sr-only">Settings ({on} on)</span>
      </button>

      {open && (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="dialog"
          aria-labelledby={`${id}-title`}
          className="absolute top-full right-0 z-40 mt-2 w-[min(21rem,calc(100vw-1.5rem))] rounded-2xl border border-white/10 bg-panel/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl"
        >
          <h2 id={`${id}-title`} className="px-3 pt-2 pb-1 text-sm font-semibold text-white">Settings</h2>
          <ul className="flex flex-col">
            {OPTIONS.map(({ key, label, help, Icon }) => (
              <li key={key}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings[key]}
                  aria-describedby={`${id}-${key}-help`}
                  onClick={() => onChange(key, !settings[key])}
                  className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-white/5 focus-visible:bg-white/5"
                >
                  <Icon aria-hidden size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-soft" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-white">{label}</span>
                    <span id={`${id}-${key}-help`} className="mt-0.5 block text-xs leading-snug text-ink-soft">{help}</span>
                  </span>
                  <span
                    aria-hidden
                    className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${settings[key] ? "bg-chalk" : "bg-white/15"}`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform ${settings[key] ? "translate-x-4" : ""}`}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
