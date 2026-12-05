"""Bounded interdisciplinary scientific methods; offline, no arbitrary code."""
import math
import numpy as np

OPS = {
    'scipy_transport_fvm': ('scipy', {'initial','velocity','diffusivity','dx','dt','steps'}),
    'scipy_bootstrap_mean': ('scipy', {'values','resamples','seed'}),
    'statsmodels_arima': ('statsmodels', {'values','order','forecastSteps'}),
    'statsmodels_ipw_ate': ('statsmodels', {'features','treatment','outcomes'}),
    'sklearn_singlecell_pca': ('scikit-learn', {'counts','components'}),
    'torch_cnn_classifier': ('torch', {'images','labels','epochs','seed'}),
    'scipy_raster_zonal': ('scipy', {'values','zones','nodata'}),
    'scipy_kaplan_meier': ('scipy', {'times','events'}),
    'scipy_rigid_registration': ('scipy', {'source','target'}),
    'sympy_polynomial_system': ('sympy', {'variables','generators'}),
}

def need(ok, message):
    if not ok:
        raise ValueError(message)

def integer(x, lo, hi):
    need(type(x) is int and lo <= x <= hi, 'integer outside bounds')
    return x

def num(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e12, 'invalid number')
    return float(x)

def vec(x, lo=1, hi=4096):
    need(isinstance(x,list) and lo<=len(x)<=hi, 'invalid vector size')
    return np.array([num(v) for v in x])

