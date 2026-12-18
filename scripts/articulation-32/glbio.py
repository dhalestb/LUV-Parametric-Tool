import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read(path):
    b=open(path,'rb').read(); assert b[:4]==b'glTF'
    off=12; js=None; bin_=None
    while off<len(b):
        n,t=struct.unpack_from('<II',b,off); off+=8
        if t==0x4E4F534A: js=json.loads(b[off:off+n])
        elif t==0x004E4942: bin_=memoryview(b)[off:off+n]
        off+=n
    return js,bin_
def acc(js,bin_,i):
    a=js['accessors'][i]; bv=js['bufferViews'][a['bufferView']]
    o=bv.get('byteOffset',0)+a.get('byteOffset',0); n=NC[a['type']]; dt=CT[a['componentType']]
    stride=bv.get('byteStride')
    if stride and stride!=np.dtype(dt).itemsize*n:
        raw=np.frombuffer(bin_,dtype=np.uint8,count=stride*a['count'],offset=o).reshape(a['count'],stride)[:,:np.dtype(dt).itemsize*n]
        return np.ascontiguousarray(raw).view(dt).reshape(a['count'],n)
    return np.frombuffer(bin_,dtype=dt,count=a['count']*n,offset=o).reshape(a['count'],n)
