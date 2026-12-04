"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Copies text to the clipboard and says "Copied!" for a moment. */
export function CopyButton({ text, label = "Copy", small, dark }: { text: string; label?: string; small?: boolean; dark?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers / insecure origins: fall back to a hidden textarea.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const tone = dark ? "bg-white/15 text-white hover:bg-white/25" : "border border-white/10 bg-white/5 text-ink hover:bg-white/10";
  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition ${tone} ${small ? "min-h-9 px-2.5 text-xs" : "min-h-11 px-3 text-sm"}`}
      aria-label={label}
    >
      {copied ? <Check aria-hidden size={15} /> : <Copy aria-hidden size={15} />}
      <span aria-live="polite">{copied ? "Copied!" : label}</span>
    </button>
  );
}
