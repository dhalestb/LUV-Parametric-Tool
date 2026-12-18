import styles from "./PresentationScreen.module.css";

// Outlined at 60 pt in Changeling Neo Regular so the viewer needs no installed fonts.
const titles = [
  "Namba Parks Site Study", "Geometry & Rules", "Prototypes to Clusters",
  "Próspera", "Site Plan & Office Life", "Fire Access & Egress",
  "Site Plan & Egress", "Office Life & Events",
];

export function titleIndex(group: number, ids: string[]) {
  if (group === 5 && ids.includes("prospera-office-vision") && ids.length === 1) return 7;
  return group;
}

// Square-cell outlines with the Intro wordmark's 0.72 width and 1/11 stroke.
const letterCycle = ["L", "U", "V"] as const;
type Letter = typeof letterCycle[number];
const letters: Record<Letter, [number, number][]> = {
  L: [
    [0,0], [3,0], [3,30], [25,30], [25,33], [1,33], [1,31], [0,31],
  ],
  U: [
    [0,0], [3,0], [3,30], [22,30], [22,0], [25,0], [25,29], [24,29], [24,31], [23,31],
    [23,33], [2,33], [2,31], [1,31], [1,29], [0,29],
  ],
  V: [
    [0,0], [4,0], [4,3], [5,3], [5,6], [6,6], [6,9], [7,9], [7,12], [8,12],
    [8,15], [9,15], [9,18], [10,18], [10,21], [11,21], [11,24], [12,24], [12,27], [13,27],
    [13,24], [14,24], [14,21], [15,21], [15,18], [16,18], [16,15], [17,15], [17,12], [18,12],
    [18,9], [19,9], [19,6], [20,6], [20,3], [21,3], [21,0], [25,0], [25,2], [24,2],
    [24,5], [23,5], [23,8], [22,8], [22,11], [21,11], [21,14], [20,14], [20,17], [19,17],
    [19,20], [18,20], [18,23], [17,23], [17,26], [16,26], [16,29], [15,29], [15,32], [14,32],
    [14,33], [11,33], [11,32], [10,32], [10,29], [9,29], [9,26], [8,26], [8,23], [7,23],
    [7,20], [6,20], [6,17], [5,17], [5,14], [4,14], [4,11], [3,11], [3,8], [2,8],
    [2,5], [1,5], [1,2], [0,2],
  ],
};

export function chapterTitleName(position: number, index: number) {
  return `Chapter ${position + 1}, ${index === 3 ? titles[index] : "Title"}`;
}

// Use the ink bounds after rotation. The corners of the V's original box
// extend much farther than its actual outline when tilted.
function letterViewBox(letter: Letter, angle: number, slot: number) {
  const size = 44;
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const xs = letters[letter].map(([x, y]) => x * cos - y * sin);
  const ys = letters[letter].map(([x, y]) => x * sin + y * cos);
  const left = slot === 1 ? Math.max(...xs) - size : Math.min(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const y = slot === 0 ? top : slot === 1 ? (top + bottom - size) / 2 : bottom - size;
  return [left, y, size, size].join(" ");
}

export default function PresentationTitle({ position, index }: { position: number; index: number }) {
  const order = letterCycle.map((_, slot) => letterCycle[(position + slot) % letterCycle.length]);
  return <section className={styles.title} aria-label={chapterTitleName(position, index)}>
    <div className={styles.wordmark} role="img" aria-label={order.join(" ")}>
      {order.map((letter, slot) => {
        // Each letter carries its own angle as it changes positions.
        const angle = (position + letterCycle.indexOf(letter)) * 15;
        return <svg key={letter} viewBox={letterViewBox(letter, angle, slot)}
          aria-hidden="true" fill="var(--accent-gold)">
          <polygon points={letters[letter].join(" ")} transform={`rotate(${angle})`} />
        </svg>;
      })}
    </div>
    <div className={styles.heading}>
      <div className={styles.number}>Chapter {String(position + 1).padStart(2, "0")}</div>
      <h1><img width="720" height="130" src={`/presentation-titles/${index + 1}.svg`} alt={titles[index]} /></h1>
    </div>
  </section>;
}
