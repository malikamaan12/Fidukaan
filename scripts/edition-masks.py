"""Precompute object occupancy for 3D reconstruction. No edited photos are saved."""
from pathlib import Path
import json, sys, time, numpy as np
import onnxruntime as ort
from PIL import Image
from scipy import ndimage as nd
root=Path('outputs/reconstruct')
masks=root/'masks'
masks.mkdir(exist_ok=True,parents=True)
opts=ort.SessionOptions()
opts.intra_op_num_threads=8
opts.inter_op_num_threads=1
session=ort.InferenceSession(str(root/'silhouette.onnx'),opts,providers=['CPUExecutionProvider'])
print('Input',session.get_inputs()[0].shape,flush=True)
items=json.loads(Path('outputs/reconstruct-refs.json').read_text(encoding='utf8'))
for i in list(map(int,sys.argv[1:])) or range(len(items)):
    if items[i]['authored']: continue
    f=masks/f'{i}.npy'
    if f.exists(): continue
    start=time.time()
    ref=Image.open('public'+items[i]['image']).convert('RGB')
    p=np.asarray(ref.resize((1024,1024)),dtype=np.float32)/255.
    x=np.moveaxis((p-[.485,.456,.406])/[.229,.224,.225],-1,0).astype('f')
    output=session.run(None,{session.get_inputs()[0].name:x[None]})[0][0,0]
    mask=output>(.5 if output.min()>=0 and output.max()<=1 else 0)
    labels,count=nd.label(mask)
    sizes=np.bincount(labels.ravel())
    sizes[0]=0
    mask=sizes[labels]>=max(180,sizes.max()*.003)
    y,x=np.where(mask)
    np.save(f,mask)
    print(i,items[i]['sku'],(x.min().item(),y.min().item(),x.max().item(),y.max().item()),round(mask.mean(),3),round(time.time()-start,2),flush=True)
