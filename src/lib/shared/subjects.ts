import type { HelperTag } from "./types";

/** Subject quick-starts. Used on the home page, chat page and compare page. */
export interface Subject {
  id: string;
  name: string;
  emoji: string;
  /** Tailwind classes for the card accent. */
  accent: string;
  /** Extra instructions added to the Helper's system prompt. */
  promptHint: string;
  /** Example questions a student can tap. */
  starters: string[];
  /** Helpers with these tags are suggested first for this subject. */
  preferTags: HelperTag[];
}

export const SUBJECTS: Subject[] = [
  {
    id: "math",
    name: "Math",
    emoji: "➗",
    accent: "bg-linear-to-br from-emerald-400/25 to-emerald-400/5",
    promptHint:
      "The student is working on math. Show each step on its own line, write all math in LaTeX ($...$ inline, $$...$$ for display), and check the final answer. If it looks like homework, guide them with hints before revealing the full solution.",
    starters: [
      "Explain how to solve 2x + 7 = 19 step by step",
      "What's the difference between mean, median and mode?",
      "Help me understand the Pythagorean theorem with an example",
    ],
    preferTags: ["smart"],
  },
  {
    id: "writing",
    name: "Writing",
    emoji: "✍️",
    accent: "bg-linear-to-br from-amber-300/25 to-amber-300/5",
    promptHint:
      "The student wants help with writing. Give specific, kind feedback, suggest improvements with short examples, and help them keep their own voice. Don't rewrite their whole piece unless asked.",
    starters: [
      "Help me write a strong thesis statement about climate change",
      "How do I make my essay introduction more interesting?",
      "Check this paragraph for grammar: ",
    ],
    preferTags: ["fast"],
  },
  {
    id: "science",
    name: "Science",
    emoji: "🔬",
    accent: "bg-linear-to-br from-sky-400/25 to-sky-400/5",
    promptHint:
      "The student is studying science. Explain with everyday analogies, define key vocabulary, and suggest a simple experiment or diagram idea when helpful.",
    starters: [
      "How does photosynthesis work, in simple words?",
      "Why do objects fall at the same speed in a vacuum?",
      "Explain the parts of a cell like it's a city",
    ],
    preferTags: ["smart", "vision"],
  },
  {
    id: "history",
    name: "History",
    emoji: "🏛️",
    accent: "bg-linear-to-br from-rose-400/25 to-rose-400/5",
    promptHint:
      "The student is studying history. Give context (who, what, when, where, why), present multiple perspectives fairly, and suggest primary sources they could look up.",
    starters: [
      "What caused World War I? Give me the main reasons",
      "Make a timeline of the Roman Empire's key events",
      "Compare the American and French revolutions",
    ],
    preferTags: ["smart"],
  },
  {
    id: "coding",
    name: "Coding",
    emoji: "💻",
    accent: "bg-linear-to-br from-violet-400/25 to-violet-400/5",
    promptHint:
      "The student is learning to code. Use short, commented code blocks with the language named, explain what each part does, and encourage them to try running and changing it.",
    starters: [
      "Explain Python for-loops with a fun example",
      "Why is my JavaScript function returning undefined?",
      "Teach me what an array is, with a picture in words",
    ],
    preferTags: ["coding"],
  },
];

export function getSubject(id: string | null | undefined): Subject | undefined {
  return SUBJECTS.find((s) => s.id === id);
}
