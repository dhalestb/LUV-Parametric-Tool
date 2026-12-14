from pathlib import Path
import sys,json,hashlib,math,struct
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
d=source.OUT
a=d/'review'
v=source.V31
out=d/'b1'
out.mkdir(exist_ok=True)
def read(name,base=out):return json.loads((base/(name+'.json')).read_bytes())
def save(n,m): (out/(n+'.json')).write_bytes(json.dumps(m,separators=(',',':')).encode())
def old(n):return read(n,v)
land=read('Landscape',d)
names=['Northern','Southern']
ids=['S015','N072','N008']
