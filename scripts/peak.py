# 从用户给的雪山图里取出山和冰川：去掉外框、月亮、星星，天空往上淡成透明
import sys
from PIL import Image, ImageFilter
import numpy as np
im=Image.open(sys.argv[1]).convert('RGB'); print(im.size)
k=im.width/1206; a=np.asarray(im).astype(float); lum=a.mean(2)
im=im.crop([round(v*k) for v in (58,110,1168,817)]); W,H=im.size
op=im
for f in (ImageFilter.MinFilter(7),ImageFilter.MaxFilter(7),ImageFilter.GaussianBlur(2.5)): op=op.filter(f)
A=np.asarray(im).astype(float); O=np.asarray(op).astype(float); L=np.asarray(op.convert('L')).astype(float)
# 山脊：照着图描的一条折线（原图坐标）
P=[(56,424),(140,420),(200,404),(300,383),(322,384),(380,352),(450,346),(540,371),(605,343),(690,351),(752,377),(800,359),(880,377),(960,383),(1025,378),(1080,395),(1170,404)]
ridge=np.interp(np.arange(W)/k+58,[p[0] for p in P],[(p[1]-110)*k for p in P])
# 描线附近逐列找雪的上沿：连着几个点都亮、比上面的天亮一截；找不到的（黑石头）用两边的接上
G=A.mean(2); xs=[]; ys=[]
for x in range(W):
    y0=int(ridge[x]); best=None
    for y in range(y0-3,y0+int(17*k)):
        up=np.median(G[y-7:y-2,x]); dn=G[y+1:y+6,x].min()
        if dn>118 and dn-up>34: best=y; break
    if best is not None: xs.append(x); ys.append(best)
xs=np.array(xs); ys=np.array(ys,float); q=np.interp(np.arange(W),xs,ys); med=np.median(np.lib.stride_tricks.sliding_window_view(np.pad(q,14,mode='edge'),29),axis=1); keep=abs(ys-med[xs])<5*k
ridge=np.interp(np.arange(W),xs[keep],ys[keep]); print('找到',keep.sum(),'/',W); ridge=np.convolve(np.pad(ridge,1,mode='edge'),[.25,.5,.25],'valid')
yy=np.arange(H)[:,None]; m=np.clip((ridge[None,:]-yy)/2,0,1)[...,None]
out=A*(1-m)+O*m
S=3 if W<1300 else 2
big=Image.fromarray(out.clip(0,255).astype('uint8')).resize((W*S*2//3 if S==3 else W*S,H*S*2//3 if S==3 else H*S),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6,60,2))
W2,H2=big.size; R=np.interp(np.arange(W2)/W2*W,np.arange(W),ridge)/H*H2; far=np.clip(1-np.arange(W2)/W2/.1,0,1)[None,:]; al=np.clip((np.arange(H2)[:,None]-R[None,:]-.5+20*far)/(2.5+70*far),0,1) # 山脊以上全透，银河才能从山后升起来
B=np.dstack([np.asarray(big),(al*255).astype('uint8')])
Image.fromarray(B).save(sys.argv[2],quality=88,method=6)
sky=[O[int(H*t)].mean(0).round() for t in (.02,.12,.22,.32)]; print(sky,W2,H2,ridge.min()/H,ridge.max()/H,A[-5:].mean((0,1)))
bg=Image.new('RGB',big.size,(255,0,90)); v=Image.open(sys.argv[2]); bg.paste(v,mask=v.split()[3]); bg.resize((1100,int(1100*H2/W2))).save('pk.jpg')
