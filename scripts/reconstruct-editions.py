"""Reconstruct product geometry with VAST TripoSG. No remote inference.
Use the pinned upstream source and model weights recorded in the studio notes.
"""
import os,sys,time,json
from pathlib import Path
root=Path('outputs/reconstruct')
code=root/'TripoSG-fc5c40990181e2a756c4e0b1c2f4d6b5202faf8c'
sys.path[:0]=[str(root/'inference'),str(code)]
os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',HF_HUB_DISABLE_PROGRESS_BARS='1')
# Windows has no diso wheel. Keep the reference sparse decoder, then extract
# its zero surface with Lewiner marching cubes on CPU instead of CUDA DMC.
util=code/'triposg/inference_utils.py'
text=util.read_text(encoding='utf8')
if 'from diso import DiffDMC' in text:
    text=text.replace('from diso import DiffDMC','').replace('num_chunks: int = 10000','num_chunks: int = 45000')
    text=text[:text.index('        dmc = DiffDMC')] + """        volume = grid_logits.float().cpu().numpy()
        vertices, faces, _, _ = measure.marching_cubes(volume, 0., method='lewiner', mask=np.isfinite(volume))
        keep=np.isfinite(vertices).all(axis=1)
        faces=faces[keep[faces].all(axis=1)]
        vertices[~keep]=0.
        vertices = vertices / (volume.shape[0]-1) * bbox_size + bbox_min
""" + text[text.index('        mesh_v_f = (vertices.astype',text.index('        dmc = DiffDMC')):]
    util.write_text(text,encoding='utf8')
import torch
import numpy as np
import trimesh
from PIL import Image
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
torch.set_num_threads(4)
print('Loading',flush=True)
pipe=TripoSGPipeline.from_pretrained(str(root/'weights'),torch_dtype=torch.float16,local_files_only=True).to('cuda')
pipe.set_progress_bar_config(disable=True)
print('Ready',flush=True)
items=json.loads(Path('outputs/reconstruct-refs.json').read_text(encoding='utf8'))
folder=root/'raw'
folder.mkdir(exist_ok=True)
pending=list(map(int,sys.argv[1:])) or [i for i,item in enumerate(items) if not item['authored'] and not (folder/f'{i}.ply').exists()]
wait=0
while pending:
    i=next((j for j in pending if (root/f'masks/{j}.npy').exists()),None)
    if i is None:
        time.sleep(2);wait+=1
        if wait>120: raise RuntimeError(pending)
        continue
    wait=0
    pending.remove(i)
    start=time.time()
    mask=np.load(root/f'masks/{i}.npy')
    y,x=np.nonzero(mask)
    size=int(max(np.ptp(x),np.ptp(y))*1.2)
    cx,cy=(x.min()+x.max())//2,(y.min()+y.max())//2
    # Square, padded object input for DinoV2. The storefront image is untouched.
    px=np.asarray(Image.open('public'+items[i]['image']).convert('RGB').resize((1024,1024)))
    data=np.full((size,size,3),255,dtype=np.uint8)
    data[y-cy+size//2,x-cx+size//2]=px[y,x]
    with torch.inference_mode():
        out=pipe(image=Image.fromarray(data),generator=torch.Generator(device='cuda').manual_seed(int(os.getenv('SEED','42'))),
                 num_inference_steps=int(os.getenv('STEPS','22')),guidance_scale=7.,use_flash_decoder=True,flash_octree_depth=int(os.getenv('DEPTH','8')))
    mesh=out.meshes[0]
    mesh.remove_unreferenced_vertices()
    mesh.export(folder/f'{i}.part',file_type='ply')
    (folder/f'{i}.part').replace(folder/f'{i}.ply')
    print('SURFACE',i,items[i]['sku'],len(mesh.faces),np.round(mesh.extents,3),round(time.time()-start,2),flush=True)
