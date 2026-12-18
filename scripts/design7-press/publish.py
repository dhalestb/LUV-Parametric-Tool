"""Publish only the three web tiers to a designated presentation checkout."""
from press import *
root=Path(sys.argv[1]).resolve()
assert (root/'public/presentation-assets/index.json').exists()
catalog=rd('Checkpoint/presentation-assets/index.json')
duplicate=ident(43)
for items in ('boards','pdfs'):
 catalog[items]=[x for x in catalog[items] if x['id']!=duplicate]
catalog['tabGroups']=[[key for key in group if key!=duplicate] for group in catalog['tabGroups']]
catalog['tabOrder']=[ident(n) for n in order]
assert catalog['tabOrder']==sum(catalog['tabGroups'],[])
catalog['press']={}
for no,n in enumerate(order,1):
 key=ident(n);entry=rd('Log/%02d.json'%no);pre=entry['preview']
 assert entry['id']==key and sha('Web/full/%02d.webp'%no)==entry['webSHA256']
 for x in catalog['boards']:
  if x['id']==key:x['title']=entry['title']
 for x in catalog['pdfs']:
  if x['id']==key:x['url']=pre
 if n in (15,16):
  for x in catalog[key]:
   if x['typology']=='vertical-void-lobby':x['url']=pre
 catalog['press'][key]={'number':no,'title':entry['title'],'preview':pre,'full':entry['web'],'thumb':entry['thumbnail'],'quality':entry['status']}
shutil.copytree('Web',root/'public/design7',dirs_exist_ok=True)
wr(root/'public/presentation-assets/index.json',catalog)
