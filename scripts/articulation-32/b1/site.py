from common import *
p,t,k,m,_=source.context()
f=t[np.array([x['trail'][1]=='Site' for x in m])[k]]
idx,t=np.unique(f,return_inverse=True)
save('Site',dict(positions=p[idx].flatten().tolist(),indices=t.flatten().tolist()))
