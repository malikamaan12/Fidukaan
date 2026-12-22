"""Blender 4.2 --background --factory-startup -t 5 --python scripts/studio-stills.py -- [edition numbers]
Run node scripts/export-editions.mjs before rendering. Only model data is read.
"""
import bpy, json, math, sys, pathlib, time
import numpy as np
from mathutils import Vector
from math import sin,cos
src=pathlib.Path('outputs/meshes')
dest=pathlib.Path('public/site/shop-media/turn')
dest.mkdir(exist_ok=True, parents=True)
args=sys.argv[sys.argv.index('--')+1:]
ids=list(map(int,args)) if args else sorted(int(f.stem) for f in src.glob('*.json'))
bpy.ops.wm.read_factory_settings(use_empty=True)
prefs=bpy.context.preferences.addons['cycles'].preferences
for backend in ['OPTIX','CUDA','HIP','METAL']:
    try:
        prefs.compute_device_type=backend
        prefs.get_devices()
        for dev in prefs.devices: dev.use=dev.type==backend
        if any(dev.use for dev in prefs.devices): break
    except TypeError: pass
else: backend='CPU'
print('Studio',backend,flush=True)

def new(obj,pos):
    bpy.context.collection.objects.link(obj)
    obj.location=pos
    return obj

def look(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()

def material(col,rough=.46,metal=0,emission=(0,0,0),vc=False):
    mat=bpy.data.materials.new('Satin')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    b=nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*col,1)
    b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    b.inputs['Specular IOR Level'].default_value=.29 if metal<.1 else .5
    b.inputs['Coat Weight'].default_value=.08
    b.inputs['Coat Roughness'].default_value=.32
    if vc:
        attr=nodes.new('ShaderNodeVertexColor')
        attr.layer_name='Pigment'
        mat.node_tree.links.new(attr.outputs[0],b.inputs[0])
    if max(emission)>0:
        b.inputs['Emission Color'].default_value=(*emission,1)
        b.inputs['Emission Strength'].default_value=2.0
    return mat

def lamp(p,energy,size,col,target=(0,0,0),point=False):
    data=bpy.data.lights.new('Light','POINT' if point else 'AREA')
    data.energy=energy
    data.color=col
    if point: data.shadow_soft_size=size
    else:
        data.shape='RECTANGLE'
        data.size=size
        data.size_y=size*1.32
    look(new(bpy.data.objects.new('Light',data),p),target)

