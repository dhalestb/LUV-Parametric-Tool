import './campus.css';

// Production 3.2 B2.1: N072 presentation boards for a first-time reviewer. Static files under public/; the B2 entry is kept unchanged.
const base = '/architectural-articulation/production-3.2/v1/b2-1/';
const sheets: [string, string][] = [
  ['N072-01-Ground-Plan', 'Ground plan: where designers work, meet clients and gather, with the mezzanine and an evening review'],
  ['N072-02-Studio-Section', 'Studio section from the street to the bay, the stair to the mezzanine and the proposed waterfront edge'],
  ['N072-03-Inside-the-Studio', 'Inside the studio, from the foot of the stair toward the bay'],
];

export default function B21Review() {
  return <section className="campus" data-b21-review>
    <header className="campus-title"><div><small>Production 3.2 B2.1</small><h3>N072 · Bay edge presentation</h3></div>
      <span>For review. The paving to the seawall and the evening use are proposals awaiting approval.</span></header>
    <p className="campus-links"><a href={base + 'sheets/N072-Studio-Boards.pdf'}>All three boards (PDF)</a> · <a href={base + 'N072-Studio-package.zip'} download>InDesign package (INDD, IDML and Links)</a></p>
    {sheets.map(([file, title]) => <figure key={file} style={{ margin: '1rem 0' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={base + 'sheets/' + file + '.webp'} alt={title} width={3300} height={1650} style={{ width: '100%', height: 'auto', background: '#000' }} />
      <figcaption>{title} · <a href={base + 'sheets/' + file + '.pdf'}>Vector PDF</a> · <a href={base + 'sheets/' + file + '.png'} download>Print PNG 6600 × 3300</a> · <a href={base + 'sheets/' + file + '.webp'} download>WebP 3300 × 1650</a></figcaption>
    </figure>)}
  </section>;
}
