/** Loading indicator: three softly pulsing dots and a label (respects reduced-motion). */
export function ScribbleLoader({ label = "Thinking…", small }: { label?: string; small?: boolean }) {
  return (
    <div role="status" className={`flex items-center gap-3 ${small ? "py-1" : "py-4"}`}>
      <span aria-hidden className="flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className="loader-dot h-1.5 w-1.5 rounded-full bg-white" style={{ animationDelay: `${i * 0.16}s` }} />
        ))}
      </span>
      <span className="text-sm text-ink-soft">{label}</span>
    </div>
  );
}
