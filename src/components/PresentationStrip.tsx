"use client";

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";
import { DEFAULT_GROUP_COLORS as defaultColors, stripStorageKey } from "./presentationGraphics";

const labels = defaultColors.map((_, i) => `Chapter ${i + 1}`);

export function chapterStyle(index: number): CSSProperties {
  return {
    "--chapter-color": `var(--strip-group-${index + 1}, #989ba3)`,
  } as CSSProperties;
}

function readColors(saved: string | null): string[] {
  const colors = saved?.split(",");
  return defaultColors.map((fallback, i) => {
    const color = colors?.[i];
    return color && /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
  });
}

export default function PresentationStrip({ board, publishedColors, presenting, ribbonRef }: {
  publishedColors?: string;
  board: string;
  presenting: boolean;
  ribbonRef: RefObject<HTMLDivElement | null>;
}) {
  // Apply the new palette even to boards with colors saved under the previous palette.
  const storageKey = stripStorageKey(board);
  const [colors, setColors] = useState(defaultColors);

  useLayoutEffect(() => {
    try { setColors(readColors(localStorage.getItem(storageKey) ?? publishedColors ?? null)); } catch { setColors(readColors(publishedColors ?? null)); }
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setColors(readColors(event.newValue ?? publishedColors ?? null));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey, publishedColors]);

  useLayoutEffect(() => {
    const ribbon = ribbonRef.current;
    if (!ribbon) return;
    colors.forEach((color, i) => {
      ribbon.style.setProperty(`--strip-group-${i + 1}`, color);
    });
    return () => colors.forEach((_, i) => {
      ribbon.style.removeProperty(`--strip-group-${i + 1}`);
    });
  }, [colors, ribbonRef]);

  function changeColor(index: number, value: string) {
    const next = colors.map((color, i) => i === index ? value : color);
    setColors(next);
    try { localStorage.setItem(storageKey, next.join(",")); } catch { /* Keep the live edit for this session. */ }
  }

  return <div hidden={presenting}>
    <fieldset className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <legend className="sr-only">Presentation strip colors for this board</legend>
      <span>Board strip</span>
      {labels.map((label, index) => <label key={label} className="flex items-center gap-1">
        {label}
        <input type="color" aria-label={label + " strip color"} value={colors[index]}
          className="h-6 w-8 cursor-pointer" onChange={event => changeColor(index, event.target.value)} />
      </label>)}
    </fieldset>
  </div>;
}
