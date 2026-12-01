"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

const defaultColors = ["#71beda", "#1293c2", "#073c52"];
const labels = ["Group 1", "Group 2", "Group 3"];

function readColors(saved: string | null): string[] {
  const colors = saved?.split(",");
  return colors?.length === 3 && colors.every(color => /^#[0-9a-f]{6}$/i.test(color))
    ? colors : defaultColors;
}

export default function PresentationStrip({ board, presenting, tabsRef }: {
  board: string;
  presenting: boolean;
  tabsRef: RefObject<HTMLDivElement | null>;
}) {
  const storageKey = "presentation-strip:" + board;
  const [colors, setColors] = useState(defaultColors);

  useLayoutEffect(() => {
    try { setColors(readColors(localStorage.getItem(storageKey))); } catch { /* Use the initial palette. */ }
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setColors(readColors(event.newValue));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    if (!tabs) return;
    colors.forEach((color, i) => tabs.style.setProperty(`--strip-group-${i + 1}`, color));
    return () => colors.forEach((_, i) => tabs.style.removeProperty(`--strip-group-${i + 1}`));
  }, [colors, tabsRef]);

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
