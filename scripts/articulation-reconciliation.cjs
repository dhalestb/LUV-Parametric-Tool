// Build the review from recovered measurements; this process never loads a design generator.
require('./ts-test-register.cjs');
const fs=require('node:fs'),path=require('node:path');
const {clusters}=require('../public/architectural-articulation/survey.json');
const height=require('../public/architectural-articulation/inherited-heights.json');
const register=require('../public/architectural-articulation/descriptor-register.json');
const {distribution,band,profiles,priority,forumValue,order,shortlist}=require('../src/components/articulation/investigation.ts');
const {developmentRecord}=require('../src/components/articulation/development.ts');
const {limitsAt}=require('../src/components/articulation/inheritance.ts');
const byId=new Map(register.forms.map(f=>[f.typology,f]));
const all=clusters.flatMap(c=>c.regions.map(r=>({r,c}))),assignment=distribution(all);
const dir=path.join(__dirname,'../public/architectural-articulation');
const names=[...profiles.map(p=>p.short),'Shared','Unassigned'];
const proposals=new Map(),matrix=[],schedule=[];
function study(f,sector,reason){
 const key=f.r.id+'/'+sector;
 if(proposals.has(key)){proposals.get(key).reason.push(reason);return;}
 const s=height.clusters.find(s=>s.id===f.c.id),source=byId.get(f.r.typology);
 proposals.set(key,{...developmentRecord(f,s,sector),reason:[reason],sourceEvaluation:{archive:register.manifestSha256,formId:source.formId,slot:source.slot,sourceFileSha256:source.sha256,descriptorRegister:'descriptor-register.json'},sourceInfluences:f.r.nearby.map(id=>({typology:id,sourceForm:byId.get(id)?.formId,territory:s.members.find(m=>m.typology===id)?.territory})),sourceComparison:{original:source.scores.map(s=>[s.id,s.score,s.version]),hybridMeasuredScores:null,actualClusterDescriptorScores:null,fieldObservations:['physicalField','geometryEvidence'],futureScores:null}});
}
for(const c of clusters){
 const fields=all.filter(f=>f.c===c);
 for(let i=0;i<5;i++){
   const ranked=priority(fields,[i],false),top=ranked[0];
   // Different-program opportunities must be actual measured fields, even when the
   // sector association is tentative. Keep candidates with substantial alteration in play.
   const alternate=ranked.find(f=>f.r.typology!==top.r.typology&&f.r.area>=100);
   matrix.push({cluster:c.name,sector:names[i],strongest:top.r.id,alternate:alternate?.r.id??null,gates:profiles[i].gate});
   study(top,i,'Highest Production 1 relative suitability in this aggregation');
   if(alternate)study(alternate,i,'Contrasting typology for a development-potential test');
 }
 for(const f of fields){
   const {r}=f,record=height.clusters.find(s=>s.id===c.id);
   schedule.push({field:r.id,cluster:c.name,levelBand:band(r,c.datum),elevationFeet:r.center[1],sampledAreaFeet2:r.area,condition:r.covered?'Sheltered':'Open',typology:r.typology,category:byId.get(r.typology).category,program:names[assignment.get(r.id)],bandAtCenter:limitsAt(record,r.center[0],r.center[2]).map(b=>b.role),sourceComponents:r.sources,verifiedNetArea:null});
 }
}
const anchors={N001:5,S001:3,S015:5,N072:4,N008:1};
for(const [id,sector] of Object.entries(anchors))study(all.find(f=>f.r.id===id),sector,'Retained initial study or positional candidate');
for(const f of shortlist(all))study(f,anchors[f.r.id]??Math.min(5,assignment.get(f.r.id)??5),'Positional shortlist');
const records=[...proposals.values()];
const data={production:'1A',geometryOperationsExecuted:0,register:'descriptor-register.json',constraints:'inherited-heights.json',
 profiles:profiles.map(p=>({name:p.name,conceptualPriorities:p.values,program:p.program,gate:p.gate})),overallInterpretation:[4,5,5,5,4],schedule,sectorComparisons:matrix,records};
