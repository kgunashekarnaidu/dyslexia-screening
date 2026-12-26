"""Makes the synthetic training data for the letter-or-not model: font-rendered and pen-stroke letters against photos, faces, digits, noise and words."""
import numpy as np, cv2, glob, os, random, string
from PIL import Image, ImageDraw, ImageFont
from skimage import data as skd
from sklearn.datasets import load_digits
rng=np.random.default_rng(0); random.seed(0)
FONTS={}
import subprocess
def fpath(fam): 
    out=subprocess.run(['fc-match','-f','%{file}',fam],capture_output=True,text=True).stdout; return out
FAMS=['Comic Relief','DejaVu Sans','DejaVu Serif','Carlito','Fira Sans','Cardo','Bitter','Crimson Text','DM Sans','Caladea','Archivo Black','Anton']
PATHS=[p for p in {fpath(f) for f in FAMS} if p.endswith(('.ttf','.otf'))]
def glyph(ch,path,size=64):
    f=ImageFont.truetype(path,int(size*rng.uniform(.55,.85)))
    im=Image.new('L',(size,size),0); d=ImageDraw.Draw(im); bb=d.textbbox((0,0),ch,font=f)
    d.text(((size-(bb[2]-bb[0]))//2-bb[0],(size-(bb[3]-bb[1]))//2-bb[1]),ch,font=f,fill=255)
    return np.array(im)
def warp(g):
    h,w=g.shape; ang=rng.uniform(-28,28); sc=rng.uniform(.7,1.1); sh=rng.uniform(-.35,.35)
    M=cv2.getRotationMatrix2D((w/2,h/2),ang,sc); M[0,1]+=sh; M[:,2]+=rng.uniform(-5,5,2)
    g=cv2.warpAffine(g,M,(w,h))
    # elastic
    dx=cv2.GaussianBlur(rng.uniform(-1,1,(h,w)).astype(np.float32),(0,0),6)*rng.uniform(10,40); dy=cv2.GaussianBlur(rng.uniform(-1,1,(h,w)).astype(np.float32),(0,0),6)*rng.uniform(10,40)
    X,Y=np.meshgrid(np.arange(w),np.arange(h)); g=cv2.remap(g,(X+dx).astype(np.float32),(Y+dy).astype(np.float32),cv2.INTER_LINEAR)
    k=int(rng.integers(0,4))
    if k: g=cv2.dilate(g,np.ones((k,k),np.uint8)) if rng.random()<.7 else cv2.erode(g,np.ones((2,2),np.uint8))
    if rng.random()<.5: g=cv2.GaussianBlur(g,(0,0),rng.uniform(.4,1.6))
    return g
def to32(g):
    s=cv2.resize(g,(32,32),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    if s.max()>0: s=s/s.max()*rng.uniform(.75,1)
    return s
def pen_stroke():
    a=np.zeros((64,64),np.uint8); n=int(rng.integers(2,6)); pts=rng.uniform(10,54,(n*3+1,2))
    # smooth random pen path through a few control points
    t=np.linspace(0,1,80); P=[]
    for k in range(80):
        u=t[k]*(n); i=min(int(u),n-1); f=u-i; p0,p1,p2,p3=pts[i*3],pts[i*3+1],pts[i*3+2],pts[i*3+3]
        P.append(((1-f)**3*p0+3*(1-f)**2*f*p1+3*(1-f)*f**2*p2+f**3*p3))
    P=np.array(P,np.float32)*[rng.uniform(.6,1.6),1]; P[:,0]=(P[:,0]-P[:,0].mean())*min(1,50/np.ptp(P[:,0]))+32
    cv2.polylines(a,[P.astype(np.int32)],False,255,int(rng.integers(2,6)))
    return a
def synth_letter():
    if rng.random()<.25: return to32(warp(pen_stroke()))
    if rng.random()<.2: 
        ch=random.choice('mwMWnNuUvV'); g=glyph(ch,random.choice(PATHS)); g=cv2.resize(g,(64,64)); M=np.float32([[rng.uniform(1.2,1.8),0,-rng.uniform(10,25)],[0,1,0]]); g=cv2.warpAffine(g,M,(64,64)); return to32(warp(g))
    ch=random.choice(string.ascii_letters); g=glyph(ch,random.choice(PATHS))
    if rng.random()<.35: g=g[:,::-1].copy()                   # reversal-like mirror
    if rng.random()<.2: g=np.maximum(g,glyph(random.choice(string.ascii_letters),random.choice(PATHS)))  # overwritten strokes
    return to32(warp(g))
def crop_to32(g,size=None):
    h,w=g.shape; s=size or int(rng.integers(max(8,min(h,w)//8),min(h,w)+1)); y=int(rng.integers(0,h-s+1)); x=int(rng.integers(0,w-s+1))
    c=g[y:y+s,x:x+s].astype(np.float32); lo,hi=np.percentile(c,5),np.percentile(c,95)
    c=np.clip((c-lo)/max(hi-lo,1),0,1)
    c=cv2.resize(c,(32,32),interpolation=cv2.INTER_AREA)
    return 1-c if rng.random()<.5 else c
def gray(n):
    im=getattr(skd,n)(); g=cv2.cvtColor(im[...,:3].astype(np.uint8),cv2.COLOR_RGB2GRAY) if im.ndim==3 else im
    if g.dtype!=np.uint8: g=(255*(g-g.min())/(np.ptp(g)+1e-9)).astype(np.uint8)
    return g
TRAIN_SRC=['astronaut','cat','coffee','brick','grass','gravel','moon','page','coins','text','immunohistochemistry','hubble_deep_field','clock','cell','logo']
VAL_SRC=['camera','rocket','retina','checkerboard','colorwheel']
def synth_other(kind,srcs,faces,digs):
    if kind==0: return crop_to32(gray(random.choice(srcs)))
    if kind==1: return crop_to32(random.choice(faces),size=None)
    if kind==2:
        d=random.choice(digs); d=cv2.resize(d,(32,32),interpolation=cv2.INTER_CUBIC).astype(np.float32); d=d/max(d.max(),1)
        d=warp((d*255).astype(np.uint8)); return to32(cv2.resize(d,(64,64)))
    if kind==3:
        c=rng.choice(['gauss','unif','sp','grad','stripes','blobs','lines','blank'])
        if c=='gauss': a=np.clip(rng.normal(.5,rng.uniform(.05,.4),(32,32)),0,1)
        elif c=='unif': a=rng.uniform(0,1,(32,32))
        elif c=='sp': a=(rng.random((32,32))<rng.uniform(.02,.3)).astype(np.float32)
        elif c=='grad': a=np.tile(np.linspace(0,1,32),(32,1)); a=a if rng.random()<.5 else a.T
        elif c=='stripes': a=(np.sin(np.arange(32)*rng.uniform(.3,2))>0).astype(np.float32); a=np.tile(a,(32,1)); a=a if rng.random()<.5 else a.T
        elif c=='blobs': a=cv2.GaussianBlur(rng.uniform(0,1,(32,32)).astype(np.float32),(0,0),rng.uniform(2,6)); a=(a-a.min())/(np.ptp(a)+1e-9)
        elif c=='lines':
            a=np.zeros((32,32),np.uint8)
            for _ in range(rng.integers(5,25)): cv2.line(a,tuple(rng.integers(0,32,2).tolist()),tuple(rng.integers(0,32,2).tolist()),255,int(rng.integers(1,3)))
            a=a.astype(np.float32)/255
        else: a=np.full((32,32),rng.uniform(0,.1),np.float32)+rng.normal(0,.01,(32,32))
        a=np.clip(a,0,1).astype(np.float32); return 1-a if rng.random()<.5 else a
    if kind==4:  # several letters in one frame (a word or a line)
        n=int(rng.integers(3,7)); row=np.hstack([cv2.resize(glyph(random.choice(string.ascii_letters),random.choice(PATHS),48),(24,48)) for _ in range(n)])
        g=cv2.resize(row,(96,48)); return to32(warp(cv2.resize(g,(64,64))) if rng.random()<.5 else cv2.resize(g,(64,64)))
def degrade(a):
    a=a[...,0] if a.ndim==3 else a
    if rng.random()<.55:
        c=rng.uniform(.35,1); b=rng.uniform(0,.5)
        a=a*c+b*(1-a*0)         # lower contrast and lift the background
        if rng.random()<.6:     # shading across the page
            gx=np.linspace(-1,1,32)[None,:]*rng.uniform(-.2,.2)+np.linspace(-1,1,32)[:,None]*rng.uniform(-.2,.2); a=a+gx
        if rng.random()<.4:     # a faint edge line, like the edge of a sheet
            r=int(rng.integers(0,3)); a[r if rng.random()<.5 else 31-r,:]+=rng.uniform(.1,.3)
        if rng.random()<.5: a=a+rng.normal(0,rng.uniform(.01,.06),a.shape)
        if rng.random()<.4: a=cv2.GaussianBlur(a.astype(np.float32),(0,0),rng.uniform(.4,1.2))
        a=np.clip(a,0,1)
    return a.astype(np.float32)
def build(n_pos,n_neg,srcs,seed):
    global rng; rng=np.random.default_rng(seed); random.seed(seed)
    lf=skd.lfw_subset(); faces=[(f*255).astype(np.uint8) for f in lf]; dg=load_digits().images.astype(np.float32)
    # face and digit splits: first 70% train, rest val
    cut=int(.7*len(faces)); dcut=int(.7*len(dg))
    F=faces[:cut] if seed==1 else faces[cut:]; D=dg[:dcut] if seed==1 else dg[dcut:]
    X=[];y=[]
    for _ in range(n_pos): X.append(degrade(synth_letter())); y.append(1)
    for i in range(n_neg): X.append(degrade(synth_other(i%5,srcs,F,D))); y.append(0)
    return np.array(X)[...,None].astype(np.float32),np.array(y)
if __name__=='__main__':
    Xt,yt=build(6000,6000,TRAIN_SRC,1); Xv,yv=build(1500,1500,VAL_SRC,2)
    np.savez_compressed('syn.npz',Xt=Xt,yt=yt,Xv=Xv,yv=yv); print(Xt.shape,Xv.shape)
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig,ax=plt.subplots(4,12,figsize=(14,5))
    for i in range(12):
        ax[0,i].imshow(Xt[i,...,0],cmap='gray'); ax[1,i].imshow(Xt[i+20,...,0],cmap='gray')
        ax[2,i].imshow(Xt[6000+i,...,0],cmap='gray'); ax[3,i].imshow(Xt[6000+i+12,...,0],cmap='gray')
    [a.axis('off') for a in ax.ravel()]; plt.savefig('/tmp/gate/samples.png',dpi=70)
