from pathlib import Path
import json,hashlib
u=Path(__file__).resolve().parents[2]/'public/architectural-articulation/production-3.1/v1'
base=u.parents[1]/'production-3'/'v1'
def read(n,location=u):return json.loads((location/(n+'.json')).read_text(encoding='utf-8'))
def sha(m):return hashlib.sha256(m.read_bytes()).hexdigest()
v=read("Verification")
assert all((u/k).exists() and sha(u/k)==h for k,h in v['files'].items())
assert all((u/r['file']).is_file() for r in read("Review")['files'])
assert len(v['checks']['bands'])==6 and all(r['totalExcessFt3']==r['openSurfaceExcessFt2']==0 for r in v['checks']['bands'])
for n in ['Northern','Southern']:
 m=read(n);pre=read(n,base);a=read(n+'-access')
 assert m['previous']==pre['sha256']==sha(base/(n+'.glb'))
 for k in ['parent','polygon','scale','archive','sourceGeometry','datum','bands']:assert m[k]==pre[k],k
 assert all(r['primary'] and r['insideProgram'] and not r['tests'] for r in a['records']) and len(a['records'])==4
 assert all(abs(100*t['core']/t['gross']-t['pct'])<.01 for t in read(n+'-organization')['floors'])
 print(n,'access',len(a['records']),'primary,',sum(bool(t['options']) for t in a['samples']),'of',len(a['samples']),'bay probes')
for n in ('N072','S015','N008'):
 assert read(n+'-cuts')['lines']==read(n+'-cuts',base)['lines']
 for k in ('rect','outline','levels','angle'):assert read(n)['study'][k]==read(n,base)['study'][k]
 assert read(n+'-prior-evaluation')==read(n+'-furnished-evaluation',base)
 for t in ('saved','prior','developed','furnished'):
  r=read(n+'-'+t+'-evaluation')
  assert r['versions']==read(n+'-furnished-evaluation',base)['versions']
  assert all(r[k]['centralized'] is None for k in ('published','refined'))
 print(n,'planes, versions and pending grades verified')
print(len(v['files']),'checksums verified,',v['tracks'],'tracks')

# Drawing set and supplementary plan. Measured door records are unchanged.
from pypdf import PdfReader
court=read('Exchange-court')
links=court['exitLinks']
assert set(links)=={n+str(i) for n in 'NS' for i in range(1,5)}
openings=read('Openings')
for n in ('Northern','Southern'):
 assert len(openings[n])==4
 for row in openings[n]:
  assert row['publicProposal']==links[row['id']]
  assert row['outside']==row['publicProposal'][0]
  assert row['publicProposal'][-1][0]==1030
assert len(court['gradeTransitions'])==2 and len(court['planting'])==7
assert all(not any(v if isinstance(v,list) else [v]) for v in court['sampling'].values())
assert all(t['poses']>0 and t['offPavingSamples']==0 for t in court['templates'])
packet=PdfReader(u/'Interface.pdf')
for page in (packet.pages[2],packet.pages[4],PdfReader(u/'Ground.pdf').pages[0]):
 text=page.extract_text()
 for token in [*links,'Occupied interior','Arrival or lobby','Open steps','Planted terrace','Service area','Reserve area','Glazing','Stairs and lifts','Primary pedestrian','Exit route','fire exit door','Overhead or suspended','public way','Fire truck','service bay']:
  assert token in text,token
print('Verified both overall plans and master, 8 fire exits and street proposals, court sampling and vehicle templates')
