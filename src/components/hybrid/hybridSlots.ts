import type { Family } from "./analyzeHybrid";

export const families: Family[] = ["Lobby", "Gathering", "Hybrid"];
export const slots = families.flatMap(family => [1, 2, 3].map(number => ({
  family,
  id: family + "-" + number,
  label: (family === "Hybrid" ? "Workspace" : family) + " Hybrid " + number,
})));

export const proofSlots = slots.filter(slot => slot.family === 'Lobby' || slot.id === 'Gathering-1' || slot.id === 'Hybrid-1');
