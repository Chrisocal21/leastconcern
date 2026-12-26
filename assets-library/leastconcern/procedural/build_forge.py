"""Original Least Concern visual-only hearth prop. Not a real forge plan."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

OUT=Path(__file__).resolve().parent
W=H=512
rng=np.random.default_rng(183)
def field(n):return np.asarray(Image.fromarray(rng.integers(0,256,(n,n),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC),dtype=float)/255
cloud=field(13)*.50+field(41)*.32+field(128)*.18
grain=rng.normal(0,4,(H,W));p=(cloud-.5)*42+grain
base=np.zeros((H,W,3),float)
for a,b,c,variation in [(0,128,[99,101,88],1),(128,256,[140,105,74],1),(256,384,[77,63,50],.7),(384,512,[44,42,36],.6)]:
    base[a:b]=np.array(c)+p[a:b,:,None]*variation
atlas=Image.fromarray(np.clip(base,0,255).astype('uint8'));draw=ImageDraw.Draw(atlas)
# Fine cracks and kiln soot discoloration in the clay atlas, not baked lighting.
for j in range(25):
    x=int(rng.integers(0,500));y=int(rng.integers(140,246));pts=[(x,y)]
    for k in range(3):x+=int(rng.integers(-9,10));y=int(np.clip(y+rng.integers(2,8),130,254));pts.append((x,y))
    draw.line(pts,fill=(98,74,54),width=1)
atlas=atlas.quantize(colors=128)
P=[];N=[];UV=[];I=[]

def texuv(u,v,mat):
    band={'stone':0,'clay':1,'soot':2,'ash':3}[mat]
    return (.015+.97*(u%1), (band+.025+.95*(v%1))/4)
def triangle(points,uvs,desired=None):
    p,q,r=map(np.array,points);n=np.cross(q-p,r-p);ln=np.linalg.norm(n)
    if ln<1e-10:return
    n/=ln
    if desired is not None and np.dot(n,desired)<0:q,r=r,q;uvs=[uvs[0],uvs[2],uvs[1]];n=-n
    base=len(P);P.extend([p,q,r]);N.extend([n]*3);UV.extend(uvs);I.extend([base,base+1,base+2])
def quad(a,b,c,d,uvs,n=None):triangle([a,b,c],uvs[:3],n);triangle([a,c,d],[uvs[0],uvs[2],uvs[3]],n)

# Each irregular foundation stone has beveled, individually textured edges.
def stone(cx,cy,cz,w,h,d,ang):
    shape=np.array([[-.50,-.31],[-.32,-.50],[.33,-.50],[.50,-.31],[.50,.30],[.31,.50],[-.31,.50],[-.50,.31]])
    shape*=np.array([w,d]);shape+=rng.uniform(-.023,.023,(8,2));rs=[]
    for k,(scale,y) in enumerate([(.77,0),(1,.28*h),(.95,.77*h),(.72,h)]):
        ring=[]
        for x,z in shape*scale:
            ring.append(np.array([cx+x*math.cos(ang)+z*math.sin(ang),cy+y+float(rng.uniform(-.006,.006)),cz-x*math.sin(ang)+z*math.cos(ang)]))
        rs.append(ring)
    off=float(rng.uniform(.05,.68));off2=float(rng.uniform(.06,.55));uv=[texuv(off+.20*i,off2+.14*(i%2),'stone') for i in range(4)]
    for k in range(3):
        for j in range(8):
            l=(j+1)%8;mid=(rs[k][j]+rs[k][l])/2;quad(rs[k][j],rs[k][l],rs[k+1][l],rs[k+1][j],uv,[mid[0]-cx,0,mid[2]-cz])
    for i in range(1,7):
        triangle([rs[0][0],rs[0][i],rs[0][i+1]],uv[:3],[0,-1,0]);triangle([rs[3][0],rs[3][i],rs[3][i+1]],uv[:3],[0,1,0])

for level in range(2):
    for j in range(10):
        a=math.tau*(j+.48*level)/10;rr=.378+float(rng.uniform(-.012,.012));stone(rr*math.sin(a),.17*level+.004,rr*math.cos(a),.264,.175,.245,a)

# Low inner floor, visibly dark and recessed into the stone base.
segments=24
def disk(y,r,mat):
    c=np.array([0,y,0]);
    for j in range(segments):
        a=math.tau*j/segments;b=math.tau*(j+1)/segments;p=np.array([r*math.sin(a),y,r*math.cos(a)]);q=np.array([r*math.sin(b),y,r*math.cos(b)]);triangle([c,p,q],[texuv(.51,.51,mat),texuv(.51+.44*math.sin(a),.51+.44*math.cos(a),mat),texuv(.51+.44*math.sin(b),.51+.44*math.cos(b),mat)],[0,1,0])
disk(.325,.41,'ash')
dome_start=len(P)

# Domed clay surface with a real arched front cutout, resulting in an open dark chamber.
# This mesh is for game art only: the chamber is not a simulated physical furnace.
def radius(y):return float(np.interp(y,[.33,.46,.60,.73,.84,.92],[.43,.438,.416,.366,.285,.165]))
def mouth(theta):
    a=abs((theta+math.pi)%(math.tau)-math.pi)
    return .333+.315*math.sqrt(max(0,1-(a/.61)**2)) if a<.61 else .333
def dome_pt(theta,k,inner=False):
    y0=mouth(theta);y=y0+(.92-y0)*k/5;r=radius(y)-(.055 if inner else 0);r+=.007*math.sin(theta*7+1.3*k)*math.sin(math.pi*k/5)
    return np.array([r*math.sin(theta),y,r*math.cos(theta)])
for j in range(segments):
    a=math.tau*j/segments;b=math.tau*(j+1)/segments;n=[math.sin((a+b)/2),.25,math.cos((a+b)/2)]
    for k in range(5):
        for inner in [False,True]:
            mat='soot' if inner else 'clay';u0=.02+.95*j/segments;u1=.02+.95*(j+1)/segments;v0=.03+.92*k/5;v1=.03+.92*(k+1)/5
            quad(dome_pt(a,k,inner),dome_pt(b,k,inner),dome_pt(b,k+1,inner),dome_pt(a,k+1,inner),[texuv(u0,v0,mat),texuv(u1,v0,mat),texuv(u1,v1,mat),texuv(u0,v1,mat)],[-v for v in n] if inner else n)
    # Visible thickness along the arch lip and top seam.
    uv=[texuv(.15,.2,'soot'),texuv(.29,.2,'soot'),texuv(.29,.4,'soot'),texuv(.15,.4,'soot')]
    quad(dome_pt(a,0),dome_pt(a,0,True),dome_pt(b,0,True),dome_pt(b,0),uv,[0,-1,0]);quad(dome_pt(a,5),dome_pt(b,5),dome_pt(b,5,True),dome_pt(a,5,True),uv,[0,1,0])

# An open, squat clay chimney. No flame or glowing texture is included.
for j in range(segments):
    a=math.tau*j/segments;b=math.tau*(j+1)/segments
    def chimney(t,y,inner):
        r=(.112 if inner else .174)+.004*math.sin(t*5)+(.009 if y>1.13 and not inner else 0);return np.array([r*math.sin(t),y+.006*math.sin(3*t),r*math.cos(t)])
    for inner in [False,True]:
        n=[math.sin((a+b)/2),0,math.cos((a+b)/2)];mat='soot' if inner else 'clay';uv=[texuv(j/segments,.1,mat),texuv((j+1)/segments,.1,mat),texuv((j+1)/segments,.85,mat),texuv(j/segments,.85,mat)]
        quad(chimney(a,.87,inner),chimney(b,.87,inner),chimney(b,1.165,inner),chimney(a,1.165,inner),uv,[-v for v in n] if inner else n)
    uv=[texuv(.18,.3,'soot'),texuv(.33,.3,'soot'),texuv(.33,.5,'soot'),texuv(.18,.5,'soot')];quad(chimney(a,1.165,False),chimney(b,1.165,False),chimney(b,1.165,True),chimney(a,1.165,True),uv,[0,1,0])

# Smooth the clay surfaces while preserving hard creases and the hand-laid stone facets.
groups={}
for i in range(dome_start,len(P)):
    key=tuple(np.round(P[i],5));groups.setdefault(key,[]).append(i)
original=np.asarray(N).copy()
for ids in groups.values():
    for i in ids:
        common=[original[j] for j in ids if original[i]@original[j]>.72]
        total=np.sum(common,axis=0);N[i]=total/np.linalg.norm(total)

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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Handcrafted stone and clay forge'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'Weathered stone and clay atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.96}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-forge.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([.55,.42,1.0]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]-=(screen[:,:2].min(0)+screen[:,:2].max(0))/2;screen[:,:2]*=420;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas.convert('RGB'));light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*5;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-forge-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 256x256 atlas')

