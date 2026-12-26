"""Original Least Concern woven fish-trap game prop; open geometry, no physical instructions."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image

OUT=Path(__file__).resolve().parent
W=H=256
rng=np.random.default_rng(526)
xx,yy=np.meshgrid(np.arange(W),np.arange(H))
# Longitudinal wood grain, a warm brown split-wicker swatch and a darker binding swatch.
grain=3*np.sin(yy*.31+np.sin(xx*.02)*2)+4*np.sin(yy*.79+xx*.035)+rng.normal(0,2.7,(H,W))
base=np.array([141,105,64])+grain[...,None]*np.array([1,.8,.6]);base[110:196]=np.array([171,132,81])+grain[110:196,:,None]*np.array([1,.8,.7]);base[196:]=np.array([108,86,56])+grain[196:,:,None]
atlas=Image.fromarray(np.clip(base,0,255).astype('uint8'))
P=[];N=[];UV=[];I=[]

def tube(points,radius,sides=5,mat='rib',closed=False):
    pts=np.asarray(points,dtype=float);start=len(P);n=len(pts);ref=np.array([1.,0,0]) if closed else np.array([0.,1.,0])
    for k,p in enumerate(pts):
        if closed and k in (0,n-1):t=pts[1]-pts[-2]
        else:t=pts[min(k+1,n-1)]-pts[max(k-1,0)]
        t/=np.linalg.norm(t);axis=ref-t*np.dot(ref,t)
        if np.linalg.norm(axis)<1e-6:axis=np.array([0.,0,1.])-t*t[2]
        axis/=np.linalg.norm(axis);other=np.cross(t,axis)
        for j in range(sides+1):
            angle=math.tau*j/sides;normal=axis*math.cos(angle)+other*math.sin(angle);P.append(p+radius*normal);N.append(normal)
            lo,hi={'rib':(.02,.40),'weave':(.45,.74),'binding':(.79,.97)}[mat];UV.append((.03+.94*k/(n-1),lo+(hi-lo)*j/sides))
    def emit(a,b,c):
        p,q,r=[P[i] for i in (a,b,c)];n=np.mean([N[a],N[b],N[c]],axis=0)
        if np.dot(np.cross(q-p,r-p),n)<0:b,c=c,b
        I.extend((a,b,c))
    for k in range(n-1):
        for j in range(sides):
            a=start+k*(sides+1)+j;b=a+sides+1;emit(a,b,a+1);emit(a+1,b,b+1)
    if not closed:
        for k in [0,n-1]:
            normal=pts[k]-pts[1 if k==0 else n-2];normal/=np.linalg.norm(normal);center=len(P);P.append(pts[k]);N.append(normal);UV.append((.5,.25 if mat=='rib' else .6))
            for j in range(sides):emit(center,start+k*(sides+1)+j,start+k*(sides+1)+j+1)

# Visual-only cage profile. X is long axis; Y is vertical.
xs=np.array([-.435,-.34,-.19,0,.18,.33,.435]);rzs=np.array([.045,.17,.265,.287,.279,.25,.207]);rys=np.array([.036,.14,.214,.235,.224,.202,.177]);height=.239
def ring_point(x,a,jitter=0):
    rz=float(np.interp(x,xs,rzs))+jitter;ry=float(np.interp(x,xs,rys))+jitter
    return [x,height+ry*math.sin(a),rz*math.cos(a)]
def hoop(x,rad=.0065,mat='weave',funnel=False):
    pts=[]
    for j in range(17):
        a=math.tau*j/16
        if funnel:pt=[x,height+.067*math.sin(a),.083*math.cos(a)]
        else:
            pt=ring_point(x,a,.0035*((-1)**j));pt[0]+=math.sin(a*5)*.004
        pts.append(pt)
    tube(pts,rad,5,mat,True)

# Sixteen wooden longitudinal ribs, gently curved along the barrel silhouette.
for j in range(12):
    a=math.tau*j/12;pts=[ring_point(float(x),a+math.sin(i*1.2+j)*.022) for i,x in enumerate(xs)]
    tube(pts,.0062,5,'rib')

# Spaced bands are individually modelled so the interior stays visible.
for i,x in enumerate([-.416,-.347,-.258,-.16,-.052,.058,.17,.28,.38,.43]):
    hoop(x,.009 if i in (0,9) else .006,'binding' if i in (0,9) else 'weave')

# An inward taper visible through the open mouth, with a genuine opening.
for j in range(10):
    a=math.tau*j/10;outer=ring_point(.426,a);mid=[.35,height+.122*math.sin(a),.145*math.cos(a)];inner=[.195,height+.067*math.sin(a),.083*math.cos(a)]
    tube([outer,mid,inner],.0048,5,'rib')
hoop(.195,.007,'binding',True)

# A small simple visual loop at the rear, representing a tied-off reed bundle.
pts=[[-.437-.008*math.sin(math.tau*j/10),height+.042*math.sin(math.tau*j/10),.048*math.cos(math.tau*j/10)] for j in range(11)]
# Only the exterior body and bands are required; no baked water, catch or terrain.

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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Woven fishing basket'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'Weathered wood and binding atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.89}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-fish-trap.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([1.0,.62,.9]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]-=(screen[:,:2].min(0)+screen[:,:2].max(0))/2;screen[:,:2]*=690;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas);light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*5;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-fish-trap-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 256x256 atlas')


