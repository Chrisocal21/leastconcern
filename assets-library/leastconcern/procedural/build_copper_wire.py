"""Original Least Concern copper wire pickup. Python 3, NumPy, Pillow."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image

OUT=Path(__file__).resolve().parent
W=H=256
rng=np.random.default_rng(221)
xx,yy=np.meshgrid(np.arange(W),np.arange(H))
grain=3*np.sin(xx*.91+yy*.12)+2*np.sin(xx*.2+yy*.7)+rng.normal(0,2.4,(H,W))
patina=(np.sin(xx*.043+yy*.029)+np.sin(xx*.093-yy*.032))*5
base=np.stack([166+grain+patina,91+grain+patina*.5,49+grain*.6],axis=2)
# Lower atlas quarter: dark, lightly scuffed insulating sleeve.
base[196:,:,:]=np.array([39,43,42])+grain[196:,:,None]*.5
atlas=Image.fromarray(np.clip(base,0,255).astype('uint8'))
P=[];N=[];UV=[];I=[]
def tube(points,radius,ring=8,mat='copper',cap=True):
    points=np.asarray(points,dtype=float); start=len(P); n=len(points)
    for k,p in enumerate(points):
        tan=points[min(k+1,n-1)]-points[max(0,k-1)];tan/=np.linalg.norm(tan)
        axis=np.cross(tan,[0,1,0]);axis/=np.linalg.norm(axis);other=np.cross(tan,axis)
        for j in range(ring+1):
            ang=math.tau*j/ring; norm=axis*np.cos(ang)+other*np.sin(ang)
            P.append(p+radius*norm);N.append(norm)
            u=(k/(n-1))*.95+.025; v=(j/ring)*(.71 if mat=='copper' else .19)+(.025 if mat=='copper' else .79)
            UV.append((u,v))
    for k in range(n-1):
        for j in range(ring):
            a=start+k*(ring+1)+j;b=a+ring+1
            for tri in [(a,b,a+1),(a+1,b,b+1)]:
                p,q,r=[P[i] for i in tri]
                if np.dot(np.cross(q-p,r-p),N[tri[0]])<0:tri=(tri[0],tri[2],tri[1])
                I.extend(tri)
    if cap:
        for k in [0,n-1]:
            t=points[k]-points[1 if k==0 else n-2];t/=np.linalg.norm(t);c=len(P);P.append(points[k]);N.append(t);UV.append((.5,.35 if mat=='copper' else .88));
            for j in range(ring):
                a=start+k*(ring+1)+j;tri=(c,a,a+1);p,q,r=[P[i] for i in tri]
                if np.dot(np.cross(q-p,r-p),t)<0:tri=(c,a+1,a)
                I.extend(tri)

# A single continuous, imperfectly wound copper loop bundle, four revolutions.
# Ends extend clear of the coil, with two short recovered insulation sleeves.
angles=np.linspace(0,math.tau*4,97)
pts=[]
for k,t in enumerate(angles):
    a=k/(len(angles)-1);r=.039+.0015*math.sin(t*.68)+.001*math.cos(t*2.1)
    # Slightly radial turns with a gentle vertical rise, not fused rings.
    r-=.0035*a
    x=r*math.cos(t);z=r*math.sin(t);y=.0022+.015*a+.0009*math.sin(t*1.4)
    pts.append([x,y,z])
pts[0]=[.058,.003,-.015];pts[1]=[.046,.0026,-.002];pts[2]=[.038,.0028,.015]
pts[-3]=[.032,.015,-.019];pts[-2]=[.043,.014,-.006];pts[-1]=[.057,.012,.005]
tube(pts,.002,8)
# Short sleeves terminate before the exposed cut ends, modelled separately.
tube(pts[1:3],.0027,8,'insulation')
tube(pts[-3:-1],.0027,8,'insulation')
pos=np.asarray(P,dtype='<f4');pos[:,0]-=(pos[:,0].min()+pos[:,0].max())/2;pos[:,2]-=(pos[:,2].min()+pos[:,2].max())/2;pos[:,1]-=pos[:,1].min()
norm=np.asarray(N,dtype='<f4');uv=np.asarray(UV,dtype='<f4');idx=np.asarray(I,dtype='<u2')
img=io.BytesIO();atlas.save(img,format='PNG',optimize=True)
parts=[];views=[]
def append(data,target=None):
    start=sum(len(b) for b in parts);raw=bytes(data);parts.append(raw+b'\0'*(-len(raw)%4));v={'buffer':0,'byteOffset':start,'byteLength':len(raw)}
    if target:v['target']=target
    views.append(v)
for a,t in [(pos,34962),(norm,34962),(uv,34962),(idx,34963)]:append(a.tobytes(),t)
append(img.getvalue());blob=b''.join(parts)
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Salvaged copper wire'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'Weathered copper and insulation atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.35,'roughnessFactor':.56}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-copper-wire.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([.55,1.1,.9]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]*=5800;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas);light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*45;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-copper-wire-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 256x256 atlas')
