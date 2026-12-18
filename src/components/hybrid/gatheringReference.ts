import { slotById } from "../lattice/slots";
import type { Fit } from "./analyzeHybrid";

// The SOM reports each share to one decimal place. Preserve its rounding.
export const gatheringOne = {
  source: "Hybrid stats.jpeg",
  shares: [
    ["G1", "FeetStepped", 34.7],
    ["G5", "FeetLinear", 23.8],
    ["G2", "FeetVoid", 17.2],
    ["G4", "FeetRoom", 12.4],
    ["G3", "FeetPlate", 11.8],
  ],
  criteria: {
    "Open Volume": 60.9,
    "Visually Connected": 60.9,
    "Circulation Activated": 86.7,
    "Vertically Integrated": 65.1,
    "Centralized": 68.8,
  },
  cellSize: "20³",
  map: "12 × 12",
} as const;

export function referenceFits(reference: typeof gatheringOne): Fit[] {
  return reference.shares.map(([code, label, percent]) => ({
    name: slotById(code)!.name,
    percent,
    evidence: [`${reference.source} · ${label} ${percent}%`],
  }));
}
