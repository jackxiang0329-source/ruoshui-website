"""Bounded interdisciplinary numerical research methods; explicit inputs only."""
import math
import numpy as np

OPS = {
    'scipy_plane_stress_fem': ('scipy', {'nodes','triangles','young','poisson','thickness','loads','fixedDofs'}),
    'scipy_periodic_heat_2d': ('scipy', {'initial','diffusivity','duration'}),
    'scipy_sobol_uncertainty': ('scipy', {'lower','upper','linear','quadratic','power','seed'}),
    'scipy_d_optimal_design': ('scipy', {'candidates','runs','regularization'}),
    'statsmodels_panel_did': ('statsmodels', {'before','after','treated'}),
    'scipy_lomb_scargle': ('scipy', {'times','values','frequencies'}),
    'sklearn_singlecell_clusters': ('scikit-learn', {'counts','components','clusters','seed'}),
    'skimage_deconvolution': ('scikit-image', {'image','psf','iterations'}),
    'numpy_hydrology_metrics': ('numpy', {'observed','simulated'}),
    'scipy_fraunhofer_diffraction': ('scipy', {'aperture','spacing','wavelength','distance'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def num(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e12,'invalid number'); return float(x)

def integer(x,a,b):
    need(type(x) is int and a<=x<=b,'integer outside limits'); return x

def vec(x,a=1,b=4096):
    need(isinstance(x,list) and a<=len(x)<=b,'invalid vector'); return np.array([num(v) for v in x])

def mat(x,rows=1024,cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols,'invalid matrix'); return np.array([vec(r,len(x[0]),len(x[0])) for r in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid fields')
    if op=='scipy_plane_stress_fem':
        from scipy.linalg import solve, eigvalsh
        X=mat(p['nodes'],128,2); n=len(X); E=num(p['young']); nu=num(p['poisson']); h=num(p['thickness']); F=vec(p['loads'],2*n,2*n)
        need(X.shape==(n,2) and n>=3 and E>0 and -1<nu<.5 and h>0,'invalid geometry or elastic constants')
        ts=p['triangles']; fs=p['fixedDofs']; need(isinstance(ts,list) and 1<=len(ts)<=256 and isinstance(fs,list) and 1<=len(fs)<2*n,'invalid mesh or constraints')
        fixed=set(integer(i,0,2*n-1) for i in fs); need(len(fixed)==len(fs),'duplicate constraints'); free=sorted(set(range(2*n))-fixed); K=np.zeros((2*n,2*n)); D=E/(1-nu*nu)*np.array([[1,nu,0],[nu,1,0],[0,0,(1-nu)/2]]); elems=[]; seen=set(); used=set()
        for t in ts:
            need(isinstance(t,list) and len(t)==3,'invalid triangle'); ids=[integer(i,0,n-1) for i in t]; key=tuple(sorted(ids)); need(len(set(ids))==3 and key not in seen,'duplicate or degenerate triangle'); seen.add(key); used.update(ids)
            xy=X[ids]; M=np.column_stack((np.ones(3),xy-xy[0])); area=abs(np.linalg.det(M))/2; need(area>1e-12*max(1,float(np.max(abs(xy-xy[0])))**2),'degenerate triangle'); g=np.linalg.inv(M)[1:]; B=np.zeros((3,6)); B[0,::2]=g[0]; B[1,1::2]=g[1]; B[2,::2]=g[1]; B[2,1::2]=g[0]; dofs=[j for i in ids for j in (2*i,2*i+1)]; K[np.ix_(dofs,dofs)]+=area*h*(B.T@D@B); elems.append((B,dofs))
        need(len(used)==n,'unused nodes'); A=K[np.ix_(free,free)]; eig=eigvalsh(A); need(eig[0]>1e-12*eig[-1],'singular or ill-conditioned stiffness'); u=np.zeros(2*n); u[free]=solve(A,F[free],assume_a='pos'); r=K@u-F; residual=float(np.max(abs(r[free]))); need(residual<=1e-7*max(1,float(np.max(abs(F)))),'equilibrium residual failed')
        stress=[(D@B@u[ids]).tolist() for B,ids in elems]; return {'displacements':u.reshape(n,2).tolist(),'stress':stress,'reactions':[{'dof':i,'force':float(r[i])} for i in sorted(fixed)],'maxResidual':residual,'strainEnergy':float(u@K@u/2),'scope':'linear isotropic plane-stress constant-strain triangular FEM, zero prescribed DOFs, user-supplied valid mesh; no mesh intersection check, nonlinear or structural certification'}
    if op=='scipy_periodic_heat_2d':
        from scipy.fft import fft2,ifft2,fftfreq
        U=mat(p['initial'],128,128); a=num(p['diffusivity']); t=num(p['duration']); need(min(U.shape)>=4 and a>=0 and t>=0,'invalid periodic heat inputs'); kx=fftfreq(U.shape[0],1/U.shape[0]); ky=fftfreq(U.shape[1],1/U.shape[1]); V=ifft2(fft2(U)*np.exp(-a*t*(kx[:,None]**2+ky[None,:]**2))).real
        return {'values':V.tolist(),'meanDrift':float(abs(V.mean()-U.mean())),'initialEnergy':float(np.mean(U**2)),'finalEnergy':float(np.mean(V**2)),'scope':'Fourier solution of periodic heat equation on [0,2pi]^2 for sampled trigonometric interpolant; no nonperiodic boundary or continuum error certificate'}
    if op=='scipy_sobol_uncertainty':
        from scipy.stats import qmc
        lo=vec(p['lower'],1,16); hi=vec(p['upper'],len(lo),len(lo)); b=vec(p['linear'],len(lo),len(lo)); q=vec(p['quadratic'],len(lo),len(lo)); m=integer(p['power'],4,14); seed=integer(p['seed'],0,2**32-1); need(np.all(hi>lo),'strict uniform intervals required'); X=qmc.scale(qmc.Sobol(len(lo),scramble=True,seed=seed).random_base2(m),lo,hi); Y=X@b+(X*X)@q
        moments=[(hi**j-lo**j)/(j*(hi-lo)) for j in range(2,6)]; ex,ex2,ex3,ex4=moments; expected=float(b@ex+q@ex2); variance=float(np.sum(b*b*(ex2-ex*ex)+2*b*q*(ex3-ex*ex2)+q*q*(ex4-ex2*ex2))); need(variance>=-1e-8*max(1,abs(expected)**2),'analytic variance cancellation')
        return {'samples':len(Y),'mean':float(Y.mean()),'standardDeviation':float(Y.std()),'quantiles':np.quantile(Y,[.025,.5,.975]).tolist(),'analyticMean':expected,'analyticVariance':max(0.,variance),'scope':'scrambled Sobol QMC propagation through additive quadratic response with independent uniform inputs; analytic moment cross-check; quantiles not confidence intervals'}
    if op=='scipy_d_optimal_design':
        from scipy.linalg import solve
        X=mat(p['candidates'],512,16); A=np.column_stack((np.ones(len(X)),X)); r=integer(p['runs'],A.shape[1],min(128,len(A))); lam=num(p['regularization']); need(lam>0 and np.linalg.matrix_rank(A)==A.shape[1],'rank-deficient design or invalid regularization'); M=lam*np.eye(A.shape[1]); selected=[]; available=np.ones(len(A),dtype=bool)
        for _ in range(r):
            score=np.sum(A*solve(M,A.T,assume_a='pos').T,axis=1); score[~available]=-np.inf; i=int(np.argmax(score)); selected.append(i); available[i]=False; M+=np.outer(A[i],A[i])
        B=A[selected]; return {'indices':selected,'design':X[selected].tolist(),'rank':int(np.linalg.matrix_rank(B)),'regularizedLogDeterminant':float(np.linalg.slogdet(M)[1]),'scope':'greedy regularized D-optimal approximate design without replacement for linear main-effects model with intercept; not global optimum'}
    if op=='statsmodels_panel_did':
        import statsmodels.api as sm
        y0=vec(p['before'],10,4096); y1=vec(p['after'],len(y0),len(y0)); a=vec(p['treated'],len(y0),len(y0)); need(set(a)=={0,1} and min(sum(a==0),sum(a==1))>=5,'need five paired units per group'); y=y1-y0; A=np.column_stack((np.ones(len(a)),a)); fit=sm.OLS(y,A).fit(cov_type='HC3'); need(float(fit.bse[1])>0,'zero robust variance')
        return {'estimate':float(fit.params[1]),'standardError':float(fit.bse[1]),'confidence95':fit.conf_int()[1].tolist(),'pValue':float(fit.pvalues[1]),'n':len(a),'scope':'two-period paired-unit difference-in-differences, HC3 heteroskedasticity-robust inference for independent units; parallel trends not testable with one pre-period, no causal guarantee'}
    if op=='scipy_lomb_scargle':
        from scipy.signal import lombscargle
        t=vec(p['times'],8,2048); y=vec(p['values'],len(t),len(t)); f=vec(p['frequencies'],2,2048); need(np.all(np.diff(t)>0) and np.all(f>0) and np.all(np.diff(f)>0) and np.ptp(y)>0 and len(t)*len(f)<=2_000_000,'invalid irregular series or frequency grid'); z=lombscargle(t,y,2*np.pi*f,normalize=True,floating_mean=True); need(np.all(np.isfinite(z)),'degenerate frequency grid'); k=int(np.argmax(z))
        return {'frequencies':f.tolist(),'power':z.tolist(),'peakFrequency':float(f[k]),'scope':'generalized Lomb-Scargle normalized periodogram on user frequency grid; no false-alarm significance or alias rejection'}
    if op=='sklearn_singlecell_clusters':
        from sklearn.decomposition import PCA
        from sklearn.cluster import KMeans
        from sklearn.metrics import silhouette_score
        C=mat(p['counts'],1024,128); n,g=C.shape; d=integer(p['components'],1,min(n-1,g,12)); k=integer(p['clusters'],2,min(n-1,12)); seed=integer(p['seed'],0,2**32-1); lib=C.sum(1); need(np.all(C>=0) and np.all(C==np.floor(C)) and np.all(lib>0),'invalid cell counts'); Z=np.log1p(C/lib[:,None]*1e4); need(np.any(np.var(Z,axis=0)>0),'no varying genes'); model=PCA(n_components=d,svd_solver='full'); X=model.fit_transform(Z); need(len(np.unique(X,axis=0))>=k,'insufficient distinct cells'); labels=KMeans(n_clusters=k,n_init=10,random_state=seed).fit_predict(X); need(len(set(labels))==k,'clustering unresolved')
        return {'embedding':X.tolist(),'labels':labels.tolist(),'clusterSizes':np.bincount(labels,minlength=k).tolist(),'silhouette':float(silhouette_score(X,labels)),'scope':'library normalization, log1p, PCA and k-means; exploratory cell clusters, no batch correction, cell type annotation or statistical validation'}
    if op=='skimage_deconvolution':
        from skimage.restoration import richardson_lucy
        A=mat(p['image'],128,128); P=mat(p['psf'],15,15); n=integer(p['iterations'],1,100); need(np.all(A>=0) and np.all(P>=0) and P.sum()>0 and all(v%2 for v in P.shape) and all(x<=y for x,y in zip(P.shape,A.shape)),'invalid nonnegative image or odd-sized PSF'); scale=float(A.max()); need(scale>0,'empty signal'); V=richardson_lucy(A/scale,P/P.sum(),num_iter=n,clip=False)*scale; need(np.all(np.isfinite(V)),'deconvolution unresolved')
        return {'image':V.tolist(),'inputSum':float(A.sum()),'outputSum':float(V.sum()),'scope':'Richardson-Lucy iterative deconvolution with known normalized PSF and zero-extension boundary; noise amplification possible, no diagnostic use'}
    if op=='numpy_hydrology_metrics':
        y=vec(p['observed'],3); z=vec(p['simulated'],len(y),len(y)); need(np.all(y>=0) and np.all(z>=0) and y.mean()>0 and np.std(y)>0 and np.std(z)>0,'nonnegative nonconstant series required'); r=float(np.corrcoef(y,z)[0,1]); alpha=float(z.std()/y.std()); beta=float(z.mean()/y.mean()); nse=1-float(np.sum((z-y)**2)/np.sum((y-y.mean())**2)); kge=1-math.sqrt((r-1)**2+(alpha-1)**2+(beta-1)**2)
        return {'nashSutcliffe':nse,'klingGupta':kge,'correlation':r,'variabilityRatio':alpha,'biasRatio':beta,'rmse':float(np.sqrt(np.mean((z-y)**2))),'scope':'paired equal-time hydrologic series, NSE and 2009 KGE; no temporal validation or missing-data imputation'}
    if op=='scipy_fraunhofer_diffraction':
        from scipy.fft import fft2,fftshift,fftfreq
        A=mat(p['aperture'],128,128); dx=num(p['spacing']); wave=num(p['wavelength']); z=num(p['distance']); need(min(A.shape)>=4 and np.all(A>=0) and np.any(A>0) and dx>0 and wave>0 and z>0,'invalid optical inputs'); extent=max(A.shape)*dx; fresnel=extent**2/(wave*z); need(fresnel<=.1,'far-field approximation fails Fresnel-number check'); I=abs(fftshift(fft2(A)))**2; I/=I.max(); x=fftshift(fftfreq(A.shape[1],dx))*wave*z; y=fftshift(fftfreq(A.shape[0],dx))*wave*z; need(np.max(abs(x))/z<=.2 and np.max(abs(y))/z<=.2,'paraxial screen grid exceeds limit')
        return {'intensity':I.tolist(),'screenX':x.tolist(),'screenY':y.tolist(),'fresnelNumber':fresnel,'scope':'sampled scalar Fraunhofer diffraction, normalized intensity, paraxial far-field grid; no vector electromagnetic or near-field solution'}
    raise ValueError('unknown operation')
