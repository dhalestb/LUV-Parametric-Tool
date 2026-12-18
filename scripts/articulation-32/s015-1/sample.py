import numpy as np, math
def exhibit(box,tube,dial):
    for i,x in enumerate([-2.3,0,2.3]):
        tag='Sensor construction '+str(i+1)
        box(tag,'paper',x,6.985,3.6,2.11,1.87,.039)
        def line(*p,mat='graphite',r=.012):
            for a,b in zip(p,p[1:]):tube(tag,mat,(x+a[0],6.99+a[1],3.57),(x+b[0],6.99+b[1],3.57),r)
        def ring(u,y,r,h):
            line(*[(u+r*math.cos(t),y+h*math.sin(t)) for t in np.linspace(0,math.pi*2,40)])
        if i==0:
            ring(0,.03,.79,.41);ring(0,.03,.7,.327)
            for u in [-.36,0,.36]:ring(u,.03,.122,.122)
            line((-.78,-.36),(-.78,-.55),(.78,-.55),(.78,-.36),r=.007)
        if i==1:
            for y in [-.41,.02,.45]:
                line((-.79,y),(-.3,y-.19),(.79,y+.01),(.3,y+.2),(-.79,y),(-.79,y-.09),(-.3,y-.28),(.79,y-.08),(.79,y+.01))
                line((-.3,y-.19),(-.3,y-.28))
                if y>0:ring(0,y,.245,.08)
            for u in [-.57,.5]:line((u,.56),(u,-.53),mat='teak',r=.007)
        if i==2:
            line((-.77,.44),(.77,.44),(.77,-.27),(-.77,-.27),(-.77,.44))
            for u in [-.51,-.27,-.03,.21,.45]:
                line((u,.44),(u,.23),(u+.12,.23),(u+.12,.44))
            line((-.61,.07),(.61,.07),(.61,-.16),(-.61,-.16),(-.61,.07))
            line((-.77,-.33),(-.77,-.52),(.77,-.52),(.77,-.33),r=.007)
        line((-.83,.747),(-.53,.747),mat='teak',r=.024)
        line((-.83,-.76),(.1,-.76),mat='ocean')
        line((.59,-.76),(.82,-.76))
    for j in range(5):dial('Keyed storage',-3.1+j*1.55,3.47,2.85,.07)
def device(box,tube):
    tag='Optical sensor and cradle'
    box(tag,'graphite',.36,3.072,-1.30,1.31,.084,.89)
    box(tag,'jade',.36,3.13,-1.30,1.23,.04,.83)
    for i in [-1,1]:
        tube(tag,'ceramic',(.36+i*.38,3.15,-1.31),(.36+i*.38,3.61,-1.31),.205)
    box(tag,'ceramic',.36,3.38,-1.31,.76,.46,.41)
    box(tag,'sign',.36,3.62,-1.31,.55,.02,.29)
    for x in [.105,.36,.615]:
        for z,r,m in [(-1.52,.114,'steel'),(-1.54,.089,'graphite'),(-1.56,.061,'ocean'),(-1.58,.027,'glass')]:
            tube(tag,m,(x,3.37,z+.025),(x,3.37,z),r)
    for j in range(4):box(tag,'brass',.23+.08*j,3.637,-1.31,.04,.01,.18)
def pose(parts,seed,world,pilot,mo,ctr,u,l,y,skin,cloth):
    # Rotate the head down around the base of the skull, then bend each arm to its point of contact.
    from math import cos,sin
    ang=.55 if seed==3 else .48
    for v,t,c in [parts[10],parts[11],*[q for q in parts[21:] if len(q[0])<500 and len(q[0])!=120]]:
        q=v-ctr;v+=np.outer(q@u,(cos(ang)-1)*u-sin(ang)*y)+np.outer(q@y,(cos(ang)-1)*y+sin(ang)*u)+.052*u-.04*y
    if seed==3: poses=[((-.95,3.52,-1.57),(-.183,3.664,-1.42),(.11,3.604,-1.32)),((-1.44,3.065,-2.76),(-1.2,3.28,-2.01),(-1.17,3.14,-1.70))]
    else: poses=[((1.61,3.04,-2.75),(1.44,3.71,-2.55),(1.45,4.08,-2.43)),((1.14,3.36,-1.63),(.93,3.39,-1.66),(.73,3.32,-1.49))]
    for j,(elbow,wrist,tip) in enumerate(poses):
        k=13+j*4;a=parts[k][0][-2];b,w,d=[world(1,*v) for v in (elbow,wrist,tip)]
        if seed==4 and j==1:b=world(1,1.64,3.24,-1.63)
        if seed==4 and j==0:d=ctr+u*.275-y*.32;w=d-u*.025-y*.295
        parts[k]=(*pilot.limb(a,b,.23,.158,n=26),cloth)
        parts[k+1]=(*pilot.limb(b,w,.15,.088,n=22),cloth)
        parts[k+2]=(*pilot.ellipsoid(b,(.153,.156,.154),20,12),cloth)
        parts[k+3]=(*pilot.ellipsoid((w+d)*.5,(.119,.075,.113),20,14),skin)
        parts.append((*pilot.ellipsoid(a,(.23,.232,.234),20,14),cloth))
        parts.append((*pilot.limb(w*.83+b*.17,w*.94+b*.06,.115,.113,n=20),mo.rgb('#374049')))
        parts.append((*pilot.limb(w,(w+d)*.5,.083,.09,n=18),skin))
        side=np.cross(d-w,y);side/=np.linalg.norm(side)
        for t in range(4):
            offset=(t-1.5)*.045*side
            parts.append((*pilot.limb((w+d)*.5+offset,d+offset-.016*abs(t-1)*u,.027,.019,n=10),skin))
    for idx in [3,7]:
        v=parts[idx][0];v[:,1]+=world(1,0,.03,0)[1]-v[:,1].min()
