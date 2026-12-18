from common import *
# Copy just three retiled buffers into the existing site. Match every source vertex first.
def parts(j):
 return {n['extras']['material']:j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION'] for n in j['nodes'] if n.get('extras',{}).get('material') in ('drive','crossing','tactile')}
j,b=glbio.read(a/'Miami-site.glb')
orig,bb=glbio.read(a/'Landscape.glb')
new,cc=glbio.read(out/'Landscape.glb')
buf=bytearray(b)
for mat,i in parts(j).items():
 k=parts(orig)[mat];pos=glbio.acc(j,buf,i)
 assert np.array_equal(pos,glbio.acc(orig,bb,k))
 pos[:]=glbio.acc(new,cc,k)
 j['accessors'][i].update(min=pos.min(0).tolist(),max=pos.max(0).tolist())
js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
file=out/'Miami-site.glb'
file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(buf),len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
rev=read('Review')
rev['combined']=dict(file='../../production-3.2/v1/b1/Miami-site.glb',sha256=hashlib.sha256(file.read_bytes()).hexdigest())
save('Review',rev)
j,b=glbio.read(file)
for mat,i in parts(j).items():assert np.array_equal(glbio.acc(j,b,i),glbio.acc(new,cc,parts(new)[mat]))
print(rev['combined'])
