"""Bounded offline scientific adapters; no user code evaluation or downloads."""
import math
import numpy as np

EXTRA = {
    'sympy_exact_system': ('sympy', {'matrix','rhs'}),
    'scipy_linear_ode': ('scipy', {'matrix','initial','duration','samples'}),
    'scipy_linear_program': ('scipy', {'objective','constraints','boundsRhs'}),
    'scipy_welch': ('scipy', {'values','sampleRate','segmentLength'}),
    'sklearn_svm_cv': ('scikit-learn', {'features','labels','folds','seed'}),
    'statsmodels_poisson_glm': ('statsmodels', {'features','counts'}),
    'torch_mlp_regression': ('torch', {'features','targets','epochs','seed'}),
    'rdkit_conformer': ('rdkit', {'smiles','seed'}),
    'biopython_protein_alignment': ('biopython', {'sequenceA','sequenceB'}),
    'skimage_otsu': ('scikit-image', {'image'}),
}

def require(ok, msg):
    if not ok: raise ValueError(msg)

def integer(x, lo, hi):
    require(type(x) is int and lo <= x <= hi, 'integer outside bounds'); return x

def num(x):
    require(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e20, 'invalid number'); return float(x)

def vec(x, lo=1, hi=4096):
    require(isinstance(x,list) and lo<=len(x)<=hi,'invalid vector'); return np.array([num(v) for v in x])

def mat(x, rows=2048, cols=64):
    require(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols,'invalid matrix')
    return np.array([vec(r,len(x[0]),len(x[0])) for r in x])

