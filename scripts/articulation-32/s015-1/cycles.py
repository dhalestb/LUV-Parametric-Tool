"""Python 3.13 + Blender / Cycles. Reopen the saved .blend to render the identical registered view."""
import bpy,sys,json,math,struct,hashlib
from mathutils import Vector
from pathlib import Path
import numpy as np
D=Path('public/architectural-articulation/production-3.2/v1/s015-1').resolve()
I=D/'illustrations';I.mkdir(exist_ok=True)
E=D/'evidence';E.mkdir(exist_ok=True)
M=D/'S015-Southern-Corner.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
p=bpy.context.preferences.addons['cycles'].preferences
p.compute_device_type='OPTIX';p.refresh_devices()
for dev in p.devices:dev.use=dev.type=='OPTIX'
sc.cycles.device='GPU'
sc.cycles.samples=8;sc.cycles.use_denoising=True
sc.cycles.max_bounces=6;sc.cycles.transparent_max_bounces=32
sc.cycles.diffuse_bounces=4;sc.cycles.sample_clamp_indirect=4
sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=.24
sc.world=bpy.data.worlds.new('Biscayne light')
sc.world.use_nodes=True
wn=sc.world.node_tree.nodes;wl=sc.world.node_tree.links
bg=wn.get('Background');bg.inputs[1].default_value=1.0
coords=wn.new('ShaderNodeTexCoord')
sep=wn.new('ShaderNodeSeparateXYZ')
wl.new(coords.outputs['Normal'],sep.inputs[0])
grad=wn.new('ShaderNodeMapRange');grad.inputs[1].default_value=-.145;grad.inputs[2].default_value=0
wl.new(sep.outputs[2],grad.inputs[0])
sky=wn.new('ShaderNodeMixRGB')
sky.inputs[1].default_value=(.16,.48,.94,1);sky.inputs[2].default_value=(.7,.84,1.05,1)
wl.new(grad.outputs[0],sky.inputs[0]);wl.new(sky.outputs[0],bg.inputs[0])
def line(src,dst):links.new(src,dst)
def material(key,h):
    m=bpy.data.materials.new(key)
    m.use_nodes=True
    global links
    links=m.node_tree.links;node=m.node_tree.nodes.new
    bs=m.node_tree.nodes.get('Principled BSDF')
    def setv(s,v):bs.inputs[s].default_value=v
    base=tuple((int(h[i:i+2],16)/255)**2.2 for i in (1,3,5))
    m.diffuse_color=(*base,1)
    setv('Base Color',(*base,1));setv('Roughness',.54)
    if key in ('glass','ice'):
        setv('Roughness',.06 if key=='glass' else .31)
        trans=node('ShaderNodeBsdfTransparent')
        trans.inputs[0].default_value=(.972,.992,.998,1)
        fres=node('ShaderNodeFresnel');fres.inputs[0].default_value=1.44
        power=node('ShaderNodeMath');power.operation='MULTIPLY_ADD'
        power.inputs[1].default_value= .22;power.inputs[2].default_value=.003 if key=='glass' else .029
        line(fres.outputs[0],power.inputs[0])
        mix=node('ShaderNodeMixShader')
        line(power.outputs[0],mix.inputs[0]);line(trans.outputs[0],mix.inputs[1]);line(bs.outputs[0],mix.inputs[2])
        line(mix.outputs[0],m.node_tree.nodes.get('Material Output').inputs[0])
        m.diffuse_color=(*base,.15)
    if key in ('steel','graphite','brass','guard'):setv('Metallic',.65);setv('Roughness',.29)
    if key=='light':setv('Emission Color',(1,.84,.62,1));setv('Emission Strength',4.5)
    if key.startswith('Person'):setv('Roughness',.76)
    wood=key in ('ash','timber','teak')
    if key in ['Bay','Promenade','Seawall','terrazzo','acoustic','fabric','retained','wall','partition','roof','limestone'] or wood:
        tc=node('ShaderNodeTexCoord')
        xyz=node('ShaderNodeVectorMath');xyz.operation='MULTIPLY'
        xyz.inputs[1].default_value=(18,1.7,17) if wood else (1,4,1) if key=='Bay' else (1,1,1)
        line(tc.outputs['Object'],xyz.inputs[0])
        noise=node('ShaderNodeTexNoise');line(xyz.outputs[0],noise.inputs[0])
        noise.inputs['Scale'].default_value=4 if wood or key=='Bay' else 90 if key=='terrazzo' else 19
        noise.inputs['Detail'].default_value=4
        a=.75 if wood or key in ('Bay','terrazzo') else .27
        mix=node('ShaderNodeMixRGB')
        mix.inputs[1].default_value=(*(v*(1-a) for v in base),1)
        mix.inputs[2].default_value=(*(v*(1+a*.8) for v in base),1)
        line(noise.outputs['Fac'],mix.inputs[0]);line(mix.outputs[0],bs.inputs[0])
        bump=node('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.009 if key=='Bay' else .00021
        bump.inputs['Strength'].default_value=.42 if key=='Bay' else .24
        line(noise.outputs['Fac'],bump.inputs['Height']);line(bump.outputs[0],bs.inputs['Normal'])
        if key=='Bay':setv('Roughness',.36);setv('Metallic',.045);setv('Specular IOR Level',.08)
        if key=='terrazzo':setv('Roughness',.32)
    return m
raw=M.read_bytes();n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);buf=memoryview(raw)[28+n:]
def acc(i):
    a=doc['accessors'][i]
    return np.frombuffer(buf,'<f4' if a['type']=='VEC3' else '<u4',offset=doc['bufferViews'][i]['byteOffset'],count=a['count']*(3 if a['type']=='VEC3' else 1)).reshape(-1,3)
