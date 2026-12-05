"""Bounded cross-disciplinary science methods using NumPy and SciPy."""
import math
import numpy as np

OPS={
    'scipy_discrete_lqr':('scipy',{'A','B','Q','R'}),
    'scipy_michaelis_menten':('scipy',{'substrate','velocity'}),
    'scipy_idw_interpolation':('scipy',{'points','values','query','neighbors','power'}),
    'scipy_savgol':('scipy',{'samples','window','order','derivative','spacing'}),
    'scipy_ks_two_sample':('scipy',{'a','b'}),
    'numpy_gc_windows':('numpy',{'sequence','window','stride'}),
    'numpy_hhi_concentration':('numpy',{'weights'}),
    'scipy_image_morphology':('scipy',{'mask','radius','method'}),
    'scipy_dirichlet_marginals':('scipy',{'counts','prior','confidence'}),
    'numpy_diffusion_modes':('numpy',{'length','diffusivity','coefficients','positions','times'}),
}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def num(v):
    need(type(v) in (int,float) and math.isfinite(v) and abs(v)<=1e12,'finite bounded numeric input required');return float(v)

def integer(v,a,b):
    need(type(v) is int and a<=v<=b,'integer outside bounds');return v

def vec(v,a,b):
    need(isinstance(v,list) and a<=len(v)<=b,'vector size outside bounds');return np.array([num(x) for x in v])

