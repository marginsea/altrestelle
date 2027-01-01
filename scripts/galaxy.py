# 从欧洲南方天文台的银河全景里裁出银心一段：压掉底灰，提亮暗部
import sys
from PIL import Image, ImageFilter
import numpy as np
im=Image.open(sys.argv[1]).convert('RGB'); W,H=im.size; k=W/6000
c=im.crop([round(v*k) for v in (2030,1000,3870,2000)]); a=np.asarray(c).astype(float)/255; print(c.size,np.percentile(a.mean(2),[1,10,50,90,99]))
a=np.clip((a-.06)/.7,0,1)**.86; a*=np.array([.97,.98,1.08]); a=a.clip(0,1); Image.fromarray((a*255).astype('uint8')).save(sys.argv[2],quality=88,method=6)
