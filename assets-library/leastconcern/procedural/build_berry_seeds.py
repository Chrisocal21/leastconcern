"""Original Least Concern berry seed pile: closed oval/teardrop seeds, enlarged for readability."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image

OUT=Path(__file__).resolve().parent
W=H=256
rng=np.random.default_rng(328)
xx,yy=np.meshgrid(np.arange(W),np.arange(H))
grain=rng.normal(0,5,(H,W))
field=np.asarray(Image.fromarray(rng.integers(0,256,(32,32),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC),dtype=float)/255
fine=np.sin(xx*.89+yy*.12)*1.5
seam=12*np.exp(-((yy-10)/3.1)**2)+12*np.exp(-((yy-246)/3.1)**2)
base=np.array([178,137,82])+((field-.5)*24+grain*.6+fine-seam)[...,None]*np.array([1,.82,.64])
atlas=Image.fromarray(np.clip(base,0,255).astype('uint8'))
P=[];N=[];UV=[];I=[]

# 14 intact seeds staggered in a low pile, each with its own outline and orientation.
# Seed bodies are watertight surfaces in the geometric sense (UV seams duplicate vertices).
centers=[(-.014,-.009),(-.005,-.011),(.004,-.01),(.013,-.008),(-.019,0),(-.010,-.001),(-.001,-.001),(.008,.001),(.017,.003),(-.012,.009),(-.003,.012),(.006,.01),(.014,.012),(-.001,.002)]

def seed(cx,cz,index):
    rx=float(rng.uniform(.0032,.00425)); ry=float(rng.uniform(.0013,.0017)); rz=float(rng.uniform(.00165,.0022)); ang=float(rng.uniform(0,math.tau)); ca,sa=math.cos(ang),math.sin(ang); cy=ry+(0.0023 if index==13 else 0)
    seg=10; bands=6; start=len(P);uvshift=float(rng.uniform(.025,.28));phase=float(rng.uniform(0,math.tau))
    def rot(p):x,y,z=p;return np.array([ca*x+sa*z,y,-sa*x+ca*z])
    # Long polar axis X. A gentle taper at the positive end and a slight dorsal groove.
    def point(t,a):
        x=rx*math.cos(t)*(.94+.14*math.cos(t));s=math.sin(t);taper=1-.35*math.cos(t);wr=1+.027*math.sin(3*a+phase)*s
        y=ry*s*math.cos(a)*taper*wr;z=rz*s*math.sin(a)*taper*wr
        # Very subtle recessed lengthwise seam on the dorsal side.
        y-=.00012*math.exp(-((math.sin(a))/.22)**2)*max(0,math.cos(a))*s
        return np.array([x,y,z])
    def add(t,a,u,v):
        p=point(t,a); dt=.0004; da=.0004
        if t<1e-5:n=np.array([1.,0,0])
        elif t>math.pi-1e-5:n=np.array([-1.,0,0])
        else:
            n=np.cross(point(t+dt,a)-point(t-dt,a),point(t,a+da)-point(t,a-da));n/=np.linalg.norm(n)
            if np.dot(n,p)<0:n=-n
        P.append(rot(p)+[cx,cy,cz]);N.append(rot(n));UV.append((uvshift+u*.65,.03+v*.94))
    add(0,0,0,.5)
    for k in range(1,bands):
        for j in range(seg+1):add(math.pi*k/bands,math.tau*j/seg,k/bands,j/seg)
    bottom=len(P);add(math.pi,0,1,.5)
    def emit(a,b,c):
        p,q,r=[P[v] for v in (a,b,c)]; n=np.mean([N[a],N[b],N[c]],axis=0)
        if np.dot(np.cross(q-p,r-p),n)<0:b,c=c,b
        I.extend((a,b,c))
    for j in range(seg):emit(start,start+1+j,start+2+j)
    for k in range(bands-2):
        a=start+1+k*(seg+1);b=a+seg+1
        for j in range(seg):emit(a+j,b+j,a+j+1);emit(a+j+1,b+j,b+j+1)
    a=start+1+(bands-2)*(seg+1)
    for j in range(seg):emit(a+j,bottom,a+j+1)

for i,(x,z) in enumerate(centers):seed(x,z,i)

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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Loose berry seeds'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'Berry seed atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.84}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-berry-seeds.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([.55,1.1,.9]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]*=14000;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas);light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*12;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-berry-seeds-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 256x256 atlas')

