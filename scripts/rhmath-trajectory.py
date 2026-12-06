"""Bounded molecular trajectory and acoustic feature adapters."""
import math
import numpy as np

OPS={
    'mdtraj_rmsd':('mdtraj',{'coordinates','elements','referenceFrame'}),
    'mdtraj_geometry':('mdtraj',{'coordinates','elements','pairs','angles'}),
    'mdtraj_gyration':('mdtraj',{'coordinates','elements'}),
    'librosa_mfcc':('librosa',{'samples','sampleRate','fftLength','hopLength','coefficients'}),
    'librosa_spectral':('librosa',{'samples','sampleRate','fftLength','hopLength'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def integer(v,a,b):
    need(type(v) is int and a<=v<=b,'integer outside bounds');return v

def number(v):
    need(type(v) in (int,float) and math.isfinite(v) and abs(v)<=1e6,'invalid finite number');return float(v)

def trajectory(p):
    import mdtraj as md
    xyz=p['coordinates'];els=p['elements'];need(isinstance(els,list) and 3<=len(els)<=256 and all(isinstance(e,str) and 1<=len(e)<=3 for e in els),'invalid atom elements');n=len(els)
    need(isinstance(xyz,list) and 1<=len(xyz)<=128 and len(xyz)*n<=16384,'trajectory size exceeds budget')
    need(all(isinstance(f,list) and len(f)==n and all(isinstance(v,list) and len(v)==3 for v in f) for f in xyz),'invalid trajectory shape')
    X=np.array([[[number(v) for v in q] for q in f] for f in xyz],dtype=np.float32)
    top=md.Topology(); chain=top.add_chain(); residue=top.add_residue('MOL',chain)
    for i,e in enumerate(els):
        try: element=md.element.get_by_symbol(e)
        except (KeyError,ValueError): raise ValueError('unknown element') from None
        need(element.atomic_number>0,'invalid element');top.add_atom(e+str(i+1),element,residue)
    return md.Trajectory(X,top)

def audio(p):
    x=p['samples'];need(isinstance(x,list) and 32<=len(x)<=32768,'sample count outside bounds');y=np.array([number(v) for v in x]);need(np.max(np.abs(y))<=1 and np.any(y!=0),'normalized nonzero waveform required')
    sr=integer(p['sampleRate'],1000,96000);fft=integer(p['fftLength'],32,2048);hop=integer(p['hopLength'],8,fft);need(fft<=len(y) and fft&(fft-1)==0 and (1+(len(y)-fft)//hop)*fft<=2_000_000,'FFT size or work budget exceeded');return y,sr,fft,hop

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op.startswith('mdtraj_'):
        import mdtraj as md
        t=trajectory(p)
        if op=='mdtraj_rmsd':
            i=integer(p['referenceFrame'],0,t.n_frames-1);center=t.xyz-t.xyz.mean(axis=1,keepdims=True);need(all(np.linalg.matrix_rank(f,tol=1e-6)>=2 for f in center),'noncollinear atoms required for stable alignment');r=md.rmsd(t,t,frame=i,parallel=False);need(np.isfinite(r).all(),'nonfinite RMSD');return {'rmsdNm':r.tolist(),'referenceFrame':i,'scope':'MDTraj least-squares aligned all-atom RMSD, coordinates in nm; no periodic unwrapping or trajectory generation'}
        if op=='mdtraj_geometry':
            def indices(v,width):
                need(isinstance(v,list) and 1<=len(v)<=128,'invalid geometry count');out=[]
                for row in v:
                    need(isinstance(row,list) and len(row)==width,'invalid geometry indices');idx=[integer(k,0,t.n_atoms-1) for k in row];need(len(set(idx))==width,'duplicate atom indices');out.append(idx)
                return out
            pairs=indices(p['pairs'],2);angles=indices(p['angles'],3);D=md.compute_distances(t,pairs,periodic=False);A=md.compute_angles(t,angles,periodic=False);need(np.isfinite(D).all() and np.isfinite(A).all() and np.all(D>1e-8),'invalid geometry');
            for a,b,c in angles: need(np.all(np.linalg.norm(t.xyz[:,a]-t.xyz[:,b],axis=1)>1e-8) and np.all(np.linalg.norm(t.xyz[:,c]-t.xyz[:,b],axis=1)>1e-8),'undefined angle')
            return {'distancesNm':D.tolist(),'anglesRadians':A.tolist(),'scope':'MDTraj selected nonperiodic pair distances and bond angles in supplied frames; no bonding inference'}
        masses=np.array([a.element.mass for a in t.topology.atoms]);center=np.sum(t.xyz*masses[None,:,None],axis=1)/masses.sum();rg=np.sqrt(np.sum(masses[None,:]*np.sum((t.xyz-center[:,None,:])**2,axis=2),axis=1)/masses.sum());return {'radiusNm':rg.tolist(),'centerOfMassNm':center.tolist(),'scope':'mass-weighted radius of gyration and center of mass using MDTraj element masses; unwrapped Cartesian coordinates in nm required'}
    import librosa
    y,sr,fft,hop=audio(p)
    S=np.abs(librosa.stft(y,n_fft=fft,hop_length=hop,center=False));times=(np.arange(S.shape[1])*hop+fft/2)/sr
    if op=='librosa_mfcc':
        k=integer(p['coefficients'],1,20);nmel=min(40,fft//2);need(k<=nmel,'coefficient count exceeds mel bands');M=librosa.feature.melspectrogram(S=S*S,sr=sr,n_fft=fft,n_mels=nmel);F=librosa.feature.mfcc(S=librosa.power_to_db(M),n_mfcc=k);need(np.isfinite(F).all(),'nonfinite MFCC');return {'timesSeconds':times.tolist(),'mfcc':F.tolist(),'scope':'librosa MFCC from fixed Hann STFT, power mel spectrogram and dB transform; no speech recognition or clinical diagnosis'}
    centroid=librosa.feature.spectral_centroid(S=S,sr=sr,n_fft=fft)[0];bandwidth=librosa.feature.spectral_bandwidth(S=S,sr=sr,n_fft=fft)[0];rolloff=librosa.feature.spectral_rolloff(S=S,sr=sr,n_fft=fft,roll_percent=.85)[0];return {'timesSeconds':times.tolist(),'centroidHz':centroid.tolist(),'bandwidthHz':bandwidth.tolist(),'rolloff85Hz':rolloff.tolist(),'scope':'librosa spectral descriptors per non-centered Hann STFT frame; normalized waveform, no source identification or diagnosis'}