def run_extra(op,p):
    require(op in EXTRA and isinstance(p,dict) and set(p)==EXTRA[op][1], 'invalid operation parameters')
    if op=='sympy_exact_system':
        import sympy as s
        import re
        def rational(v):
            require(type(v) is int and abs(v)<=10**20 or isinstance(v,str) and len(v)<=50 and re.fullmatch(r'[+-]?\d+(?:/[1-9]\d*)?',v), 'rational input required')
            return s.Rational(v)
        a,b=p['matrix'],p['rhs']; require(isinstance(a,list) and 1<=len(a)<=20 and isinstance(a[0],list) and 1<=len(a[0])<=20 and isinstance(b,list) and len(a)==len(b),'invalid dimensions')
        require(all(isinstance(r,list) and len(r)==len(a[0]) for r in a),'ragged matrix')
        A=s.Matrix([[rational(v) for v in row] for row in a]); B=s.Matrix([rational(v) for v in b]); rank=A.rank(); aug=A.row_join(B).rank()
        sol=s.linsolve((A,B)); return {'rank':rank,'augmentedRank':aug,'classification':'inconsistent' if aug>rank else 'unique' if rank==A.cols else 'infinite','solution':[[str(v) for v in row] for row in sol],'scope':'exact rational linear systems; symbolic free variables when underdetermined'}
    if op=='scipy_linear_ode':
        from scipy.integrate import solve_ivp
        A=mat(p['matrix'],24,24); n=len(A); y=vec(p['initial'],n,n); T=num(p['duration']); k=integer(p['samples'],2,1000)
        require(A.shape==(n,n) and 0<T<=100 and np.linalg.norm(A,np.inf)*T<=100,'ODE bounds exceeded')
        r=solve_ivp(lambda t,x:A@x,(0,T),y,t_eval=np.linspace(0,T,k),rtol=1e-9,atol=1e-11); require(r.success,'ODE failed')
        return {'times':r.t.tolist(),'values':r.y.T.tolist(),'evaluations':r.nfev,'scope':'constant linear ODE; adaptive numerical tolerances not rigorous error bounds'}
    if op=='scipy_linear_program':
        from scipy.optimize import linprog
        c=vec(p['objective'],1,64); A=mat(p['constraints'],128,64); b=vec(p['boundsRhs'],len(A),len(A)); require(A.shape[1]==len(c),'dimension mismatch')
        r=linprog(c,A_ub=A,b_ub=b,bounds=(0,None),method='highs',options={'time_limit':10});
        if not r.success: return {'classification':{2:'infeasible',3:'unbounded'}.get(r.status,'unresolved'),'solverStatus':int(r.status),'scope':'HiGHS numerical LP status, no exact certificate'}
        return {'classification':'optimal','solution':r.x.tolist(),'objective':float(r.fun),'maxViolation':float(max(0,np.max(A@r.x-b),-np.min(r.x))),'scope':'minimize c*x with A*x<=b and x>=0; numerical solution'}
    if op=='scipy_welch':
        from scipy.signal import welch
        x=vec(p['values'],8); fs=num(p['sampleRate']); n=integer(p['segmentLength'],8,len(x)); require(fs>0,'sample rate must be positive'); f,S=welch(x,fs=fs,nperseg=n)
        return {'frequencies':f.tolist(),'psd':S.tolist(),'peakFrequency':float(f[np.argmax(S)]),'scope':'Hann-window Welch one-sided PSD, half overlap, detrended segments'}
    if op=='sklearn_svm_cv':
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler
        from sklearn.svm import SVC
        from sklearn.model_selection import StratifiedKFold,cross_val_predict
        from sklearn.metrics import accuracy_score,confusion_matrix
        X=mat(p['features'],1000,32); y=vec(p['labels'],len(X),len(X)); k=integer(p['folds'],2,10); seed=integer(p['seed'],0,2**32-1)
        require(set(y)=={0,1} and min(np.sum(y==0),np.sum(y==1))>=k,'insufficient class sizes')
        pred=cross_val_predict(make_pipeline(StandardScaler(),SVC()),X,y,cv=StratifiedKFold(k,shuffle=True,random_state=seed),n_jobs=1)
        return {'accuracy':float(accuracy_score(y,pred)),'confusion':confusion_matrix(y,pred,labels=[0,1]).tolist(),'predictions':pred.tolist(),'scope':'RBF SVM stratified out-of-fold predictions; scaling within folds; no external validation'}
    if op=='statsmodels_poisson_glm':
        import statsmodels.api as sm
        import warnings
        X=mat(p['features'],2048,16); y=vec(p['counts'],len(X),len(X)); A=np.column_stack((np.ones(len(X)),X)); require(len(X)>A.shape[1] and np.linalg.matrix_rank(A)==A.shape[1] and np.all(y>=0) and np.all(y==np.floor(y)) and np.sum(y)>0,'invalid counts or rank')
        with warnings.catch_warnings():
            warnings.simplefilter('error'); r=sm.GLM(y,A,family=sm.families.Poisson()).fit(maxiter=100)
        require(r.converged,'GLM did not converge'); return {'coefficients':r.params.tolist(),'rateRatios':np.exp(r.params).tolist(),'pValues':r.pvalues.tolist(),'deviance':float(r.deviance),'scope':'Poisson GLM log link with intercept; independent counts; no offset or overdispersion correction'}
    if op=='torch_mlp_regression':
        import torch
        X=mat(p['features'],512,16); y=vec(p['targets'],len(X),len(X)); n=len(X); epochs=integer(p['epochs'],1,500); seed=integer(p['seed'],0,2**32-1); require(n>=20,'at least 20 observations')
        torch.set_num_threads(1); torch.manual_seed(seed); ids=np.random.default_rng(seed).permutation(n); te,tr=ids[:n//5],ids[n//5:]; mu=X[tr].mean(0); sd=X[tr].std(0); sd[sd==0]=1; ym=y[tr].mean(); ys=y[tr].std() or 1
        Z=torch.tensor((X-mu)/sd,dtype=torch.float32); Y=torch.tensor((y-ym)/ys,dtype=torch.float32).reshape(-1,1); model=torch.nn.Sequential(torch.nn.Linear(X.shape[1],16),torch.nn.Tanh(),torch.nn.Linear(16,1)); opt=torch.optim.Adam(model.parameters(),lr=.02); loss=torch.nn.MSELoss(); curve=[]
        for _ in range(epochs):
            opt.zero_grad(); v=loss(model(Z[tr]),Y[tr]); v.backward(); opt.step(); curve.append(float(v.detach()))
        with torch.no_grad(): pred=model(Z[te]).flatten().numpy()*ys+ym
        return {'testRMSE':float(np.sqrt(np.mean((pred-y[te])**2))),'testIndices':te.tolist(),'predictions':pred.tolist(),'lossCurve':curve,'scope':'small CPU MLP regression, fixed holdout, training-only normalization, no external validation or GPU training'}
    if op=='rdkit_conformer':
        from rdkit import Chem
        from rdkit.Chem import AllChem
        s=p['smiles']; seed=integer(p['seed'],1,2**31-1); require(isinstance(s,str) and 1<=len(s)<=256,'invalid SMILES'); m=Chem.MolFromSmiles(s); require(m is not None and 1<=m.GetNumAtoms()<=64,'invalid molecule'); m=Chem.AddHs(m); require(m.GetNumAtoms()<=256 and len(Chem.GetMolFrags(m))==1,'single bounded molecule required')
        params=AllChem.ETKDGv3(); params.randomSeed=seed; params.maxIterations=100; require(AllChem.EmbedMolecule(m,params)==0,'embedding failed'); require(AllChem.MMFFHasAllMoleculeParams(m),'MMFF parameters unavailable'); status=AllChem.MMFFOptimizeMolecule(m,maxIters=500); require(status==0,'optimization did not converge'); conf=m.GetConformer();
        return {'atoms':[a.GetSymbol() for a in m.GetAtoms()],'coordinates':conf.GetPositions().tolist(),'bonds':[[b.GetBeginAtomIdx(),b.GetEndAtomIdx()] for b in m.GetBonds()],'scope':'ETKDG/MMFF single local conformer, angstrom coordinates; not molecular dynamics, global minimum or quantum chemistry'}
    if op=='biopython_protein_alignment':
        from Bio.Align import PairwiseAligner,substitution_matrices
        a,b=p['sequenceA'],p['sequenceB']; require(all(isinstance(s,str) and 1<=len(s)<=1000 and set(s)<=set('ACDEFGHIKLMNPQRSTVWY') for s in (a,b)),'invalid protein sequence'); aligner=PairwiseAligner(mode='global',substitution_matrix=substitution_matrices.load('BLOSUM62'),open_gap_score=-10,extend_gap_score=-.5); r=aligner.align(a,b)[0]; return {'score':float(r.score),'coordinates':r.coordinates.tolist(),'alignment':str(r),'scope':'global BLOSUM62 protein alignment; no structure or function inference'}
    if op=='skimage_otsu':
        from skimage.filters import threshold_otsu
        from skimage.measure import label,regionprops
        A=mat(p['image'],256,256); require(np.ptp(A)>0,'constant image'); threshold=float(threshold_otsu(A)); mask=A>threshold; labels=label(mask,connectivity=1); regions=regionprops(labels); return {'threshold':threshold,'foregroundPixels':int(mask.sum()),'components':len(regions),'areas':[int(r.area) for r in regions],'mask':mask.astype(int).tolist(),'scope':'Otsu grayscale threshold and 4-connected components; not clinical segmentation'}
    raise ValueError('unknown operation')
