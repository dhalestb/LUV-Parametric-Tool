import {useState} from 'react';
import register from '../../../public/architectural-articulation/descriptor-register.json';
import review from '../../../public/evaluations-50e47fa/centralized-source-review/comparison-matrix.json';
export function DescriptorRegister(){
 const [category,setCategory]=useState('All'),[id,setId]=useState('gathering-linear');
 const rows=register.forms.filter(r=>category==='All'||r.category===category);
 const row=rows.find(r=>r.formId===id)??rows[0];
 return <section className="aa-details"><h3>Original typology evaluations</h3><p>Official historical scores in the Phase 8 package, measured on its 15 checksum-verified OBJs. The workspace records use the packaged 20 ft tiles. Open Volume {register.openVolume}, suite {register.suite}. Study geometry, hybrid architecture and the client’s 1–5 priorities have separate identities.</p>
 <div className="aa-tools"><label>Typology category<select value={category} onChange={e=>setCategory(e.target.value)}>{['All','Gathering','Lobby','Workspace'].map(s=><option key={s}>{s}</option>)}</select></label><label>Source typology<select value={row.formId} onChange={e=>setId(e.target.value)}>{rows.map(r=><option key={r.formId} value={r.formId}>{r.name}</option>)}</select></label></div>
 <table><caption>Archived scores · 0–100</caption><thead><tr>{['Source','OV','VC','CA','VI','CE'].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.formId}><td><button className="aa-link" onClick={()=>setId(r.formId)}>{r.slot} · {r.name}</button></td>{r.scores.map(s=><td key={s.id}>{s.score?.toFixed(2)??'N/A'}</td>)}</tr>)}</tbody></table>
 <h4>{row.file}</h4><p>{row.formId} · {row.typology}</p><small>OBJ SHA-256 {row.sha256}</small>
 {row.scores.map(s=><details key={s.id}><summary>{s.name} · {s.version} · {s.outcome}</summary>{s.unavailable.map(u=><p key={u.name}>{u.name} · {u.reason}</p>)}<table><thead><tr><th>Measurement</th><th>Raw</th><th>Method</th></tr></thead><tbody>{s.components.map(m=><tr key={m.name}><td>{m.name}</td><td>{m.raw?.toFixed(3)??'Unavailable'} {m.units}</td><td>{m.formula} · {m.normalization}</td></tr>)}</tbody></table></details>)}
 <details><summary>Later source reviews and scale limits</summary><p>The integrated Evaluations code matches calibration c9a4705 and integration 0f3a575. The published Open Volume v4.7.0 calibration saturates at 400 ft² and 2,800 ft³. The client study asks for 7.5 ft clear height and includes courts. Record those measurements separately. For a cluster, report connected ft², clear width and height, sight distance, reachable floors and verified routes.</p>
 {review.map(r=><p key={r.filename}>{r.filename} · separate Z-up source {r.sourceSha256.slice(0,12)}. Later reviewed OV / VC / CA / VI: {[r.scores.openVolume,r.scores.visuallyConnected,r.scores.circulationActivated,r.scores.verticallyIntegrated].map(s=>s.score.toFixed(2)).join(' / ')}. Centralized unscored. {r.scores.centralized.reason}</p>)}</details></section>;
}
