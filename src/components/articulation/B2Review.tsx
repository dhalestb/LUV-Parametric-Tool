import './campus.css';

// Production 3.2 B2: N072 waterfront edge pilot. Sheets, exports and checks are static files under public/.
const base = '/architectural-articulation/production-3.2/v1/b2/';
const sheets: [string, string][] = [
  ['B2-01-N072-Furnished-Plan', 'Furnished plan, mezzanine and proposed evening use'],
  ['B2-02-N072-Occupied-Section', 'Occupied section through the consultation room and the stair'],
  ['B2-03-N072-View-to-the-Bay', 'Eye-level view from the stair foot toward the bay'],
];

export default function B2Review() {
  return <section className="campus" data-b2-review>
    <header className="campus-title"><div><small>Production 3.2 B2 pilot</small><h3>N072 Northern waterfront edge</h3></div>
      <span>For review. P1, P2 and the evening use are proposals; the saved model is unchanged.</span></header>
    <p className="campus-links"><a href={base + 'sheets/B2-N072-Review.pdf'}>Combined review PDF</a> · <a href={base + 'B2-N072-package.zip'} download>InDesign package (IDML and Links)</a> · <a href={base + 'Checks.json'}>Plan checks</a> · <a href={base + 'Verification.json'}>Export measurements</a></p>
    {sheets.map(([file, title]) => <figure key={file} style={{ margin: '1rem 0' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={base + 'sheets/' + file + '.webp'} alt={title} width={3300} height={1650} style={{ width: '100%', height: 'auto', background: '#000' }} />
      <figcaption>{title} · <a href={base + 'sheets/' + file + '.pdf'}>Vector PDF</a> · <a href={base + 'sheets/' + file + '.png'} download>Print PNG 6600 × 3300</a> · <a href={base + 'sheets/' + file + '.webp'} download>WebP 3300 × 1650</a></figcaption>
    </figure>)}
  </section>;
}
