"""Trains the small letter-or-not model used by the site (docs/models/letter_gate.onnx).
Run from the project root: python tools/letter_gate/make_data.py && python tools/letter_gate/train_gate.py
Then export with tools/export_to_onnx.py gatekeeper.keras docs/models/letter_gate.onnx.
The paper CNN is not changed. Real letters are used only for testing, never for training."""
import numpy as np, glob, cv2, sys, os
sys.path.insert(0,'python'); import predict
import tensorflow as tf
tf.keras.utils.set_random_seed(3)
d=np.load('syn.npz'); Xt,yt,Xv,yv=d['Xt'],d['yt'],d['Xv'],d['yv']
def real_letters():
    fs=sorted(glob.glob('tests/fixtures/gate/pos/*')+glob.glob('tests/fixtures/real_approx/*.png')+glob.glob('docs/assets/tile-*.png'))
    out=[];names=[]
    for f in fs:
        g=cv2.imread(f,0); out.append(predict.prepare_image(g,'auto').reshape(32,32,1)); names.append(os.path.basename(f))
    return np.array(out,np.float32),names
R,names=real_letters(); print('real letters',len(R))
np.save('real.npy',R)
m=tf.keras.Sequential([tf.keras.layers.Input((32,32,1)),
 tf.keras.layers.Conv2D(16,3,padding='same',activation='relu'),tf.keras.layers.MaxPool2D(),
 tf.keras.layers.Conv2D(32,3,padding='same',activation='relu'),tf.keras.layers.MaxPool2D(),
 tf.keras.layers.Flatten(),tf.keras.layers.Dropout(.3),tf.keras.layers.Dense(32,activation='relu'),tf.keras.layers.Dense(1,activation='sigmoid')])
m.compile('adam','binary_crossentropy',metrics=['accuracy'])
m.fit(Xt,yt,epochs=12,batch_size=128,validation_data=(Xv,yv),verbose=2)
pv=m.predict(Xv,verbose=0)[:,0]; pr=m.predict(R,verbose=0)[:,0]
print('synthetic val acc',((pv>.5)==yv).mean(),'neg flagged other(p<.5):',(pv[yv==0]<.5).mean(),'pos kept:',(pv[yv==1]>=.5).mean())
print('REAL letters p(letter): min %.3f  median %.3f  below0.5: %d of %d'%(pr.min(),np.median(pr),(pr<.5).sum(),len(pr)))
print('lowest real:',sorted(zip(pr.round(3),names))[:6])
m.save('gatekeeper.keras'); np.save('pr.npy',pr)
