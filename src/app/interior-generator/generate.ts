import { LATTICE_SLOTS } from "@/components/lattice/slots";
import { fileToSpec, type ImportedObj, type UpAxis } from "@/components/lattice/types";

export type Mix = Record<string, number>;

export function readMix(rows: {name: string; percent: number}[]): Mix {
  const mix: Mix = {};
  for (const row of rows) {
    const slot = LATTICE_SLOTS.find(s => s.name.toLowerCase() === String(row.name).trim().toLowerCase());
    if (!slot || !Number.isFinite(row.percent) || row.percent < 0 || row.percent > 100 || slot.id in mix)
      throw Error("The ruleset contains an unknown typology, duplicate, or invalid percentage.");
    mix[slot.id] = row.percent;
  }
  return mix;
}

export function embeddedMix(text: string) {
  const block = text.match(/^#\s*Typology mix\s*\r?\n((?:#\s*- [^\n]+\n?)+)/im);
  if (!block) return {};
  const rows = [...block[1].matchAll(/^#\s*- (.+?):\s*([\d.]+)%\s*$/gm)];
  return readMix(rows.map(match => ({name: match[1], percent: Number(match[2])})));
}