def mat(v,r,c):
    need(isinstance(v,list) and 1<=len(v)<=r and isinstance(v[0],list) and 1<=len(v[0])<=c,'matrix size outside bounds');return np.array([vec(x,len(v[0]),len(v[0])) for x in v])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='scipy_discrete_lqr':
        from scipy.linalg import solve_discrete_are
        A=mat(p['A'],32,32);B=mat(p['B'],32,16);Q=mat(p['Q'],32,32);R=mat(p['R'],16,16);n=len(A);m=B.shape[1]
        need(A.shape==(n,n) and B.shape==(n,m) and Q.shape==(n,n) and R.shape==(m,m),'matrix shape mismatch')
        need(np.allclose(Q,Q.T,rtol=1e-12,atol=1e-12) and np.allclose(R,R.T,rtol=1e-12,atol=1e-12),'symmetric costs required')
        need(np.linalg.eigvalsh(Q).min()>=0 and np.linalg.eigvalsh(R).min()>0,'positive semidefinite Q and positive definite R required')
        try:
            P=solve_discrete_are(A,B,Q,R);K=np.linalg.solve(R+B.T@P@B,B.T@P@A);rho=float(max(abs(np.linalg.eigvals(A-B@K))))
        except np.linalg.LinAlgError as e:raise ValueError('Riccati equation not solved') from e
        res=A.T@P@A-P-A.T@P@B@K+Q;rel=float(np.linalg.norm(res)/max(1.,np.linalg.norm(P),np.linalg.norm(Q)))
        need(np.isfinite(K).all() and np.isfinite(P).all() and rho<1 and rel<1e-7,'unstable or inaccurate Riccati solution')
        return {'gain':K.tolist(),'riccati':P.tolist(),'spectralRadius':rho,'relativeResidual':rel,'scope':'discrete-time infinite-horizon linear quadratic regulator u=-Kx; stabilizing numerical solution, no actuator constraints or safety certification'}
    if op=='scipy_michaelis_menten':
        from scipy.optimize import least_squares
        s=vec(p['substrate'],4,2048);v=vec(p['velocity'],len(s),len(s));need(np.all(s>=0) and np.all(v>=0) and len(np.unique(s))>=4 and s.max()>0 and v.max()>0,'four distinct nonnegative concentrations and nonzero response required')
        xs=s/s.max();ys=v/v.max()
        fit=least_squares(lambda b:b[0]*xs/(b[1]+xs)-ys,[1.,.5],bounds=([1e-9,1e-9],[1e6,1e6]),max_nfev=500)
        need(fit.success and np.linalg.cond(fit.jac)<1e8 and np.all(fit.x>1.01e-9) and np.all(fit.x<.99e6),'kinetic parameters not identifiable within bounds')
        vmax=float(fit.x[0]*v.max());km=float(fit.x[1]*s.max());pred=vmax*s/(km+s)
        return {'vmax':vmax,'km':km,'fitted':pred.tolist(),'rmse':float(np.sqrt(np.mean((pred-v)**2))),'scope':'unweighted initial-rate Michaelis-Menten fit with positive Vmax and Km; no substrate inhibition, parameter interval or mechanistic confirmation'}
    if op=='scipy_idw_interpolation':
        from scipy.spatial import cKDTree
        a=mat(p['points'],4096,3);q=mat(p['query'],4096,3);v=vec(p['values'],len(a),len(a));k=integer(p['neighbors'],1,min(64,len(a)));power=num(p['power'])
        need(a.shape[1] in (2,3) and q.shape[1]==a.shape[1] and len(np.unique(a,axis=0))==len(a) and .1<=power<=8,'unique matching Cartesian coordinates and bounded power required')
        d,i=cKDTree(a).query(q,k=k,workers=1);d=np.asarray(d).reshape(len(q),k);i=np.asarray(i).reshape(len(q),k)
        exact=d[:,0]==0;safe=np.where(d==0,1,d);w=(safe[:,0,None]/safe)**power;z=np.sum(w*v[i],axis=1)/w.sum(axis=1);z[exact]=v[i[exact,0]]
        need(np.isfinite(z).all(),'nonfinite interpolation');return {'values':z.tolist(),'nearestDistances':d[:,0].tolist(),'scope':'local Euclidean inverse-distance interpolation with exact sample reproduction; no CRS conversion, kriging uncertainty or spatial independence assumption'}
    if op=='scipy_savgol':
        from scipy.signal import savgol_filter
        y=vec(p['samples'],3,8192);w=integer(p['window'],3,min(101,len(y)));o=integer(p['order'],0,6);d=integer(p['derivative'],0,o);spacing=num(p['spacing']);need(w%2==1 and o<w and spacing>=1e-9,'odd window, lower order and positive spacing required')
        z=savgol_filter(y,w,o,deriv=d,delta=spacing,mode='interp');need(np.isfinite(z).all(),'nonfinite filter output')
        return {'values':z.tolist(),'derivative':d,'spacing':spacing,'scope':'Savitzky-Golay local polynomial on equally spaced samples; interpolation edge mode, no automatic window selection or error propagation'}
    if op=='scipy_ks_two_sample':
        from scipy.stats import ks_2samp
        a=vec(p['a'],2,4096);b=vec(p['b'],2,4096);r=ks_2samp(a,b,alternative='two-sided',method='asymp')
        need(math.isfinite(r.statistic) and math.isfinite(r.pvalue),'invalid KS result')
        return {'statistic':float(r.statistic),'pValue':float(r.pvalue),'tiesPresent':bool(len(np.unique(np.r_[a,b]))<len(a)+len(b)),'scope':'two-sided asymptotic two-sample Kolmogorov-Smirnov test; independent continuous samples assumed, p-value not exact for ties or small samples'}
    if op=='numpy_gc_windows':
        raw=p['sequence'];need(isinstance(raw,str) and 1<=len(raw)<=100000,'bounded DNA string required');s=raw.upper();need(set(s)<=set('ACGTN'),'only ACGTN accepted')
        w=integer(p['window'],1,len(s));stride=integer(p['stride'],1,len(s));starts=np.arange(0,len(s)-w+1,stride);need(len(starts)<=4096,'too many windows')
        a=np.frombuffer(s.encode('ascii'),dtype=np.uint8);gc=np.r_[0,np.cumsum((a==67)|(a==71))];valid=np.r_[0,np.cumsum(a!=78)];n=valid[starts+w]-valid[starts];g=gc[starts+w]-gc[starts]
        return {'starts':starts.tolist(),'validBases':n.tolist(),'gcFraction':[float(x/y) if y else None for x,y in zip(g,n)],'scope':'zero-based complete windows, N excluded from denominator; all-N windows reported null; no genome alignment or gene prediction'}
    if op=='numpy_hhi_concentration':
        x=vec(p['weights'],1,4096);need(np.all(x>=0) and x.sum()>0,'nonnegative nonzero weights required');s=x/x.sum();h=float(s@s)
        return {'shares':s.tolist(),'hhi':h,'hhi10000':10000*h,'effectiveNumber':1/h,'scope':'descriptive Herfindahl-Hirschman concentration of supplied categories; no market definition, competition-law or causal inference'}
    if op=='scipy_image_morphology':
        from scipy.ndimage import binary_opening,binary_closing,binary_erosion,binary_dilation
        a=mat(p['mask'],256,256);r=integer(p['radius'],1,12);method=p['method'];f={'opening':binary_opening,'closing':binary_closing,'erosion':binary_erosion,'dilation':binary_dilation}
        need(np.all((a==0)|(a==1)) and isinstance(method,str) and method in f,'binary mask and registered morphology required');g=np.arange(-r,r+1);st=g[:,None]**2+g[None,:]**2<=r*r;z=f[method](a.astype(bool),structure=st,border_value=0)
        return {'mask':z.astype(int).tolist(),'foregroundPixels':int(z.sum()),'scope':'2D binary morphology with circular pixel footprint and zero-valued exterior; no physical calibration or clinical interpretation'}
    if op=='scipy_dirichlet_marginals':
        from scipy.stats import beta
        raw=p['counts'];need(isinstance(raw,list) and 2<=len(raw)<=128,'category count outside bounds');x=np.array([integer(v,0,100000000) for v in raw],dtype=float);a=vec(p['prior'],len(x),len(x));c=num(p['confidence']);need(np.all((a>=1e-6)&(a<=1e6)) and .001<=c<=.9999,'positive bounded prior and credibility required');post=x+a;total=post.sum();other=np.array([sum(post[:i])+sum(post[i+1:]) for i in range(len(post))]);lo=beta.ppf((1-c)/2,post,other);hi=beta.ppf((1+c)/2,post,other);need(np.isfinite(lo).all() and np.isfinite(hi).all(),'nonfinite posterior bounds')
        return {'posteriorAlpha':post.tolist(),'means':(post/total).tolist(),'intervals':np.column_stack((lo,hi)).tolist(),'scope':'Dirichlet-multinomial conjugate posterior with equal-tail marginal beta intervals; not simultaneous credible region or independence of components'}
    if op=='numpy_diffusion_modes':
        L=num(p['length']);D=num(p['diffusivity']);a=vec(p['coefficients'],1,64);x=vec(p['positions'],1,256);t=vec(p['times'],1,256);need(1e-6<=L<=1e6 and 0<D<=1e6 and np.all((x>=0)&(x<=L)) and np.all(t>=0),'positive diffusion geometry and in-domain positions/times required');k=np.arange(1,len(a)+1)*np.pi/L;spatial=np.sin(k[:,None]*x);spatial[:,(x==0)|(x==L)]=0;decay=np.exp(-D*t[:,None]*k[None,:]**2);z=(decay*a)@spatial;need(np.isfinite(z).all(),'nonfinite diffusion solution')
        return {'values':z.tolist(),'positions':x.tolist(),'times':t.tolist(),'scope':'analytic truncated sine expansion for one-dimensional constant diffusivity heat equation with zero Dirichlet boundaries; coefficients supplied, no source, nonlinear medium or general geometry'}
    raise ValueError('unregistered operation')