def world(xyz):
    x,y,z=xyz;return Vector((x,-z,y))*.3048
mats={}
for o in doc['nodes']:
    key=o['extras']['material'];h=o['extras']['color']
    a=doc['meshes'][o['mesh']]['primitives'][0]
    v=acc(a['attributes']['POSITION'])[:,[0,2,1]].copy();v[:,1]*=-1;t=acc(a['indices'])
    mesh=bpy.data.meshes.new(o['name']);mesh.from_pydata(v.tolist(),[],t.tolist());mesh.update()
    if (key,h) not in mats:mats[key,h]=material(key,h)
    mesh.materials.append(mats[key,h])
    ob=bpy.data.objects.new(o['name'],mesh);sc.collection.objects.link(ob)
    if key.startswith('Person'):
        for poly in mesh.polygons:poly.use_smooth=True
    if key in ('ash','teak','timber','steel','brass','graphite','indigo','fabric'):
        mod=ob.modifiers.new('Edge highlight','BEVEL');mod.width=.003;mod.segments=3;mod.harden_normals=True
def light(name,kind,xyz,target,power,color,size):
    a=bpy.data.lights.new(name,kind);a.energy=power;a.color=color
    ob=bpy.data.objects.new(name,a);sc.collection.objects.link(ob);ob.location=world(xyz)
    ob.rotation_euler=(world(target)-world(xyz)).to_track_quat('-Z','Y').to_euler()
    if kind=='SUN':a.angle=size
    else:a.shape='DISK';a.size=size
light('Skylight','SUN',(8,5,-3),(0,0,0),3.8,(1,.86,.72),.08)
light('Window','AREA',(1246,10,-2468),(1234,4,-2459),205,(.78,.87,1),4)
light('Diffuse','AREA',(1228,9,-2472),(1236,5,-2458),98,(1,.89,.78),5)
for i,(x,z) in enumerate([(1235.62,-2459.66),(1216.55,-2455.46)]):
    light('Task '+str(i),'AREA',(x,10.18,z),(x,4,z),54,(1,.84,.64),1.85)
    light('Lining '+str(i),'AREA',(x,8.5,z),(x-1,7,z+4),22,(1,.82,.57),1.4)
    light('Ceiling '+str(i),'AREA',(x,13,z),(x,3,z),116,(1,.97,.93),3)
sc.view_settings.exposure=-.18
cameras={}
def camera(n,eye,yaw,pitch,hfov):
    a,b=map(math.radians,[yaw,pitch])
    at=Vector(eye)+Vector((math.sin(a)*math.cos(b),math.sin(b),-math.cos(a)*math.cos(b)))*45
    c=bpy.data.cameras.new(n);c.sensor_fit='HORIZONTAL';c.lens=18/math.tan(math.radians(hfov/2));c.clip_start=.025;c.clip_end=2400
    o=bpy.data.objects.new(n,c);sc.collection.objects.link(o);o.location=world(eye)
    o.rotation_euler=(world(at)-world(eye)).to_track_quat('-Z','Y').to_euler()
    cameras[n]=dict(eye=list(eye),at=list(at),fovHorizontalDeg=hfov,lensMm=c.lens)
camera('A',(1237,6.38,-2472),-173,-5,77)
camera('B',(1243,6.38,-2466),-133,-5,85)
camera('C',(1235,6.38,-2469),174,-4,82)
camera('D',(1243,6.38,-2471),-147,-4,75)
camera('L',(1244.1,6.38,-2471.7),-146,-2,73)
camera('M',(1246.8,6.38,-2469.45),-138,-4,75)
camera('N',(1241.65,6.38,-2471.9),-153,-4,70)
camera('P',(1245.15,6.38,-2470.1),-141,-4,69)
camera('Q',(1241.7,6.38,-2471.78),-148,-4,73)
camera('R',(1241.0,6.38,-2470.05),-146,-4,78)
camera('T',(1241.7,6.38,-2471.78),-147,-4,67)
mode=sys.argv[1]
chosen=sys.argv[2] if len(sys.argv)>2 else 'M'
sc.camera=bpy.data.objects[chosen]
sc.render.resolution_x=5400;sc.render.resolution_y=2290
sc.cycles.samples=52
(E/'Cameras.json').write_text(json.dumps(dict(model=M.name,sha256=hashlib.sha256(raw).hexdigest(),version=bpy.app.version_string,renderer='Cycles',selected=chosen,resolution=[5400,2290],coordinates='Project X/Z plan, Y elevation in feet. GLB metres. Blender X,-Z,Y in metres.',cameras=cameras),indent=2))
if mode in ('final','shore'):
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(D/'S015-Southern-Corner.blend'),compress=True)
for name in ([chosen] if mode=='final' else ['Shore','Bank'] if mode=='shore' else list(mode)):
    sc.camera=bpy.data.objects[name]
    sc.render.resolution_x,sc.render.resolution_y=(5400,2290) if mode=='final' else (2400,1320) if name in ('Shore','Bank') else (880,373)
    sc.cycles.samples=52 if mode=='final' else 12 if name in ('Shore','Bank') else 6
    sc.render.filepath=str(I/'S015-Handoff.png' if mode=='final' else E/(name+'.png'))
    bpy.ops.render.render(write_still=True)

