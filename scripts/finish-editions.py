"""Prepare the reconstructed surfaces for phones and the offline studio.
Run after reconstruct-editions.py. Requires meshoptimizer and fast-simplification.
The camera is solved from the foreground silhouette. Only visible vertices are
colour-sampled. Back surfaces inherit nearby pigments in object space.
"""
import os,sys,math,time,json,struct
from pathlib import Path
root=Path('outputs/reconstruct')
sys.path.insert(0,str(root/'deps'))
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
import trimesh, cv2, fast_simplification as fs, meshoptimizer as opt
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.optimize import minimize
from math import sin, cos, pi
cv2.setNumThreads(2)
dest=Path('public/site/shop-media/models')
dest.mkdir(parents=True,exist_ok=True)
stage=Path('outputs/meshes')
stage.mkdir(parents=True,exist_ok=True)
items=json.loads(Path('outputs/reconstruct-refs.json').read_text(encoding='utf8'))
porcelain='f0dfc4'
pigments={1:'f3e5ce',3:porcelain,6:'eddcc0',11:'829466',21:'efe4d0',24:'ede2cf',28:'e4d1b8',
          31:'302e31',39:'ffefd9',43:porcelain,48:'eee2cb',55:'fcdfb5',57:'819269',60:'96a282',
          68:'eb644e',74:'e1ceb4',75:'ead6bb',78:porcelain,84:'1043bd',94:'f0ddbf',97:'efdec9'}
def view(a,b):
    return np.asarray([[cos(a),0,-sin(a)],[-sin(b)*sin(a),cos(b),-sin(b)*cos(a)],[sin(a)*cos(b),sin(b),cos(a)*cos(b)]],dtype='f').T

def solve(v,mask):
    # Search angles against the reference before adding new studio views.
    yy,xx=np.nonzero(mask)
    lo=np.array([xx.min(),yy.min()],dtype='f')
    dims=np.array([np.ptp(xx),np.ptp(yy)],dtype='f')
    target=cv2.resize(mask[int(lo[1]):yy.max()+1,int(lo[0]):xx.max()+1].astype('uint8'),(116,116),interpolation=cv2.INTER_NEAREST)
    sample=v[np.linspace(0,len(v)-1,min(9500,len(v)),dtype=int)]
    def score(angles):
        a,b=angles
        proj=sample@view(a,b)[:,:2]
        dim=np.ptp(proj,axis=0)
        xy=np.clip(((proj-proj.min(axis=0))/dim)*115,0,115).astype('i')
        out=np.zeros((116,116),'uint8')
        out[115-xy[:,1],xy[:,0]]=1
        out=cv2.dilate(out,np.ones((4,4),'uint8'))
        err=np.mean(target!=out)+.107*abs(math.log((dim[0]/dim[1])/(dims[0]/dims[1])))
        return err
    initial=sorted((score((a,b)),a,b) for a in np.arange(-pi,pi,.3926990817) for b in (.04,.3,.61,.94))
    results=[]
    for _,a,b in initial[:3]:
        sol=minimize(score,(a,b),method='Nelder-Mead',options={'initial_simplex':[(a,b),(a+.125,b),(a,b+.106)],'maxiter':34,'xatol':.002,'fatol':.0004})
        results.append((sol.fun,*sol.x))
    err,a,b=min(results)
    return float(err),a,b,lo,dims

