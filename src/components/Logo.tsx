/** The site mark: a small white tile with an "H". */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white font-semibold text-paper"
      style={{ width: size, height: size, fontSize: size * 0.55 }}
    >
      H
    </span>
  );
}
