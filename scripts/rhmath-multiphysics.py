"""Bounded numerical methods for interdisciplinary scientific models."""
import math
import numpy as np

OPS={
 'scipy_poisson_3d':('scipy',{'source','spacing'}),
 'numpy_gray_scott':('numpy',{'u','v','diffusionU','diffusionV','feed','kill','dt','steps'}),
 'scipy_ordinary_kriging':('scipy',{'coordinates','values','prediction','range','sill','nugget'}),
 'scipy_spectral_unmix':('scipy',{'basis','spectra'}),
 'scipy_gene_set_enrichment':('scipy',{'universe','selected','geneSets'}),
 'scipy_variant_association':('scipy',{'dosage','phenotype','covariates'}),
 'numpy_periodic_neighbors':('numpy',{'fractional','box','cutoff'}),
 'scipy_thermal_quantum':('scipy',{'hamiltonian','thermalEnergy'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def number(x):
    need(type(x) in (int,float) and abs(x)<=1e10 and math.isfinite(x),'invalid finite number'); return float(x)

def integer(x,a,b):
    need(type(x) is int and a<=x<=b,'integer outside bounds'); return x

def vector(x,a=1,b=4096):
    need(isinstance(x,list) and a<=len(x)<=b,'invalid vector'); return np.array([number(v) for v in x])

def matrix(x,rows=512,cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols,'invalid matrix'); return np.array([vector(r,len(x[0]),len(x[0])) for r in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='scipy_poisson_3d':
        from scipy.fft import dstn,idstn
        f=p['source']; need(isinstance(f,list) and 2<=len(f)<=32,'invalid depth'); F=np.array([matrix(layer,32,32) for layer in f]); need(min(F.shape)>=2,'grid dimensions must be at least two'); h=vector(p['spacing'],3,3); need(np.all((h>=1e-6)&(h<=1e6)),'invalid spacings')
        ev=[4*np.sin(np.pi*np.arange(1,n+1)/(2*(n+1)))**2/d**2 for n,d in zip(F.shape,h)]
        U=idstn(dstn(F,type=1,norm='ortho')/(ev[0][:,None,None]+ev[1][None,:,None]+ev[2][None,None,:]),type=1,norm='ortho')
        P=np.pad(U,1); A=sum((2*U-(P[:-2,1:-1,1:-1] if i==0 else P[1:-1,:-2,1:-1] if i==1 else P[1:-1,1:-1,:-2])-(P[2:,1:-1,1:-1] if i==0 else P[1:-1,2:,1:-1] if i==1 else P[1:-1,1:-1,2:]))/d**2 for i,d in enumerate(h))
        err=float(np.linalg.norm(A-F)/max(1.,np.linalg.norm(F))); need(err<1e-7,'discrete residual exceeds tolerance')
        return {'values':U.tolist(),'relativeResidual':err,'shape':list(F.shape),'scope':'3D uniform Cartesian finite differences for negative Laplacian, homogeneous Dirichlet boundary, interior grid only; not arbitrary mesh or certified continuum error'}
    if op=='numpy_gray_scott':
        U=matrix(p['u'],64,64); V=matrix(p['v'],64,64); need(U.shape==V.shape and min(U.shape)>=3 and np.all((U>=0)&(U<=1)) and np.all((V>=0)&(V<=1)),'invalid initial fields')
        du,dv,f,k,dt=[number(p[a]) for a in ('diffusionU','diffusionV','feed','kill','dt')]; steps=integer(p['steps'],1,2000); need(min(du,dv,f,k)>=0 and dt>0 and dt*(4*max(du,dv)+f+k+2)<=.8 and steps*U.size<=4_000_000,'explicit stability or work budget exceeded')
        def lap(a):
            # Periodic stencil without four full-array roll allocations.
            out=np.empty_like(a)
            out[:,1:]=a[:,:-1];out[:,0]=a[:,-1]
            out[:,:-1]+=a[:,1:];out[:,-1]+=a[:,0]
            out[1:,:]+=a[:-1,:];out[0,:]+=a[-1,:]
            out[:-1,:]+=a[1:,:];out[-1,:]+=a[0,:]
            return out-4*a
        for _ in range(steps):
            uvv=U*V*V; U,V=U+dt*(du*lap(U)-uvv+f*(1-U)),V+dt*(dv*lap(V)+uvv-(f+k)*V)
            need(np.all(np.isfinite(U)) and np.all(np.isfinite(V)) and min(U.min(),V.min())>=0 and max(U.max(),V.max())<=2,'explicit solution left admissible numerical range')
        return {'u':U.tolist(),'v':V.tolist(),'duration':steps*dt,'scope':'Gray–Scott reaction diffusion on unit-spacing periodic grid, explicit Euler with bounded step/work; exploratory simulation, no continuum convergence claim'}
    if op=='scipy_ordinary_kriging':
        from scipy.spatial.distance import cdist
        from scipy.linalg import solve
        X=matrix(p['coordinates'],256,3); n,d=X.shape; y=vector(p['values'],n,n); Q=matrix(p['prediction'],256,3); a,s,nug=[number(p[k]) for k in ('range','sill','nugget')]; need(n>=3 and d in (2,3) and Q.shape[1]==d and a>0 and s>0 and nug>=0,'invalid spatial model')
        D=cdist(X,X); need(np.all(D[np.triu_indices(n,1)]>0),'duplicate locations'); C=s*np.exp(-D/a)+nug*np.eye(n); M=np.block([[C,np.ones((n,1))],[np.ones((1,n)),np.zeros((1,1))]]); need(np.linalg.cond(M)<1e10,'ill-conditioned kriging system')
        c=s*np.exp(-cdist(X,Q)/a); W=solve(M,np.vstack((c,np.ones((1,len(Q))))),assume_a='sym'); var=s-np.sum(W[:-1]*c,axis=0)-W[-1]; need(np.min(var)>=-1e-8*s,'negative kriging variance')
        return {'predictions':(y@W[:-1]).tolist(),'latentVariance':np.maximum(var,0).tolist(),'weightSumError':float(np.max(abs(W[:-1].sum(0)-1))),'scope':'ordinary kriging with fixed isotropic exponential covariance and independent observation nugget; latent spatial variance, no variogram fitting or geographic coordinate projection'}
    if op=='scipy_spectral_unmix':
        from scipy.optimize import nnls
        B=matrix(p['basis'],512,32); Y=matrix(p['spectra'],512,64); need(B.shape[0]==Y.shape[0] and B.shape[0]>=B.shape[1] and np.all(B>=0) and np.all(Y>=0) and np.linalg.matrix_rank(B)==B.shape[1],'nonnegative full-rank spectral basis required')
        fits=[nnls(B,Y[:,j]) for j in range(Y.shape[1])]; W=np.array([w for w,_ in fits]); return {'weights':W.tolist(),'residualNorm':[float(r) for _,r in fits],'reconstructed':(B@W.T).tolist(),'scope':'nonnegative linear least-squares spectral unmixing with supplied aligned endmembers; no normalization, sum-to-one constraint or baseline correction'}
    if op=='scipy_gene_set_enrichment':
        from scipy.stats import hypergeom
        def ids(x,limit):
            need(isinstance(x,list) and 1<=len(x)<=limit and all(isinstance(v,str) and 0<len(v)<=80 for v in x) and len(set(x))==len(x),'invalid or duplicate gene IDs'); return set(x)
        U=ids(p['universe'],4096); S=ids(p['selected'],4096); need(S<=U,'selected genes outside universe'); sets=p['geneSets']; need(isinstance(sets,list) and 1<=len(sets)<=128,'invalid gene set count'); rows=[]
        for i,x in enumerate(sets):
            G=ids(x,4096); need(G<=U,'gene set outside universe'); rows.append({'index':i,'size':len(G),'overlap':len(S&G)})
        probs=hypergeom.sf(np.array([r['overlap'] for r in rows])-1,len(U),[r['size'] for r in rows],len(S))
        need(np.isfinite(probs).all(),'nonfinite enrichment probabilities')
        for r,prob in zip(rows,probs):r['pValue']=float(prob)
        order=np.argsort([r['pValue'] for r in rows]); q=1.; m=len(rows)
        for rank in range(m,0,-1):
            i=int(order[rank-1]); q=min(q,rows[i]['pValue']*m/rank); rows[i]['adjustedP']=q
        return {'sets':rows,'universeSize':len(U),'selectedSize':len(S),'scope':'one-sided hypergeometric over-representation with BH adjustment across supplied sets; assumes fixed background and selected list, no expression-level model or ontology service'}
    if op=='scipy_variant_association':
        from scipy.stats import t
        G=matrix(p['dosage'],2048,128); n,m=G.shape; y=vector(p['phenotype'],n,n); Z=matrix(p['covariates'],2048,16); need(len(Z)==n and np.all((G>=0)&(G<=2)),'invalid dosage or covariate rows'); X=np.column_stack((np.ones(n),Z)); d=X.shape[1]; need(n>d+2 and np.linalg.matrix_rank(X)==d and np.linalg.cond(X)<1e8,'rank-deficient or insufficient covariate design')
        Q,_=np.linalg.qr(X,mode='reduced'); yr=y-Q@(Q.T@y); gr=G-Q@(Q.T@G); ss=np.sum(gr*gr,axis=0); df=n-d-1; rows=[]
        for i in range(m):
            if ss[i]<=1e-12: rows.append({'index':i,'status':'unresolved'}); continue
            beta=float(gr[:,i]@yr/ss[i]); resid=yr-gr[:,i]*beta; se=float(np.sqrt((resid@resid)/df/ss[i]));
            if se<=1e-14: rows.append({'index':i,'status':'unresolved'}); continue
            rows.append({'index':i,'status':'completed','beta':beta,'se':se,'pValue':float(2*t.sf(abs(beta/se),df))})
        good=[r for r in rows if r['status']=='completed']; need(good,'no estimable variant'); count=len(good)
        for r in good:r['bonferroniP']=min(1.,count*r['pValue'])
        return {'variants':rows,'degreesOfFreedom':df,'scope':'additive quantitative-trait OLS association with shared covariate QR residualization and Bonferroni across estimable variants; unrelated independent samples assumed; no ancestry, kinship, imputation or clinical interpretation'}
    if op=='numpy_periodic_neighbors':
        X=matrix(p['fractional'],1024,3); box=vector(p['box'],3,3); cutoff=number(p['cutoff']); need(X.shape[1]==3 and np.all((X>=0)&(X<1)) and np.all(box>0) and 0<cutoff<=box.min()/2,'orthorhombic box, wrapped fractional coordinates and minimum-image cutoff required'); pairs=[]; counts=np.zeros(len(X),dtype=int)
        for i in range(len(X)-1):
            D=X[i+1:]-X[i]; D=(D-np.rint(D))*box; r=np.linalg.norm(D,axis=1); need(np.all(r>1e-12),'overlapping positions'); hits=np.flatnonzero(r<=cutoff); need(len(pairs)+len(hits)<=20000,'neighbor output budget exceeded')
            for k in hits:
                j=i+1+int(k); pairs.append([i,j,float(r[k])]); counts[i]+=1;counts[j]+=1
        return {'pairs':pairs,'coordinationNumbers':counts.tolist(),'scope':'orthorhombic periodic minimum-image neighbor pairs, no triclinic cells, bonding inference or atomistic force calculation'}
    if op=='scipy_thermal_quantum':
        from scipy.linalg import eigh
        H=matrix(p['hamiltonian'],64,64); T=number(p['thermalEnergy']); need(H.shape[0]==H.shape[1] and np.allclose(H,H.T,rtol=1e-12,atol=1e-12) and T>0,'real symmetric Hamiltonian and positive kBT required'); E,V=eigh(H)
        # Gaps larger than the representable Boltzmann range have zero weight.
        with np.errstate(over='ignore',under='ignore'):
            w=np.exp(-(E-E[0])/T)
        w/=w.sum(); rho=(V*w)@V.T; mean=float(w@E); nz=w>0; entropy=float(-w[nz]@np.log(w[nz]));
        return {'energies':E.tolist(),'probabilities':w.tolist(),'densityMatrix':rho.tolist(),'meanEnergy':mean,'entropyOverKB':entropy,'trace':float(np.trace(rho)),'scope':'canonical thermal state of supplied finite real symmetric Hamiltonian, energy units consistent with kBT; no ab initio electronic structure or many-body basis construction'}
    raise ValueError('unknown operation')
