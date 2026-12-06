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
    'numpy_bland_altman':('numpy',{'a','b'}),
    'scipy_fisher_exact_2x2':('scipy',{'table'}),
    'numpy_deming_regression':('numpy',{'x','y','varianceRatio'}),
    'numpy_fdr_bh':('numpy',{'pValues','alpha'}),
    'numpy_shannon_diversity':('numpy',{'abundance'}),
    'numpy_gini':('numpy',{'values'}),
    'numpy_multiclass_metrics':('numpy',{'actual','predicted','classes'}),
    'numpy_plane_stress':('numpy',{'sigmaX','sigmaY','tauXY'}),
    'numpy_thin_film_reflectance':('numpy',{'incidentIndex','filmIndex','substrateIndex','thickness','wavelengths'}),
    'scipy_signal_cross_correlation':('scipy',{'a','b','maxLag'}),
}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def num(v):
    need(type(v) in (int,float) and abs(v)<=1e12 and math.isfinite(v),'finite bounded numeric input required');return float(v)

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
        # Squared KD-tree distances can underflow for tiny coordinate separations.
        # Resolve exact matches without weights; recompute rare near-zero rows stably.
        near=np.flatnonzero(d[:,0]<1e-150)
        exact_points={tuple(point):j for j,point in enumerate(a)} if len(near) else {}
        z=np.empty(len(q));exact=np.zeros(len(q),dtype=bool)
        for row in near:
            match=exact_points.get(tuple(q[row]))
            if match is not None:
                exact[row]=True;z[row]=v[match];d[row,0]=0;continue
            distances=np.hypot.reduce(a-q[row],axis=1)
            order=np.argsort(distances,kind='stable')[:k];d[row]=distances[order];i[row]=order
        rest=~exact;dd=d[rest];ii=i[rest]
        need(np.all(dd[:,0]>0),'unresolved coordinate separation')
        w=(dd[:,0,None]/dd)**power;z[rest]=np.sum(w*v[ii],axis=1)/w.sum(axis=1)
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
    if op=='numpy_bland_altman':
        a=vec(p['a'],3,8192);b=vec(p['b'],len(a),len(a));d=a-b;bias=float(d.mean());sd=float(d.std(ddof=1))
        return {'means':((a+b)/2).tolist(),'differences':d.tolist(),'bias':bias,'sd':sd,'limits95':[bias-1.96*sd,bias+1.96*sd],'scope':'paired descriptive Bland-Altman agreement; approximate normal limits, not confidence intervals or clinical acceptance'}
    if op=='scipy_fisher_exact_2x2':
        from scipy.stats import fisher_exact
        t=p['table'];need(isinstance(t,list) and len(t)==2 and all(isinstance(row,list) and len(row)==2 for row in t),'2x2 counts required');a=np.array([[integer(x,0,100000) for x in row] for row in t],dtype=np.int64)
        need(np.all(a.sum(axis=0)>0) and np.all(a.sum(axis=1)>0),'positive margins required');r=fisher_exact(a,alternative='two-sided')
        return {'oddsRatio':float(r.statistic) if math.isfinite(r.statistic) else None,'oddsRatioInfinite':bool(math.isinf(r.statistic)),'pValue':float(r.pvalue),'scope':'two-sided Fisher exact conditional test; sample odds ratio, infinite ratio explicitly marked; independent observations assumed'}
    if op=='numpy_deming_regression':
        x=vec(p['x'],3,8192);y=vec(p['y'],len(x),len(x));lam=num(p['varianceRatio']);need(1e-8<=lam<=1e8,'positive bounded y/x measurement error variance ratio required')
        xc=x-x.mean();yc=y-y.mean();xx=float(xc@xc);yy=float(yc@yc);xy=float(xc@yc);need(xx>0 and yy>0 and abs(xy)>1e-12*math.sqrt(xx*yy),'nondegenerate covariance required')
        d=yy-lam*xx;h=math.hypot(d,2*math.sqrt(lam)*xy);slope=(d+h)/(2*xy) if d>=0 else 2*lam*xy/(h-d);intercept=float(y.mean()-slope*x.mean());pred=intercept+slope*x
        need(np.isfinite(pred).all(),'nonfinite fit');return {'slope':slope,'intercept':intercept,'fitted':pred.tolist(),'scope':'linear Deming fit with supplied constant y/x error variance ratio; independent homoscedastic errors, no confidence interval'}
    if op=='numpy_fdr_bh':
        x=vec(p['pValues'],1,8192);alpha=num(p['alpha']);need(np.all((x>=0)&(x<=1)) and 0<alpha<1,'valid p-values and alpha required');order=np.argsort(x,kind='stable');q=np.minimum.accumulate((x[order]*len(x)/np.arange(1,len(x)+1))[::-1])[::-1];adj=np.empty_like(x);adj[order]=np.minimum(1,q)
        return {'adjustedPValues':adj.tolist(),'rejected':(adj<=alpha).tolist(),'rejectionCount':int(np.sum(adj<=alpha)),'scope':'Benjamini-Hochberg false discovery rate adjustment; independent or appropriate positive dependence, supplied p-values not independently verified'}
    if op=='numpy_shannon_diversity':
        x=vec(p['abundance'],1,8192);need(np.all(x>=0) and x.sum()>0,'nonnegative nonzero abundance required');q=x[x>0]/x.sum();need(np.all(q>0),'abundance dynamic range exceeds floating point precision');h=float(-np.sum(q*np.log(q)));k=len(q)
        return {'richness':k,'shannon':h,'effectiveSpecies':math.exp(h),'simpsonDiversity':float(np.clip(1-q@q,0,1)),'evenness':h/math.log(k) if k>1 else None,'scope':'descriptive plug-in abundance diversity, natural logarithm; no sampling-bias correction or ecological inference'}
    if op=='numpy_gini':
        x=np.sort(vec(p['values'],1,8192));need(np.all(x>=0) and x.sum()>0,'nonnegative nonzero values required');n=len(x);lorenz=np.r_[0,np.cumsum(x)/x.sum()];g=float(np.clip((2*np.arange(1,n+1)-n-1)@x/(n*x.sum()),0,1));lorenz[-1]=1
        return {'gini':g,'populationFraction':np.linspace(0,1,n+1).tolist(),'cumulativeShare':lorenz.tolist(),'scope':'unweighted finite-sample descriptive Gini and Lorenz curve; no survey weights or causal inference'}
    if op=='numpy_multiclass_metrics':
        k=integer(p['classes'],2,64);a=p['actual'];b=p['predicted'];need(isinstance(a,list) and isinstance(b,list) and 1<=len(a)==len(b)<=8192,'equal bounded label arrays required');a=np.array([integer(x,0,k-1) for x in a]);b=np.array([integer(x,0,k-1) for x in b]);cm=np.bincount(a*k+b,minlength=k*k).reshape(k,k);tp=np.diag(cm);support=cm.sum(axis=1);pred=cm.sum(axis=0)
        ratio=lambda n,d:[float(x/y) if y else None for x,y in zip(n,d)];f=ratio(2*tp,support+pred);valid=[x for x in f if x is not None]
        return {'confusion':cm.tolist(),'support':support.tolist(),'precision':ratio(tp,pred),'recall':ratio(tp,support),'f1':f,'macroF1':sum(valid)/len(valid),'accuracy':float(tp.sum()/len(a)),'scope':'descriptive multiclass metrics, rows actual and columns predicted; undefined class metrics null, macro F1 over defined classes; no validation split or fairness certification'}
    if op=='numpy_plane_stress':
        sx=num(p['sigmaX']);sy=num(p['sigmaY']);tau=num(p['tauXY']);center=(sx+sy)/2;radius=math.hypot((sx-sy)/2,tau)
        return {'principal':[center+radius,center-radius],'maxInPlaneShear':radius,'principalAngleRadians':.5*math.atan2(2*tau,sx-sy) if radius>0 else None,'vonMises':math.sqrt(sx*sx-sx*sy+sy*sy+3*tau*tau),'scope':'two-dimensional symmetric stress tensor, plane stress von Mises, angle from x-axis; no failure criterion or design certification'}
    if op=='numpy_thin_film_reflectance':
        n0=num(p['incidentIndex']);n1=num(p['filmIndex']);n2=num(p['substrateIndex']);d=num(p['thickness']);w=vec(p['wavelengths'],1,4096);need(all(.1<=n<=20 for n in (n0,n1,n2)) and d>=0 and np.all(w>=1e-9) and d/w.min()<=1e6,'positive bounded indices and wavelength, bounded optical thickness required');r01=(n0-n1)/(n0+n1);r12=(n1-n2)/(n1+n2);phase=np.exp(4j*np.pi*n1*d/w);r=np.clip(abs((r01+r12*phase)/(1+r01*r12*phase))**2,0,1)
        return {'wavelengths':w.tolist(),'reflectance':r.tolist(),'transmittance':(1-r).tolist(),'scope':'single nonabsorbing isotropic film at normal incidence, real indices and consistent length units; no oblique incidence or multilayer dispersion'}
    if op=='scipy_signal_cross_correlation':
        from scipy.signal import correlate,correlation_lags
        a=vec(p['a'],3,8192);b=vec(p['b'],len(a),len(a));m=integer(p['maxLag'],0,len(a)-1)
        # Remove offsets before scaling to preserve small variations on large baselines.
        a=a-a[0];b=b-b[0]
        sa=float(np.max(np.abs(a)));sb=float(np.max(np.abs(b)));need(sa>0 and sb>0,'nonconstant signals required')
        a=a/sa;b=b/sb;a=a-a.mean();b=b-b.mean();norm=float(np.linalg.norm(a)*np.linalg.norm(b));need(norm>0,'nonconstant signals required');c=correlate(a,b,mode='full',method='fft')/norm;lags=correlation_lags(len(a),len(b));keep=abs(lags)<=m;z=np.clip(c[keep],-1,1);l=lags[keep];i=int(np.argmax(z))
        return {'lags':l.tolist(),'correlation':z.tolist(),'peakLag':int(l[i]),'peakCorrelation':float(z[i]),'scope':'globally centered energy-normalized linear cross-correlation, positive lag means a delayed relative to b; no overlap-wise normalization or significance test'}
    raise ValueError('unregistered operation')