for i in ids:
    start=time.time()
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.render.use_persistent_data=True
    scene.cycles.device='CPU' if backend=='CPU' else 'GPU'
    scene.cycles.samples=18
    scene.view_settings.exposure=-.32
    if backend=='OPTIX': scene.cycles.denoiser='OPTIX'
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=5
    scene.cycles.diffuse_bounces=3
    scene.cycles.sample_clamp_indirect=5
    scene.cycles.use_adaptive_sampling=True
    scene.cycles.adaptive_threshold=.035
    scene.render.resolution_x=scene.render.resolution_y=1600
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.quality=94
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    edition=json.loads((src/f'{i}.json').read_text())
    sku=edition['sku']
    w,h,d=edition['size']
    warm=len(edition['lights'])>0
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.06,.039,.025) if warm else (.48,.442,.397)
    lamp((-3,-3.4,4.8),140 if warm else 695,3.3,(1,.9,.8))
    lamp((2,2.4,2.9),95 if warm else 430,2.1,(1,.89,.71) if warm else (.94,.96,1))
    lamp((3.5,-2.5,1.9),29 if warm else 134,2.5,(.85,.92,1))
    for x,y,z,power in edition['lights']:
        lamp((x,-z,y),power*19,.065,(1,.39,.085),point=True)
    stream=np.fromfile(src/f'{i}.bin',dtype='f').reshape((-1,14))
    xyz=stream[:,[0,2,1]]
    xyz[:,1]*=-1
    normals=stream[:,[3,5,4]]
    normals[:,1]*=-1
    mesh=bpy.data.meshes.new('Edition')
    n=len(stream)
    mesh.vertices.add(n)
    mesh.vertices.foreach_set('co',xyz.ravel())
    mesh.loops.add(n)
    mesh.loops.foreach_set('vertex_index',np.arange(n,dtype=np.int32))
    mesh.polygons.add(n//3)
    mesh.polygons.foreach_set('loop_start',np.arange(0,n,3,dtype=np.int32))
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set('use_smooth',np.ones(n//3,dtype=bool))
    mesh.normals_split_custom_set_from_vertices(normals.tolist())
    cache={}
    indices=np.zeros(n//3,dtype=np.int32)
    cursor=0
    for count,col,emit,rough,metal,vc in edition['parts']:
        key=(tuple(col),tuple(emit),rough,metal,vc)
        if key not in cache:
            cache[key]=len(cache)
            mesh.materials.append(material(col,rough,metal,emit,vc))
        indices[cursor:cursor+count//3]=cache[key]
        cursor+=count//3
    if any(p[-1] for p in edition['parts']):
        rgba=np.ones((n,4),dtype='f')
        rgba[:,:3]=stream[:,6:9]
        mesh.color_attributes.new('Pigment','FLOAT_COLOR','POINT').data.foreach_set('color',rgba.ravel())
    mesh.polygons.foreach_set('material_index',indices)
    new(bpy.data.objects.new(sku,mesh),(0,0,0))
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-h/2-.0005))
    floor_mat=material((.09,.062,.044) if warm else (.598,.546,.507),.64)
    # Seamless sweep. Let the lit floor fade into the world at the horizon.
    nodes=floor_mat.node_tree.nodes
    links=floor_mat.node_tree.links
    norm=nodes.new('ShaderNodeVectorMath')
    norm.operation='LENGTH'
    links.new(nodes.new('ShaderNodeTexCoord').outputs['Object'],norm.inputs[0])
    fade=nodes.new('ShaderNodeMapRange')
    fade.inputs[1].default_value=1.43
    fade.inputs[2].default_value=4.9
    fade.interpolation_type='SMOOTHERSTEP'
    links.new(norm.outputs['Value'],fade.inputs[0])
    bg=nodes.new('ShaderNodeEmission')
    bg.inputs[0].default_value=(*scene.world.color,1)
    mix=nodes.new('ShaderNodeMixShader')
    links.new(fade.outputs[0],mix.inputs[0])
    links.new(nodes.get('Principled BSDF').outputs[0],mix.inputs[1])
    links.new(bg.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],nodes.get('Material Output').inputs[0])
    bpy.context.object.data.materials.append(floor_mat)
    camera=new(bpy.data.objects.new('Studio',bpy.data.cameras.new('Lens')),(0,0,0))
    scene.camera=camera
    camera.data.lens=68
    for side in [False,True]:
        a=edition['angle'] if not side else edition['angle']+(-.7 if d<.48 else .89)
        b=max(.235,edition['tilt']) if not side else (max(.32,b*.48) if b>.65 else min(.72,b+.205))
        forward=np.array([sin(a)*cos(b),-cos(a)*cos(b),sin(b)])
        right=np.array([cos(a),sin(a),0])
        up=np.cross(forward,right)
        proj=xyz@np.array([right,up,forward],dtype='f').T
        f=camera.data.lens/36
        target=np.zeros(3)
        for _ in range(3):
            dist=(np.abs(proj[:,:2])*2*f/.815+proj[:,2:]).max()
            screen=proj[:,:2]/(dist-proj[:,2:])
            dx,dy=(screen.min(axis=0)+screen.max(axis=0))*dist*.5
            target+=right*dx+up*dy
            proj[:,:2]-=(dx,dy)
        camera.location=target+forward*dist
        look(camera,target)
        scene.render.filepath=str((dest/(sku+('-side' if side else '')+'.webp')).resolve())
        bpy.ops.render.render(write_still=True)
    print('RENDERED',i,sku,round(time.time()-start,2),flush=True)