def mat(x, rows=2048, cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols, 'invalid matrix')
    return np.array([vec(r,len(x[0]),len(x[0])) for r in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1], 'invalid operation fields')
    if op=='scipy_transport_fvm':
        u=vec(p['initial'],3,1024); a=num(p['velocity']); d=num(p['diffusivity']); dx=num(p['dx']); dt=num(p['dt']); steps=integer(p['steps'],1,10000)
        need(d>=0 and dx>0 and dt>0 and len(u)*steps<=2_000_000, 'invalid grid or budget')
        c=a*dt/dx; r=d*dt/dx**2; need(abs(c)+2*r<=1, 'upwind-diffusion stability condition failed')
        mass=float(u.sum()*dx); low=float(u.min()); high=float(u.max()); drift=0.
        for _ in range(steps):
            left=np.roll(u,1); right=np.roll(u,-1); u=(1-abs(c)-2*r)*u+(max(c,0)+r)*left+(max(-c,0)+r)*right
            drift=max(drift,abs(float(u.sum()*dx)-mass))
        return {'values':u.tolist(),'initialMass':mass,'massDrift':drift,'initialRange':[low,high],'finalRange':[float(u.min()),float(u.max())],'finalTime':steps*dt,'scope':'periodic 1D conservative upwind finite volume advection-diffusion; constant coefficients; not Navier-Stokes CFD'}
    if op=='scipy_bootstrap_mean':
        from scipy.stats import bootstrap
        x=vec(p['values'],3,2048); n=integer(p['resamples'],100,10000); seed=integer(p['seed'],0,2**32-1); need(n*len(x)<=10_000_000,'bootstrap budget')
        b=bootstrap((x,),np.mean,n_resamples=n,method='percentile',confidence_level=.95,random_state=seed,batch=128)
        return {'mean':float(x.mean()),'confidence95':[float(b.confidence_interval.low),float(b.confidence_interval.high)],'standardError':float(b.standard_error),'scope':'iid percentile bootstrap mean; dependent samples require different resampling; coverage not guaranteed'}
    if op=='statsmodels_arima':
        from statsmodels.tsa.arima.model import ARIMA
        import warnings
        x=vec(p['values'],24,1024); order=p['order']; need(isinstance(order,list) and len(order)==3,'ARIMA order required'); a,d,b=[integer(v,0,2) for v in order]; need(d<=1 and a+b<=3 and np.ptp(x)>0,'unsupported order or constant series'); h=integer(p['forecastSteps'],1,100)
        with warnings.catch_warnings():
            warnings.simplefilter('error'); fit=ARIMA(x,order=(a,d,b)).fit()
        need(fit.mle_retvals.get('converged',False),'ARIMA not converged'); f=fit.get_forecast(h)
        return {'forecast':np.asarray(f.predicted_mean).tolist(),'confidence95':np.asarray(f.conf_int()).tolist(),'aic':float(fit.aic),'parameters':fit.params.tolist(),'scope':'nonseasonal ARIMA, model-based forecast intervals; no independent validation or automatic order selection'}
    if op=='statsmodels_ipw_ate':
        import statsmodels.api as sm
        import warnings
        X=mat(p['features'],2048,12); n=len(X); a=vec(p['treatment'],n,n); y=vec(p['outcomes'],n,n); A=np.column_stack([np.ones(n),X]); need(set(a)=={0,1} and min(sum(a==0),sum(a==1))>=5 and n>A.shape[1]+5 and np.linalg.matrix_rank(A)==A.shape[1],'invalid treatment design')
        with warnings.catch_warnings():
            warnings.simplefilter('error'); f=sm.GLM(a,A,family=sm.families.Binomial()).fit(maxiter=100)
        e=f.predict(A); need(f.converged and np.all((e>=.05)&(e<=.95)),'propensity overlap/convergence failed'); w1=a/e; w0=(1-a)/(1-e); mu1=float(w1@y/w1.sum()); mu0=float(w0@y/w0.sum())
        return {'estimate':mu1-mu0,'weightedMeans':[mu0,mu1],'propensityRange':[float(e.min()),float(e.max())],'effectiveSampleSizes':[float(w0.sum()**2/(w0@w0)),float(w1.sum()**2/(w1@w1))],'scope':'Hajek normalized IPW point estimate; assumes measured confounders, positivity and correct propensity model; no causal guarantee or standard error'}
    if op=='sklearn_singlecell_pca':
        from sklearn.decomposition import PCA
        C=mat(p['counts'],1024,128); n,g=C.shape; k=integer(p['components'],1,min(10,n-1,g)); lib=C.sum(1); need(n>=3 and np.all(C>=0) and np.all(C==np.floor(C)) and np.all(lib>0),'invalid cell-by-gene counts'); Z=np.log1p(C/lib[:,None]*1e4); need(np.any(np.var(Z,axis=0)>0),'no varying genes'); model=PCA(n_components=k,svd_solver='full'); embedding=model.fit_transform(Z)
        return {'embedding':embedding.tolist(),'explainedVarianceRatio':model.explained_variance_ratio_.tolist(),'loadings':model.components_.tolist(),'librarySizes':lib.tolist(),'scope':'cell-by-gene counts, library-size normalization to 1e4, log1p and centered PCA; no batch correction, cell type inference or differential expression'}
    if op=='torch_cnn_classifier':
        import torch
        n=len(p['images']) if isinstance(p['images'],list) else 0; need(20<=n<=256,'image count outside bounds'); X=np.array([mat(im,32,32) for im in p['images']]); need(X.ndim==3 and min(X.shape[1:])>=4,'image shape invalid'); y=vec(p['labels'],n,n); epochs=integer(p['epochs'],1,150); seed=integer(p['seed'],0,2**32-1); need(set(y)=={0,1} and min(sum(y==0),sum(y==1))>=10,'need ten images per class'); rng=np.random.default_rng(seed); tr=[];te=[]
        for c in (0,1):
            ids=rng.permutation(np.flatnonzero(y==c)); k=max(2,len(ids)//5); te.extend(ids[:k]);tr.extend(ids[k:])
        mu=X[tr].mean(); sd=X[tr].std() or 1.; torch.set_num_threads(1); torch.manual_seed(seed); T=torch.tensor((X-mu)/sd,dtype=torch.float32).unsqueeze(1); Y=torch.tensor(y,dtype=torch.long); model=torch.nn.Sequential(torch.nn.Conv2d(1,4,3,padding=1),torch.nn.ReLU(),torch.nn.Flatten(),torch.nn.Linear(4*X.shape[1]*X.shape[2],2)); opt=torch.optim.Adam(model.parameters(),lr=.01); loss=torch.nn.CrossEntropyLoss(); curve=[]
        for _ in range(epochs):
            opt.zero_grad(); v=loss(model(T[tr]),Y[tr]); v.backward(); opt.step(); curve.append(float(v.detach()))
        with torch.no_grad(): pred=model(T[te]).argmax(1).numpy()
        return {'accuracy':float(np.mean(pred==y[te])),'testIndices':[int(i) for i in te],'predictions':pred.tolist(),'lossCurve':curve,'scope':'bounded CPU CNN binary grayscale classification, stratified holdout and training-only normalization; not diagnostic or GPU-scale training'}
    if op=='scipy_raster_zonal':
        from scipy.ndimage import labeled_comprehension
        V=mat(p['values'],256,256); Z=mat(p['zones'],256,256); missing=num(p['nodata']); need(V.shape==Z.shape and np.all(Z==np.floor(Z)) and np.all((Z>=0)&(Z<=1e6)),'invalid zone raster'); mask=(V!=missing)&(Z>0); ids=np.unique(Z[mask]); need(0<len(ids)<=128,'zone count invalid'); values=V[mask]; labels=Z[mask].astype(int); ids=ids.astype(int)
        means=labeled_comprehension(values,labels,ids,np.mean,float,np.nan); sums=labeled_comprehension(values,labels,ids,np.sum,float,np.nan); counts=labeled_comprehension(values,labels,ids,len,int,0)
        return {'zones':[{'id':int(i),'count':int(c),'mean':float(m),'sum':float(s)} for i,c,m,s in zip(ids,counts,means,sums)],'validPixels':int(mask.sum()),'scope':'equal-area pixel zonal summaries for aligned numeric rasters; zone 0 and nodata excluded; not georeferencing or area-weighted GIS analysis'}
    if op=='scipy_kaplan_meier':
        from scipy.stats import norm
        t=vec(p['times'],2); e=vec(p['events'],len(t),len(t)); need(np.all(t>=0) and np.all(np.isin(e,[0,1])),'invalid survival observations'); s=1.; g=0.; rows=[]; median=None; z=float(norm.ppf(.975))
        for x in sorted(set(t[e==1])):
            at=int(sum(t>=x)); d=int(sum((t==x)&(e==1))); s*=1-d/at
            if at>d: g+=d/(at*(at-d))
            if 0<s<1:
                h=math.log(-math.log(s)); se=math.sqrt(g)/abs(math.log(s)); lo=math.exp(-math.exp(h+z*se)); hi=math.exp(-math.exp(h-z*se))
            else: lo=hi=s
            rows.append({'time':float(x),'atRisk':at,'events':d,'survival':s,'confidence95':[lo,hi]})
            if median is None and s<=.5: median=float(x)
        return {'rows':rows,'medianSurvival':median,'n':len(t),'scope':'Kaplan-Meier with Greenwood log-log pointwise intervals at event times; endpoint intervals degenerate by convention; independent right censoring; no individual prognosis'}
    if op=='scipy_rigid_registration':
        from scipy.linalg import svd
        X=mat(p['source'],1024,3); Y=mat(p['target'],1024,3); n,d=X.shape; need(X.shape==Y.shape and d in (2,3) and n>=d+1,'matched landmarks required'); a=X.mean(0); b=Y.mean(0); A=X-a; B=Y-b; need(np.linalg.matrix_rank(A)==d and np.linalg.matrix_rank(B)==d,'landmarks rank deficient'); U,_,Vt=svd(A.T@B); D=np.eye(d); D[-1,-1]=np.linalg.det(U@Vt); R=U@D@Vt; shift=b-a@R; pred=X@R+shift
        return {'rotation':R.tolist(),'translation':shift.tolist(),'aligned':pred.tolist(),'rmse':float(np.sqrt(np.mean(np.sum((pred-Y)**2,axis=1)))),'scope':'Kabsch proper rigid registration of matched row-vector landmarks; no correspondence search or deformation'}
    if op=='sympy_polynomial_system':
        import sympy as s
        import re
        names=p['variables']; gens=p['generators']; need(isinstance(names,list) and 2<=len(names)<=3 and all(isinstance(v,str) and re.fullmatch(r'[a-z]',v) for v in names) and len(set(names))==len(names),'invalid variable names'); need(isinstance(gens,list) and 1<=len(gens)<=4,'generator budget'); xs=s.symbols(' '.join(names)); polys=[]
        for g in gens:
            need(isinstance(g,list) and 1<=len(g)<=24,'term budget'); poly=0
            for term in g:
                need(isinstance(term,list) and len(term)==len(xs)+1,'term format [rational,powers...]'); c=term[0]; need(type(c) is int and abs(c)<=10**9 or isinstance(c,str) and len(c)<=20 and re.fullmatch(r'[+-]?\d+(?:/[1-9]\d*)?',c),'invalid rational'); powers=[integer(v,0,4) for v in term[1:]]; need(sum(powers)<=4,'degree budget'); poly+=s.Rational(c)*math.prod(x**k for x,k in zip(xs,powers))
            polys.append(poly)
        G=s.groebner(polys,*xs,domain=s.QQ,order='lex'); need(len(G.polys)<=64,'basis output budget'); return {'basis':[str(g.as_expr()) for g in G.polys],'zeroDimensional':bool(G.is_zero_dimensional),'unitIdeal':list(G)==[1],'scope':'exact lex Groebner basis over Q from bounded rational terms; dimension flag does not enumerate real solutions; subprocess time limit applies'}
    raise ValueError('unregistered operation')
