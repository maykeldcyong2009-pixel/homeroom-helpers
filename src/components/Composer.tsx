"use client";
/**
 * The "write your question" box: auto-growing textarea, pictures (picture button,
 * phone camera, paste or drag-and-drop, up to 4), Send and Stop.
 *
 * Every Helper can take pictures: Helpers with vision look at them directly, the
 * others get notes from a picture-reading Helper (see pictureReader.ts).
 */
import { ArrowUp, ImagePlus, Square, X } from "lucide-react";
import { useRef, useState } from "react";
import { fileToSmallDataUrl } from "@/lib/client/image";
import { MAX_IMAGES } from "@/lib/shared/types";

interface Props {
  onSend: (text: string, images: string[]) => void;
  onStop?: () => void;
  busy?: boolean;
  /** Does the Helper look at pictures itself? (Only changes the hint text.) */
  canSee: boolean;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
}

export function Composer({ onSend, onStop, busy, canSee, placeholder, value, onChange }: Props) {
  const [images, setImages] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const text = value.trim();
    if ((!text && images.length === 0) || busy) return;
    onSend(text, images);
    setImages([]);
    setNote(null);
  };

  /** Shrink and add pictures, up to MAX_IMAGES in total. */
  const addFiles = async (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (pics.length === 0) {
      if (files.length) setNote("That file isn't a picture. Try a photo or screenshot.");
      return;
    }
    const room = MAX_IMAGES - images.length;
    if (room <= 0) {
      setNote(`You can add up to ${MAX_IMAGES} pictures.`);
      return;
    }
    try {
      const urls = await Promise.all(pics.slice(0, room).map((f) => fileToSmallDataUrl(f)));
      setImages((cur) => [...cur, ...urls].slice(0, MAX_IMAGES));
      setNote(pics.length > room ? `Only ${MAX_IMAGES} pictures fit, so the extras were left out.` : null);
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addFiles([...e.dataTransfer.files]);
      }}
    >
      {images.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <ul className="flex flex-wrap gap-2" aria-label="Pictures to send">
            {images.map((src, i) => (
              <li key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                <img src={src} alt={`Picture ${i + 1}`} className="h-20 w-20 rounded-lg border border-ink/10 object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((cur) => cur.filter((_, j) => j !== i))}
                  className="absolute -top-2 -right-2 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper bg-white text-paper shadow"
                  aria-label={`Remove picture ${i + 1}`}
                >
                  <X aria-hidden size={14} strokeWidth={2.5} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-soft">
            {canSee
              ? "This Helper will look at your pictures."
              : "A picture-reading Helper will take notes on your pictures for this Helper."}
          </p>
        </div>
      )}
      {note && (
        <p className="text-sm font-medium text-amber-200" role="status">
          {note}
        </p>
      )}
      <div
        className={`flex items-end gap-2 rounded-2xl border bg-panel/80 p-2 backdrop-blur-md focus-within:border-white/30 ${
          dragging ? "border-dashed border-white/40 bg-white/10" : "border-white/10"
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void addFiles([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-white/10 hover:text-white disabled:opacity-40"
          aria-label={`Add pictures (${images.length} of ${MAX_IMAGES})`}
          title="Add a photo of your work (or paste / drop one here)"
          onClick={() => fileRef.current?.click()}
          disabled={images.length >= MAX_IMAGES}
        >
          <ImagePlus aria-hidden size={20} strokeWidth={1.75} />
        </button>
        <label className="flex-1">
          <span className="sr-only">Your question</span>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter makes a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            onPaste={(e) => {
              const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
              if (files.length) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            rows={1}
            placeholder={dragging ? "Drop your pictures here…" : (placeholder ?? "Ask your Helper anything…")}
            className="block max-h-48 min-h-11 w-full resize-none bg-transparent px-1 py-2.5 text-base leading-6 text-ink placeholder:text-ink-soft/80 focus:outline-none focus-visible:outline-none [field-sizing:content]"
          />
        </label>
        {busy && onStop ? (
          <button type="button" onClick={onStop} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-paper hover:bg-white/90" aria-label="Stop">
            <Square aria-hidden size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-paper transition hover:bg-white/90 disabled:bg-white/15 disabled:text-ink-soft"
            disabled={!value.trim() && images.length === 0}
            aria-label="Send"
          >
            <ArrowUp aria-hidden size={20} strokeWidth={2.25} />
          </button>
        )}
      </div>
    </form>
  );
}