fs.writeFileSync(path.join(dir,'development-records.json'),JSON.stringify(data));
const escape=v=>String(v??'Unresolved').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(head,body)=>'<div class="scroll"><table><thead><tr>'+head.map(c=>'<th>'+escape(c)+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(c=>'<td>'+escape(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const pathD=(rings,scale=1)=>rings.map(r=>'M'+r.map(([x,z])=>(x*scale)+','+(z*scale)).join('L')+'Z').join('');
const colors={street:'#ce9175',intermediate:'#e5c684',water:'#66b9ba'},map=require('../src/components/polygonExperiment/miami-height-regions.json');
function plan(s,inherited){
 const xs=s.polygon.map(p=>p[0]),zs=s.polygon.map(p=>p[1]);
 const box=[Math.min(...xs)-3,Math.min(...zs)-3,Math.max(...xs)-Math.min(...xs)+6,Math.max(...zs)-Math.min(...zs)+6].join(' ');
 const rings=inherited?s.bands.map(b=>[b.role,pathD(b.contours)]):map.regions.map(b=>[b.id,pathD(b.contours,s.model.scale)]);
 return '<figure><svg role="img" aria-label="'+s.name+' '+(inherited?'inherited':'source')+'" viewBox="'+box+'"><defs><clipPath id="z'+s.zoneOrder+inherited+'"><path d="'+pathD([s.polygon])+'"/></clipPath></defs><g '+(inherited?'':'clip-path="url(#z'+s.zoneOrder+inherited+')"')+'>'+rings.map(([role,d])=>'<path fill-rule="evenodd" fill="'+colors[role]+'" d="'+d+'"/>').join('')+'</g></svg><figcaption>'+(inherited?'Inherited regional contours':'Original source map clipped to the saved polygon')+'</figcaption></figure>';
}
const plans=height.clusters.map(s=>'<h3>'+s.name+'</h3><p>Saved polygon order '+s.zoneOrder+' · '+s.zoneId+' · '+s.id.slice(0,8)+'</p><div class="plans">'+plan(s,false)+plan(s,true)+'</div>').join('');
const limits=table(['Polygon','Region','Area ft²','Cap ft','Maximum ft','Remaining ft','Faces over'],height.clusters.flatMap(c=>c.bands.map(b=>[c.zoneOrder,b.role,fmt(b.area),b.cap,b.max.toFixed(3),Math.max(0,b.allowance).toFixed(3),b.highFaces])));
const rollup=new Map();
for(const row of schedule){const key=[row.cluster.split(' ')[0],row.levelBand,row.category,row.program,row.condition].join('|');rollup.set(key,(rollup.get(key)??0)+row.sampledAreaFeet2);}
const scheduleTable=table(['Cluster','Level band','Typology function','Provisional use','Cover','Sampled ft²'],[...rollup].sort().map(([k,v])=>[...k.split('|'),fmt(v)]));
const detailed=Object.entries(anchors).map(([id,sector])=>{const r=proposals.get(id+'/'+sector);return '<article><h3>'+id+' · '+escape(r.objective)+'</h3><p>'+escape(r.primary)+' · '+fmt(r.physicalField.areaFeet2)+' ft² · minimum headroom '+(r.physicalField.minClearHeightFeet??'open sky')+' · mean sight '+r.physicalField.meanSightFeet+' ft. Source elevations '+r.worldCenter.join(', ')+' ft. Sampled regional caps '+r.sampledCellCapsFeet.join(' / ')+' ft.</p><p>'+escape(r.specificTest)+'</p><p>'+escape(r.subtractive)+' '+escape(r.additive)+'</p><p>Retain '+escape(r.protectedCharacteristics.join('. '))+'. '+escape(r.validateAfter[0])+'</p></article>';}).join('');
const docs=fs.readFileSync(path.join(__dirname,'../docs/architectural-articulation/production-1a-template.html'),'utf8');
const blocks={plans,limits,detailed,schedule:scheduleTable,
 matrix:table(['Slot','Typology','OV','VC','CA','VI','CE'],register.forms.map(f=>[f.slot,f.name,...f.scores.map(s=>s.score?.toFixed(2)??'N/A')])),
 integrity:table(['Design','Site revision','Archive SHA-256','Architectural geometry hash'],height.clusters.map(s=>[s.id.slice(0,8),s.siteRevision,s.archiveSha256,s.geometryHash])),
 profiles:table(['Program','OV / VC / CA / VI / CE','Functional gate'],profiles.map(p=>[p.name,p.values.join(' / '),p.gate])),
 lineage:table(['Cluster','Typology','Territory allocation','Source count','Provenance'],height.clusters.flatMap(s=>s.members.map(m=>[s.name.split(' ')[0],m.name,m.allocatedPercent+'%',m.sourceCount,m.sourceEntry??m.territory]))),
 sectors:table(['Cluster','Sector','Existing relative fit','Contrasting development study','Unresolved requirement'],matrix.map(row=>[row.cluster.split(' ')[0],row.sector,row.strongest,row.alternate,row.gates])),
 evidence:table(['Field','Business','OV field area','VC mean sight','CA local walk samples','VI clear height','CE adjacent types'],Object.entries(anchors).map(([id,k])=>{const f=all.find(v=>v.r.id===id);return [id,names[k],f.r.area+' ft²',f.r.meanSight+' ft',f.r.walk.length,f.r.minHead===null?'Open to sky':f.r.minHead+' ft',f.r.nearby.join(', ')];}))};
fs.writeFileSync(path.join(dir,'production-1a.html'),docs.replace(/<!--(\w+)-->/g,(tag,key)=>blocks[key]??tag));
console.log(records.length+' development records; '+schedule.length+' field rows');