def cleanup(mesh):
    v,f=np.asarray(mesh.vertices,dtype='f'),np.asarray(mesh.faces,dtype='i')
    # Suppress isolated reconstruction flecks without losing the parts of a set.
    n,labels=connected_components(coo_matrix((np.ones(len(f)*2,dtype='uint8'),(f[:,[0,1]].ravel(),f[:,[1,2]].ravel())),(len(v),len(v))),directed=False)
    if n>1:
        keep=np.bincount(labels)[labels]>=max(30,len(v)*.00072)
        f=f[keep[f[:,0]]]
        ids,new=np.unique(f.ravel(),return_inverse=True)
        v=v[ids];f=new.reshape(-1,3)
    if len(f)>90000:v,f=fs.simplify(v,f,target_count=90000,agg=7)
    v=v.astype('f')
    edges=np.stack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]).reshape(-1,2)
    A=coo_matrix((np.ones(len(edges),dtype='f'),edges.T),(len(v),len(v))).tocsr()
    A=A.multiply(1./np.maximum(1,A.sum(axis=1))).tocsr()
    for lam in [.47,-.5,.47,-.5,.38]:v+=lam*(A@v-v)
    v-=(v.max(axis=0)+v.min(axis=0))*.5
    v*=2/np.ptp(v,axis=0).max()
    if (np.cross(v[f[:,1]],v[f[:,2]])*v[f[:,0]]).sum()<0:f=f[:,::-1].copy()
    normals=np.zeros_like(v)
    cross=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for j in range(3):np.add.at(normals,f[:,j],cross)
    normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-9)
    return v,f,normals,A

