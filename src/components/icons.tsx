/**
 * Simple line icons (Lucide) used across the site instead of emoji.
 * Icons are decorative: the text next to them carries the meaning, so they
 * are aria-hidden by default.
 */
import {
  Brain, Code, Eye, FlaskConical, Landmark, LayoutGrid, PenLine, Sigma, Users, Zap,
  type LucideIcon, type LucideProps,
} from "lucide-react";

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  math: Sigma,
  writing: PenLine,
  science: FlaskConical,
  history: Landmark,
  coding: Code,
};

/** Icon for a subject id ("" = any subject). */
export function SubjectIcon({ id, ...props }: { id: string } & LucideProps) {
  const Icon = SUBJECT_ICONS[id] ?? LayoutGrid;
  return <Icon aria-hidden strokeWidth={1.75} {...props} />;
}

/** Icons for the Helper filter chips. */
export const FILTER_ICONS: Record<string, LucideIcon> = {
  all: Users,
  fast: Zap,
  smart: Brain,
  vision: Eye,
  coding: Code,
};
