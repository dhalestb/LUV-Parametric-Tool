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
const letters = {
  L: "M0 0H3V30H25V33H1V31H0Z",
  U: "M0 0H3V30H22V0H25V29H24V31H23V33H2V31H1V29H0Z",
  V: "M0 0H4V3H5V6H6V9H7V12H8V15H9V18H10V21H11V24H12V27H13V24H14V21H15V18H16V15H17V12H18V9H19V6H20V3H21V0H25V2H24V5H23V8H22V11H21V14H20V17H19V20H18V23H17V26H16V29H15V32H14V33H11V32H10V29H9V26H8V23H7V20H6V17H5V14H4V11H3V8H2V5H1V2H0Z",
};

const rotations = [0, 15, 30, 45, 60, 90];

export function chapterTitleName(index: number) {
  return `Chapter ${index + 1}, ${index === 3 ? titles[index] : "Title"}`;
}

export default function PresentationTitle({ group, index }: { group: number; index: number }) {
  const letter = (["L", "U", "V"] as const)[Math.floor(group / 2)];
  return <section className={styles.title} aria-label={chapterTitleName(group)}>
    <svg className={styles.letter} viewBox="-22 -22 44 44" aria-hidden="true">
      <path transform={`rotate(${rotations[group]}) translate(-12.5 -16.5)`} fill="var(--accent-gold)" d={letters[letter]} />
    </svg>
    <div className={styles.heading}>
      <div className={styles.number}>Chapter {String(group + 1).padStart(2, "0")}</div>
      <h1><img width="720" height="130" src={`/presentation-titles/${index + 1}.svg`} alt={titles[index]} /></h1>
    </div>
  </section>;
}
