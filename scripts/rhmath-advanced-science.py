"""Bounded advanced scientific methods, using explicit numeric data only."""
import math
import re
import numpy as np

OPS = {
    'scipy_periodic_navier_stokes': ('scipy', {'vorticity','viscosity','dt','steps'}),
    'scipy_competing_risks': ('scipy', {'times','events'}),
    'scipy_meta_paule_mandel': ('scipy', {'effects','variances'}),
    'sklearn_nested_logistic': ('scikit-learn', {'features','labels','folds','seed'}),
    'biopython_neighbor_joining': ('biopython', {'names','sequences'}),
    'rdkit_morgan_similarity': ('rdkit', {'smiles','radius'}),
    'networkx_louvain': ('networkx', {'nodeCount','edges','seed'}),
    'pyproj_raster_resample': ('pyproj', {'raster','sourceBounds','targetBounds','sourceEPSG','targetEPSG','targetShape','nodata'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def num(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e12,'invalid numeric value'); return float(x)

def integer(x,a,b):
    need(type(x) is int and a<=x<=b,'integer outside limits'); return x

def vec(x,a=1,b=4096):
    need(isinstance(x,list) and a<=len(x)<=b,'vector size invalid'); return np.array([num(v) for v in x])

def mat(x,rows=1024,cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols,'matrix size invalid'); return np.array([vec(r,len(x[0]),len(x[0])) for r in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'unregistered fields')
    if op=='scipy_periodic_navier_stokes':
        from scipy.fft import fft2,ifft2,fftfreq
        w=mat(p['vorticity'],64,64); n=len(w); nu=num(p['viscosity']); dt=num(p['dt']); steps=integer(p['steps'],1,500); need(w.shape==(n,n) and n>=8 and n%2==0 and nu>=0 and dt>0 and steps*n*n<=1_000_000,'invalid flow grid or budget')
        k=fftfreq(n,1/n); kx,ky=np.meshgrid(k,k); k2=kx*kx+ky*ky; mask=(abs(kx)<n/3)&(abs(ky)<n/3); inv=np.zeros_like(k2); np.divide(1,k2,out=inv,where=k2>0)
        W=fft2(w); need(abs(W[0,0])<=1e-10*max(1,np.max(abs(W))) and np.max(abs(W[~mask]))<=1e-10*max(1,np.max(abs(W))),'require zero-mean, band-limited vorticity'); W*=mask; W[0,0]=0
        def velocity(A):
            psi=A*inv; return ifft2(1j*ky*psi).real,ifft2(-1j*kx*psi).real
        def rhs(A):
            u,v=velocity(A); limit=dt*(max(abs(k[abs(k)<n/3]))*(np.max(abs(u))+np.max(abs(v)))+nu*np.max(k2[mask])); need(limit<=.4,'conservative RK4 step budget exceeded'); wx=ifft2(1j*kx*A).real; wy=ifft2(1j*ky*A).real; return (-fft2(u*wx+v*wy)-nu*k2*A)*mask
        def diag(A):
            u,v=velocity(A); z=ifft2(A).real; return float(np.mean(u*u+v*v)/2),float(np.mean(z*z)/2)
        e,z=diag(W); history=[[0,e,z]]
        for i in range(steps):
            a=rhs(W); b=rhs(W+dt*a/2); c=rhs(W+dt*b/2); d=rhs(W+dt*c); W+=dt*(a+2*b+2*c+d)/6; W*=mask; W[0,0]=0
            if (i+1)%max(1,steps//100)==0 or i+1==steps: history.append([(i+1)*dt,*diag(W)])
        u,v=velocity(W); div=ifft2(1j*kx*fft2(u)+1j*ky*fft2(v)).real
        return {'vorticity':ifft2(W).real.tolist(),'u':u.tolist(),'v':v.tolist(),'diagnostics':history,'maxDivergence':float(np.max(abs(div))),'scope':'2D incompressible periodic vorticity Navier-Stokes, 2pi square, zero mean flow, 2/3 dealiasing and RK4; no walls, turbulence closure or certified continuum error'}
    if op=='scipy_competing_risks':
        t=vec(p['times'],2); e=vec(p['events'],len(t),len(t)); need(np.all(t>=0) and np.all(np.isin(e,[0,1,2])),'event codes 0 censor, 1 or 2 competing events'); S=1.; a=b=0.; rows=[]
        for x in sorted(set(t[e>0])):
            n=int(sum(t>=x)); d1=int(sum((t==x)&(e==1))); d2=int(sum((t==x)&(e==2))); a+=S*d1/n; b+=S*d2/n; S*=1-(d1+d2)/n; rows.append({'time':float(x),'atRisk':n,'events1':d1,'events2':d2,'survival':S,'incidence1':a,'incidence2':b})
        return {'rows':rows,'incidence1':a,'incidence2':b,'survival':S,'massError':abs(a+b+S-1),'scope':'Aalen-Johansen cumulative incidence, two competing causes, tied events before censoring; no confidence intervals or patient-level prediction'}
    if op=='scipy_meta_paule_mandel':
        from scipy.optimize import brentq
        from scipy.stats import norm,t
        y=vec(p['effects'],3,512); v=vec(p['variances'],len(y),len(y)); need(np.all(v>=1e-12),'positive variances required'); df=len(y)-1
        def stats(tau):
            w=1/(v+tau); m=float(w@y/w.sum()); q=float(w@((y-m)**2)); return m,q,float(w.sum())
        _,q0,_=stats(0); hi=max(1,float(np.var(y))); tau=0.
        if q0>df:
            while stats(hi)[1]>df and hi<1e28: hi*=2
            need(stats(hi)[1]<=df,'heterogeneity bracket unresolved'); tau=float(brentq(lambda x:stats(x)[1]-df,0,hi))
        m,q,sw=stats(tau); se=math.sqrt(1/sw); z=float(norm.ppf(.975)); hk=float(t.ppf(.975,df))*math.sqrt(max(1,q/df)/sw)
        return {'effect':m,'tauSquared':tau,'qFixed':q0,'iSquared':max(0,(q0-df)/q0) if q0 else 0,'normalCI95':[m-z*se,m+z*se],'modifiedHartungKnappCI95':[m-hk,m+hk],'scope':'independent study effects on common scale, Paule-Mandel random effects, modified Hartung-Knapp interval; not publication-bias or evidence-quality assessment'}
    if op=='sklearn_nested_logistic':
        from sklearn.model_selection import StratifiedKFold,GridSearchCV
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import accuracy_score,roc_auc_score,brier_score_loss
        X=mat(p['features'],1000,32); y=vec(p['labels'],len(X),len(X)); k=integer(p['folds'],2,5); seed=integer(p['seed'],0,2**32-2); need(set(y)=={0,1} and min(sum(y==0),sum(y==1))>=2*k,'insufficient class counts'); prob=np.zeros(len(y)); choices=[]
        for tr,te in StratifiedKFold(k,shuffle=True,random_state=seed).split(X,y):
            inner=min(k,int(min(sum(y[tr]==0),sum(y[tr]==1)))); need(inner>=2,'inner fold too small'); pipe=make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000,random_state=seed)); fit=GridSearchCV(pipe,{'logisticregression__C':[.01,.1,1,10]},cv=StratifiedKFold(inner,shuffle=True,random_state=seed+1),scoring='neg_log_loss',n_jobs=1,error_score='raise').fit(X[tr],y[tr]); prob[te]=fit.predict_proba(X[te])[:,1]; choices.append(float(fit.best_params_['logisticregression__C']))
        return {'probabilities':prob.tolist(),'selectedC':choices,'accuracy':float(accuracy_score(y,prob>=.5)),'auc':float(roc_auc_score(y,prob)),'brier':float(brier_score_loss(y,prob)),'scope':'nested stratified CV, scaling and C selection within training folds; pooled out-of-fold metrics, no independent external validation'}
    if op=='biopython_neighbor_joining':
        from Bio.Phylo.TreeConstruction import DistanceMatrix,DistanceTreeConstructor
        from Bio import Phylo
        import io
        names=p['names']; seq=p['sequences']; need(isinstance(names,list) and isinstance(seq,list) and 3<=len(names)<=64 and len(names)==len(seq) and all(isinstance(n,str) and re.fullmatch(r'[A-Za-z0-9_]{1,40}',n) for n in names) and len(set(names))==len(names),'invalid taxa names'); need(all(isinstance(s,str) and 1<=len(s)<=2000 and set(s)<=set('ACGT') for s in seq) and len(set(map(len,seq)))==1,'aligned ungapped DNA required'); length=len(seq[0]); D=[[sum(a!=b for a,b in zip(seq[i],seq[j]))/length for j in range(i+1)] for i in range(len(seq))]; tree=DistanceTreeConstructor().nj(DistanceMatrix(names,D)); stream=io.StringIO(); Phylo.write(tree,stream,'newick')
        return {'newick':stream.getvalue().strip(),'negativeBranches':sum(c.branch_length is not None and c.branch_length< -1e-12 for c in tree.find_clades()),'distanceLowerTriangle':D,'scope':'neighbor joining from observed p-distances of supplied aligned sequences; no alignment, substitution correction, bootstrap or molecular clock'}
    if op=='rdkit_morgan_similarity':
        from rdkit import Chem,DataStructs
        from rdkit.Chem import rdFingerprintGenerator
        S=p['smiles']; radius=integer(p['radius'],1,3); need(isinstance(S,list) and 2<=len(S)<=128,'molecule count invalid'); mols=[]
        for s in S:
            need(isinstance(s,str) and 1<=len(s)<=512,'invalid SMILES'); m=Chem.MolFromSmiles(s); need(m is not None and 1<=m.GetNumAtoms()<=256,'invalid molecule'); mols.append(m)
        g=rdFingerprintGenerator.GetMorganGenerator(radius=radius,fpSize=2048); F=[g.GetFingerprint(m) for m in mols]; return {'canonicalSmiles':[Chem.MolToSmiles(m) for m in mols],'similarity':[list(DataStructs.BulkTanimotoSimilarity(f,F)) for f in F],'scope':'2048-bit Morgan fingerprint Tanimoto similarity, radius specified; not activity, toxicity or chemical identity verification'}
    if op=='networkx_louvain':
        import networkx as nx
        n=integer(p['nodeCount'],2,256); edges=p['edges']; seed=integer(p['seed'],0,2**32-1); need(isinstance(edges,list) and 1<=len(edges)<=4096,'edge budget'); G=nx.Graph(); G.add_nodes_from(range(n))
        for e in edges:
            need(isinstance(e,list) and len(e)==2,'edge format'); a,b=[integer(v,0,n-1) for v in e]; need(a!=b and not G.has_edge(a,b),'invalid edge'); G.add_edge(a,b)
        c=sorted([sorted(s) for s in nx.community.louvain_communities(G,seed=seed)],key=lambda s:s[0]); return {'communities':c,'modularity':float(nx.community.modularity(G,c)),'scope':'unweighted undirected Louvain heuristic, fixed seed, resolution 1; not unique/global optimum'}
    if op=='pyproj_raster_resample':
        from pyproj import Transformer,network
        V=mat(p['raster'],256,256); src=vec(p['sourceBounds'],4,4); dst=vec(p['targetBounds'],4,4); a=integer(p['sourceEPSG'],1,99999); b=integer(p['targetEPSG'],1,99999); allowed={4326,3857,*range(32601,32661),*range(32701,32761)}; shape=p['targetShape']; need(isinstance(shape,list) and len(shape)==2,'target shape required'); h,w=[integer(x,1,256) for x in shape]; missing=num(p['nodata']); need(a in allowed and b in allowed and src[0]<src[2] and src[1]<src[3] and dst[0]<dst[2] and dst[1]<dst[3],'unsupported CRS or bounds'); network.set_network_enabled(False)
        xx,yy=np.meshgrid(dst[0]+(np.arange(w)+.5)*(dst[2]-dst[0])/w,dst[3]-(np.arange(h)+.5)*(dst[3]-dst[1])/h); x,y=Transformer.from_crs(b,a,always_xy=True).transform(xx,yy); x=np.asarray(x); y=np.asarray(y); valid=np.isfinite(x)&np.isfinite(y)&(x>=src[0])&(x<src[2])&(y>src[1])&(y<=src[3]); R=np.full((h,w),missing); rr=np.floor((src[3]-y[valid])/(src[3]-src[1])*V.shape[0]).astype(int); cc=np.floor((x[valid]-src[0])/(src[2]-src[0])*V.shape[1]).astype(int); R[valid]=V[np.clip(rr,0,V.shape[0]-1),np.clip(cc,0,V.shape[1]-1)]
        return {'raster':R.tolist(),'validPixels':int(np.sum(R!=missing)),'targetBounds':dst.tolist(),'targetEPSG':b,'scope':'axis-aligned north-up pixel centers, inverse CRS transform, nearest-neighbor sample, explicit nodata; not area-conservative or rotated GeoTIFF reprojection'}
    raise ValueError('unregistered operation')
