"use client";
/** Row of subject chips: Math, Writing, Science, History, Coding. */
import { SUBJECTS } from "@/lib/shared/subjects";
import { SubjectIcon } from "./icons";

export function SubjectBar({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div role="group" aria-label="Subject" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      <button type="button" className="chip shrink-0" aria-pressed={value === ""} onClick={() => onChange("")}>
        <SubjectIcon id="" size={16} /> Any subject
      </button>
      {SUBJECTS.map((s) => (
        <button key={s.id} type="button" className="chip shrink-0" aria-pressed={value === s.id} onClick={() => onChange(s.id)}>
          <SubjectIcon id={s.id} size={16} /> {s.name}
        </button>
      ))}
    </div>
  );
}