def shade(i,v,n,A,mat,lo,dims,mask):
    ref=cv2.imread('public'+items[i]['image'])[:,:,::-1].astype('f')/255.
    xyz=v@mat
    # Correct for camera tilt and uniform zoom. Use a depth test to reject
    # occluded vertices so front artwork doesn't repeat on the reverse.
    uv=(xyz[:,:2]-xyz[:,:2].min(axis=0))/np.ptp(xyz[:,:2],axis=0)
    uv[:,1]=1-uv[:,1]
    px=np.clip((lo+uv*dims).round().astype('i'),0,1023)
    x,y=px.T
    z=np.full((1024,1024),-1e4,'f')
    np.maximum.at(z,(y,x),xyz[:,2])
    nearest=cv2.dilate(z,np.ones((11,11),'uint8'))[y,x]
    clean=cv2.erode(mask.astype('uint8'),np.ones((7,7),'uint8')).astype(bool)
    ok=clean[y,x]&(xyz[:,2]>nearest-.038)&(n@mat[:,2]>.056)
    if ok.sum()<16:raise RuntimeError(i)
    colors=ref[(y*len(ref)//1024).clip(0,len(ref)-1),(x*ref.shape[1]//1024).clip(0,ref.shape[1]-1)].copy()
    # Equalise incidental highlights. Keep colour differences at detail boundaries.
    value=colors.max(axis=1,keepdims=True)
    colors=colors*(.976+.36*(1-value))
    # Propagate pigments along the surface instead of through it, so, for
    # example, the phone screen does not colour the back of its stand.
    edges=A.tocoo()
    src,dst=edges.row,edges.col
    edges.data=np.linalg.norm(v[src]-v[dst],axis=1)*(1.1-.68*(n[src]*n[dst]).sum(1))
    dist,_,nearest=dijkstra(edges.tocsr(),directed=False,indices=np.flatnonzero(ok),min_only=True,return_predecessors=True)
    floating=~np.isfinite(dist)
    if floating.any():
        nearest[floating]=np.flatnonzero(ok)[cKDTree(v[ok]).query(v[floating])[1]]
    colors[~ok]=colors[nearest[~ok]]
    fixed=np.flatnonzero(ok)
    reference=colors[fixed].copy()
    for _ in range(80):
        colors=A@colors
        colors[fixed]=reference
    for _ in range(2):
        sm=A@colors
        colors+=np.where(np.max(abs(colors-sm),axis=1,keepdims=True)>.13,.18,.53)*(sm-colors)
    return colors.clip(.021,.997)

def pack(v,f,c,a,b):
    verts=np.zeros((len(v),12),dtype='uint8')
    verts[:,:6]=np.round(v*16380).astype('<i2').view('uint8').reshape(-1,6)
    verts[:,6:9]=(c*255+.5).astype('uint8')
    inds=np.empty(f.size,dtype='uint32')
    opt.optimize_vertex_cache(inds,f.astype('uint32').ravel(),vertex_count=len(v))
    ordered=np.empty_like(verts)
    opt.optimize_vertex_fetch(ordered,inds,verts,vertex_count=len(v),vertex_size=12)
    vertices=opt.encode_vertex_buffer(ordered)
    triangles=opt.encode_index_buffer(inds)
    return struct.pack('<4sIIIff',b'DKN1',len(v),f.size,len(vertices),a,b)+vertices+triangles

def mount_relief(i,v,f,c):
    # These freestanding sculptures were picked up without their backing.
    # Mount them in the rectangular frame seen in the catalogue photograph.
    race=i==53
    v=v.copy()
    if race:
        v[:,:2]=v[:,:2]@np.array([[cos(-.021),sin(-.021)],[-sin(-.021),cos(-.021)]])
        v[:,2]*=.36
    else:
        v[:,1]+=.021
        v[:,2]*=.54
    w,h=(3.17,2.27) if race else (3.25,2.43)
    outer=[.124,.119,.116] if race else [.504,.276,.163]
    back=[.101,.127,.191] if race else [.793,.352,.207]
    pieces=[trimesh.Trimesh(v,f,process=False)]
    colours=[c]
    def add(obj,rgb):
        tri=obj.triangles.reshape(-1,3)
        pieces.append(trimesh.Trimesh(tri,np.arange(len(tri)).reshape(-1,3),process=False))
        colours.append(np.tile(rgb,(len(tri),1)))
    def bar(p,d,rgb,rz=0):
        obj=trimesh.creation.box(d)
        if rz:obj.apply_transform(trimesh.transformations.rotation_matrix(rz,[0,0,1]))
        add(obj.apply_translation(p),rgb)
    bar([0,0,-.255],[w,h,.086],back)
    for s in (-1,1):
        bar([0,s*h/2,-.08],[w+.082,.089,.435],outer)
        bar([s*w/2,0,-.08],[.086,h,.434],outer)
    if race:
        for s in (-1,1):
            for k,rgb in enumerate([[.094,.197,.531],[.791,.787,.777]]):
                bar([s*.361,-s*(.46+k*.13),-.167],[2.54,.083-k*.057,.042],rgb,.432)
        for t in range(18):
            b=.077+.283*abs(sin(t*1.77))
            bar([-1.41+.07*t,.456+b/2,-.164],[.052,b,.036],[.788,.768,.683])
    else:
        sun=trimesh.creation.cylinder(.212,height=.044,sections=60)
        add(sun.apply_translation([-1.077,.159,-.134]),[1,.793,.464])
        for j,rgb in enumerate([[.894,.571,.292],[.949,.743,.497],[.963,.847,.645]]):
            xs=np.linspace(-w/2+.042,w/2-.042,97)
            top=-.62-.139*j+.094*np.sin(3.5*xs+j*2.2)
            points=np.asarray([[x,y,-.138+j*.103] for x,yy in zip(xs,top) for y in [-h/2,yy]])
            faces=np.array([[k,k+2,k+1,k+1,k+2,k+3] for k in range(0,len(points)-2,2)]).reshape(-1,3)
            add(trimesh.Trimesh(points,faces,process=False),rgb)
    all_parts=trimesh.util.concatenate(pieces)
    all_parts.apply_translation(-all_parts.bounds.mean(axis=0)).apply_scale(2/(w+.086))
    return (*map(np.asarray,(all_parts.vertices,all_parts.faces,all_parts.vertex_normals)),np.concatenate(colours))

def expression(i,v,f,n,c):
    # Trace raised strokes directly on the rounded face. A vertex-colour line
    # alone breaks up when its width falls below the spacing between vertices.
    from scipy.interpolate import LinearNDInterpolator
    front=v[:,2]>.35
    height=LinearNDInterpolator(v[front,:2],v[front,2])
    t=np.linspace(-1,1,33)
    lines=[]
    if i==45:
        for side in (-1,1):
            lines.append((.018+side*.208+.065*t,-.084-.036*t*t,.009))
        lines.append((.018+.07*t,-.177+.029*t*t,.009))
    else:
        for side in (-1,1):
            lines.append((side*.187+t*0,-.21+.035*t,.017))
        lines.append((.094*t,-.316+.045*t*t,.011))
    for xx,yy,radius in lines:
        curve=np.column_stack([xx,yy,height(xx,yy)+.002])
        if not np.isfinite(curve).all():raise ValueError('Face position')
        tangent=np.gradient(curve,axis=0)
        left=np.cross(tangent,[0.,0.,1.])
        up=np.cross(left,tangent)
        theta=np.arange(12)*2*pi/12
        normal=sum((u/np.linalg.norm(u,axis=1)[:,None])[:,None,:]*q[None,:,None]
                   for u,q in ((left,np.cos(theta)),(up,np.sin(theta))))
        points=curve[:,None,:]+normal*radius
        k=np.arange(len(t)*12).reshape(-1,12)+len(v)
        a,b=k[:-1],np.roll(k[:-1],-1,axis=1)
        triangles=np.stack([a,a+12,b,b,a+12,b+12],axis=-1).reshape(-1,3)
        v=np.vstack([v,points.reshape(-1,3)])
        f=np.vstack([f,triangles])
        n=np.vstack([n,normal.reshape(-1,3)])
        c=np.vstack([c,np.tile([.368,.167,.116],(k.size,1))])
    return v,f,n,c

def finish(i):
    start=time.time()
    sku=items[i]['sku']
    raw=trimesh.load(root/f'raw/{i}.ply',process=False)
    v,f,n,A=cleanup(raw)
    mask=np.load(root/f'masks/{i}.npy')
    err,a,b,lo,dims=solve(v,mask)
    # Near-symmetrical outlines need a tie-breaker for the front of the object.
    poses={44:(.09,.17),45:(-.09,.18),48:(-3.12,.31),66:(.12,.31),93:(.29,.18)}
    a,b=poses.get(i,(a,b))
    mat=view(a,b)
    c=shade(i,v,n,A,mat,lo,dims,mask)
    if i in pigments:
        c[:]=np.asarray(list(bytes.fromhex(pigments[i])))/255.
    if i==28:
        # The salient part of this photo is the mineral. Restore its frame.
        v=v@view(a,0)
        v[:,2]*=.306
        v[:,1]+=.095
        a,b=.19,.169
        rose=trimesh.Trimesh(v,f,process=False)
        panels=[]
        for xyz,whd in [([0,0,-.238],[2.49,2.89,.09]),([0,1.44,-.169],[2.54,.082,.263]),([0,-1.44,-.169],[2.54,.082,.263]),
                        ([-1.23,0,-.169],[.082,2.88,.263]),([1.23,0,-.169],[.082,2.88,.263])]:
            panel=trimesh.creation.box(whd).apply_translation(xyz)
            panels.append(trimesh.Trimesh(panel.triangles.reshape(-1,3),np.arange(36).reshape(-1,3),process=False))
        composition=trimesh.util.concatenate([rose,*panels])
        composition.apply_translation(-composition.bounds.mean(axis=0)).apply_scale(2/2.962)
        v,f,n=map(np.asarray,(composition.vertices,composition.faces,composition.vertex_normals))
        c=np.concatenate([c,np.tile([.79,.666,.548],(36,1)),np.tile([.956,.884,.804],(144,1))])
    x,y,z=v.T
    if i==5:
        c[z<-.15]=[.071,.184,.439]
        c[(x<.66)&(x>-.89)&(z>-.15)&(z<.1)]=[.947,.869,.731]
        b=.29
    if i==8:c[(z<0)&(y>-.51)]=[.51,.583,.385]
    if i==12:
        c[y<.326]=[.441,.507,.205]
        pencil=(y>.326)|((y>.13)&(abs(x)<.303)&(z<.018)&(z>-.321))
        c[pencil]=[.809,.541,.294]
        c[pencil&(y>.824)]=[.957,.784,.576]
        c[pencil&(y>.952)]=[.186,.153,.146]
        c[pencil&(x>.21)]=[.134,.137,.148]
    if i==17:
        c[(y<.509)&((z<-.27)|(x<-.414))]=[.591,.613,.399]
        c[(abs(z)<.274)&(x>.451)&(y<.504)]=[.941,.867,.757]
        c[(y>.515)&(x>.04)]=[.779,.598,.296]
    if i==19:
        c[(y<.214)&(x>.07)&(z<.06)]=[.76,.328,.143]
        c[(y<.22)&(x<.05)&(z<-.18)&(y>-.43)]=[.94,.906,.856]
        c[y<-.84]=[.76,.328,.143]
        c[(y>.221)&(x>.265)]=[.843,.595,.339]
        c[(y>.808)&(x>.265)]=[.963,.815,.616]
        c[(y>.943)&(x>.265)]=[.198,.164,.147]
    if i==18:
        c[y<-.355]=[.992,.702,.073]
    if i==25:
        c[y<.279]=[.883,.523,.125]
    if i==27:
        c[(y<-.193)|((y<.139)&(z<.03))]=[.918,.651,.575]
        c[(y<.295)&(y>=.139)&(z<-.54)]=[.623,.709,.481]
        c[(y>.294)&(y<.546)&(z<0)]=[.899,.736,.542]
    if i==37:b=.59
    if i==39:
        c[(x<-.304)|(y>.704)|(y<-.667)]=[.736,.539,.271]
        for xx in [.003,.147]:
            c[(z>.09)&(((x-xx)/.021)**2+((y-.112)/.032)**2<1)]=[.125,.093,.067]
    if i==44:
        # The rear rim rises behind the pencils. Mask it independently of
        # the pencil tips so the timber does not wrap around the collar.
        pencils=(y>.615)|((y>.296)&(z>-.126)&(abs(x)<.225+.334*y)&(z<.29))
        c[~pencils]=[.035,.182,.639]
        c[pencils&(x<-.028)]=[.799,.516,.246]
        c[pencils&(x<-.028)&(y>.816)]=[.946,.787,.561]
        c[pencils&(x<-.028)&(y>.947)]=[.155,.148,.171]
        c[pencils&(x>=-.028)]=[.094,.083,.091]
        c[pencils&(x>.328)&(y>.58)]=[.779,.766,.731]
        c[pencils&(x>=-.028)&(abs(y-.866)<.012)]=[.784,.606,.26]
    if i==45:
        c[y<.166]=[.896,.554,.509]
    if i in [30,49,56,59,65,81,98]:
        # Use only the flat rear panel as the backing.
        axis=2 if np.ptp(z)<np.ptp(x) else 0
        back=v[:,axis]*np.sign(view(a,0)[axis,2])
        c[back<np.min(back)*.69]=[.19,.175,.18] if i in [30,49] else [.518,.346,.214]
    if i in [53,56]:
        v,f,n,c=mount_relief(i,v,f,c)
        a,b=.229,.168
    if i==50:
        c=np.clip(c*np.array([.764,.823,.947]),0,1)
    if i==57:b=.621
    if i in (30,49,59,65,81,98):
        # The only photograph faces the display side. Give its wooden backing
        # a continuous, unprinted finish even when the relief is hollow.
        sign=np.sign(cos(a))
        rear=sign*z
        wood=[.143,.128,.145] if i in (30,49,98) else [.531,.347,.215]
        c[(rear<np.min(rear)*.04)&(n[:,2]*sign<-.18)]=wood
        thickness=.035
        panel=trimesh.creation.box([np.ptp(x)*.985,np.ptp(y)*.985,thickness])
        panel.apply_translation([0,0,sign*(rear.min()-.012)])
        tri=panel.triangles.reshape(-1,3)
        f=np.vstack([f,np.arange(len(v),len(v)+len(tri)).reshape(-1,3)])
        v=np.vstack([v,tri])
        v[:,2]-=(v[:,2].min()+v[:,2].max())*.5
        n=np.vstack([n,np.repeat(panel.face_normals,3,axis=0)])
        c=np.vstack([c,np.tile(wood,(len(tri),1))])
        if i==59:
            # The bright pearl in the sky was interpreted as a cut-out.
            pearl=trimesh.creation.icosphere(subdivisions=4,radius=1)
            pearl.apply_scale([.294,.296,.075]).apply_translation([.535,.502,.072])
            f=np.vstack([f,pearl.faces+len(v)])
            v=np.vstack([v,pearl.vertices])
            n=np.vstack([n,pearl.vertex_normals])
            c=np.vstack([c,np.tile([.977,.918,.814],(len(pearl.vertices),1))])
    if i==66:
        c[:]=[.937,.849,.719]
        c[y>.33]=[1.,.824,.512]
    if i==76:c[y<.119]=[.926,.844,.719]
    if i==77:
        c[(z<0)&(y<.229)]=[.164,.411,.42]
        c[y>.304]=[.975,.765,.076]
    if i==82:
        c[(z<-.50)&(n[:,2]<-.49)]=[.763,.538,.329]
    if i==83:
        c[(y>-.33)&(z<-.12)]=[.974,.931,.864]
        c[y<-.33]=[.114,.103,.117]
    if i==84:
        c[y>.371]=[.541,.409,.216]
    if i==87:
        c[(y<.075)|((abs(x)>.77)&(y<.3))]=[.927,.851,.716]
    if i in (45,87):
        v,f,n,c=expression(i,v,f,n,c)
    if i==88:c[n[:,2]>.6]=[.775,.538,.333]
    if i==91:c[(z>.06)&(y>.036)]=[.341,.329,.343]
    if i==93:
        c[y>.413]=[.105,.216,.582]
        c[(z<-.2)&(y<-.234)]=[.663,.452,.301]
    a=(a+pi)%(2*pi)-pi
    b=min(1.19,max(.165,b))
    blob=pack(v,f,c,a,b)
    (dest/(sku+'.part')).write_bytes(blob)
    (dest/(sku+'.part')).replace(dest/(sku+'.bin'))
    rgb=np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)
    stream=np.zeros((len(v),14),dtype='f')
    stream[:,:3]=v;stream[:,3:6]=n;stream[:,6:9]=rgb
    stream[:,12]=.438
    stream[:,13]=.15 if i in (10,22,50,95) else .012
    bounds=np.ptp(v,axis=0)
    radius=np.linalg.norm(v[:,[0,2]],axis=1).max()
    cfg=dict(id=i,sku=sku,parts=[[f.size,[1,1,1],[0,0,0],.438,float(stream[0,13]),True]],lights=[],size=bounds.tolist(),radius=float(radius),angle=a,tilt=b,fit=err,reconstructed=True)
    if i==55:
        cfg['lights']=[[0,-.254,0,1.58]]
    if i==66:
        cfg['lights']=[[0,.228,.139,.62]]
        stream[y>.33,9:12]=[1.44,.87,.268]
        cap=y[f].mean(axis=1)>.33
        f=np.concatenate([f[~cap],f[cap]])
        cfg['parts']=[[int((~cap).sum()*3),[1,1,1],[0,0,0],.438,.012,True],[int(cap.sum()*3),[1,1,1],[1.44,.87,.268],.438,.012,True]]
    stream[f].tofile(stage/f'{i}.bin')
    (stage/f'{i}.json').write_text(json.dumps(cfg))
    print('MESH',i,sku,'err',round(err,3),'pose',round(a,3),round(b,3),'verts',len(v),len(blob),'time',round(time.time()-start,2),flush=True)

if __name__=='__main__':
    ids=list(map(int,sys.argv[1:])) or sorted(int(f.stem) for f in (root/'raw').glob('*.ply'))
    for i in ids:
        if not items[i]['authored']:
            finish(i)
