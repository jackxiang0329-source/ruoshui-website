"""Bounded interdisciplinary numerical research methods, with explicit model scope."""
import math
import numpy as np

OPS={
    'numpy_kalman_1d':('numpy',{'observations','initial','covariance','dt','processVariance','measurementVariance'}),
    'scipy_acid_titration':('scipy',{'acidMolarity','acidVolumeL','baseMolarity','baseVolumesL','pKa'}),
    'numpy_compositional_clr':('numpy',{'counts','pseudocount'}),
    'numpy_heterozygosity_fst':('numpy',{'alleleFrequencies','weights'}),
    'numpy_cantilever_beam':('numpy',{'length','young','inertia','loadPerLength','positions'}),
    'scipy_gumbel_return':('scipy',{'maxima','periods'}),
    'scipy_mann_kendall':('scipy',{'times','values'}),
    'numpy_panel_fixed_effects':('numpy',{'outcomes','predictor'}),
    'scipy_sir_model':('scipy',{'initial','beta','gamma','times'}),
    'numpy_wiener_deconvolution':('numpy',{'observations','kernel','regularization'}),
    'numpy_arrhenius_fit':('numpy',{'temperatureK','rates'}),
    'scipy_auc_bootstrap':('scipy',{'labels','scores','replicates','seed','confidence'}),
}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def num(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e20,'invalid finite number')
    return float(x)

def integer(x,a,b):
    need(type(x) is int and a<=x<=b,'integer outside bounds');return x

def vec(x,a,b):
    need(isinstance(x,list) and a<=len(x)<=b,'invalid vector length')
    return np.array([num(v) for v in x])

def mat(x,r,c):
    need(isinstance(x,list) and 1<=len(x)<=r and isinstance(x[0],list) and 1<=len(x[0])<=c,'invalid matrix')
    return np.array([vec(v,len(x[0]),len(x[0])) for v in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='numpy_kalman_1d':
        y=vec(p['observations'],1,4096);x=vec(p['initial'],2,2);P=mat(p['covariance'],2,2)
        dt=num(p['dt']);q=num(p['processVariance']);r=num(p['measurementVariance'])
        need(P.shape==(2,2) and np.allclose(P,P.T,rtol=1e-12,atol=1e-12) and np.linalg.eigvalsh(P).min()>=0 and 0<dt<=1000 and 0<=q<=1e12 and 0<r<=1e12,'invalid Kalman covariance or time')
        F=np.array([[1,dt],[0,1]]);Q=q*np.array([[dt**3/3,dt**2/2],[dt**2/2,dt]]);H=np.array([1.,0.]);rows=[];variances=[];innovations=[]
        for i,obs in enumerate(y):
            if i:x=F@x;P=F@P@F.T+Q
            residual=obs-H@x;s=float(H@P@H+r);need(s>0 and math.isfinite(s),'invalid innovation variance')
            K=P@H/s;x=x+K*residual;A=np.eye(2)-np.outer(K,H);P=A@P@A.T+r*np.outer(K,K);P=(P+P.T)/2
            need(np.isfinite(x).all() and np.isfinite(P).all(),'nonfinite state');rows.append(x.tolist());variances.append(np.diag(P).tolist());innovations.append(float(residual))
        return {'states':rows,'variances':variances,'innovations':innovations,'scope':'constant velocity linear Gaussian state model; observations include time zero, continuous white acceleration intensity, Joseph covariance update; no smoothing or nonlinear tracking'}
    if op=='scipy_acid_titration':
        from scipy.optimize import brentq
        a=num(p['acidMolarity']);v=num(p['acidVolumeL']);b=num(p['baseMolarity']);pk=num(p['pKa']);w=vec(p['baseVolumesL'],1,1024)
        need(0<a<=10 and 0<v<=1000 and 0<b<=10 and 0<=pk<=14 and np.all((w>=0)&(w<=1000)),'invalid ideal titration inputs')
        ka=10**(-pk);out=[]
        for z in w:
            c=a*v/(v+z);s=b*z/(v+z)
            def residual(ph):
                h=10**(-ph);return h+s-1e-14/h-c*ka/(ka+h)
            ph=brentq(residual,-2,16,xtol=1e-12);out.append(ph)
        return {'pH':out,'equivalenceVolumeL':a*v/b,'scope':'ideal monoprotic weak acid titrated with strong monovalent base, electroneutrality and water autoionization at Kw=1e-14; ignores activities, temperature variation and other species'}
    if op=='numpy_compositional_clr':
        a=mat(p['counts'],2048,128);c=num(p['pseudocount'])
        need(np.all(a>=0) and 0<c<=1e10 and a.shape[1]>=2 and np.all(a.sum(1)>0),'nonnegative nonempty compositions and positive pseudocount required')
        l=np.log(a+c);z=l-l.mean(axis=1,keepdims=True)
        return {'clr':z.tolist(),'maxRowSumResidual':float(np.max(abs(z.sum(1)))),'scope':'row-wise centered log ratio after adding pseudocount to every component; compositional features, no zero replacement inference or differential abundance test'}
    if op=='numpy_heterozygosity_fst':
        a=mat(p['alleleFrequencies'],32,4096);w=vec(p['weights'],len(a),len(a));need(len(a)>=2 and np.all((a>=0)&(a<=1)) and np.all(w>0),'invalid population frequencies or weights');w=w/w.sum()
        avg=w@a;ht=2*avg*(1-avg);hs=w@(2*a*(1-a));valid=ht>1e-15;need(np.any(valid),'no polymorphic loci')
        fst=np.maximum(0,(ht[valid]-hs[valid])/ht[valid]);return {'loci':np.flatnonzero(valid).tolist(),'fst':fst.tolist(),'weightedFst':float(max(0,(ht.sum()-hs.sum())/ht.sum())),'scope':'descriptive heterozygosity differentiation (Ht-Hs)/Ht for biallelic frequencies and supplied population weights, excludes monomorphic loci; not Weir-Cockerham or sampling-bias corrected Fst'}
    if op=='numpy_cantilever_beam':
        L=num(p['length']);E=num(p['young']);I=num(p['inertia']);q=num(p['loadPerLength']);x=vec(p['positions'],1,4096)
        need(0<L<=1e5 and E>0 and I>0 and np.all((x>=0)&(x<=L)),'invalid beam geometry or stiffness')
        y=q*x*x*(6*L*L-4*L*x+x*x)/(24*E*I);need(np.isfinite(y).all(),'nonfinite beam deflection')
        return {'deflection':y.tolist(),'momentMagnitudeSigned':(q*(L-x)**2/2).tolist(),'shearMagnitudeSigned':(q*(L-x)).tolist(),'tipDeflection':q*L**4/(8*E*I),'scope':'Euler-Bernoulli prismatic cantilever with uniform signed transverse load, small-deflection linear theory in consistent SI units; not structural safety certification'}
    if op=='scipy_gumbel_return':
        from scipy.stats import gumbel_r
        x=vec(p['maxima'],8,4096);t=vec(p['periods'],1,1024);need(np.ptp(x)>0 and np.all((t>1)&(t<=1e6)),'nonconstant block maxima and return periods above one required')
        loc,scale=gumbel_r.fit(x);z=gumbel_r.isf(1/t,loc=loc,scale=scale);need(scale>0 and np.isfinite(z).all(),'extreme value fit failed')
        return {'location':float(loc),'scale':float(scale),'returnLevels':z.tolist(),'periods':t.tolist(),'scope':'Gumbel maximum-likelihood model of independent stationary block maxima, return periods in blocks; no confidence interval, model selection, nonstationarity or design safety assurance'}
    if op=='scipy_mann_kendall':
        from scipy.stats import kendalltau,theilslopes
        t=vec(p['times'],3,2048);x=vec(p['values'],len(t),len(t));need(np.all(np.diff(t)>0),'time must strictly increase')
        if np.ptp(x)==0:return {'tau':0.,'pValue':1.,'slope':0.,'scope':'constant series convention; no serial-correlation adjustment'}
        r=kendalltau(t,x,method='auto');s=theilslopes(x,t);need(math.isfinite(r.statistic) and math.isfinite(r.pvalue) and math.isfinite(s.slope),'trend computation failed')
        return {'tau':float(r.statistic),'pValue':float(r.pvalue),'slope':float(s.slope),'scope':'Kendall tau-b trend test against increasing time and Theil-Sen slope; independent observations assumed, no seasonal or serial-correlation correction'}
    if op=='numpy_panel_fixed_effects':
        y=mat(p['outcomes'],128,128);x=mat(p['predictor'],128,128);need(y.shape==x.shape and min(y.shape)>=2,'balanced panel required')
        def demean(a):return a-a.mean(0)-a.mean(1,keepdims=True)+a.mean()
        X=demean(x);Y=demean(y);den=float(np.sum(X*X));need(den>1e-12*max(1.,float(np.sum(x*x))),'predictor absorbed by fixed effects');b=float(np.sum(X*Y)/den);res=Y-b*X
        return {'coefficient':b,'withinResiduals':res.tolist(),'withinSSE':float(np.sum(res*res)),'units':len(y),'periods':y.shape[1],'scope':'balanced panel two-way fixed-effects point estimate with one predictor, rows units and columns time; no cluster-robust inference, identification or causal guarantee'}
    if op=='scipy_sir_model':
        from scipy.integrate import solve_ivp
        y=vec(p['initial'],3,3);b=num(p['beta']);g=num(p['gamma']);t=vec(p['times'],2,512);N=float(y.sum())
        need(np.all(y>=0) and 0<N<=1e12 and 0<=b<=100 and 0<=g<=100 and t[0]==0 and t[-1]<=10000 and np.all(np.diff(t)>0) and (b+g)*t[-1]<=1e5,'invalid SIR inputs or work budget')
        def rhs(_,x):
            a=b*x[0]*x[1]/N;c=g*x[1];return [-a,a-c,c]
        r=solve_ivp(rhs,(0,t[-1]),y,t_eval=t,method='LSODA',rtol=1e-8,atol=1e-9);need(r.success and r.y.shape==(3,len(t)) and np.isfinite(r.y).all() and r.y.min()>=-1e-6*max(1.,N),'integration failed')
        drift=float(np.max(abs(r.y.sum(0)-N)));need(drift<=1e-7*max(1.,N),'mass conservation failed')
        return {'times':t.tolist(),'populations':r.y.T.tolist(),'maxPopulationDrift':drift,'scope':'closed homogeneous deterministic SIR model with constant transmission and recovery rates; no interventions, heterogeneity, parameter inference or public health forecast'}
    if op=='numpy_wiener_deconvolution':
        y=vec(p['observations'],3,8192);h=vec(p['kernel'],1,len(y));a=num(p['regularization']);need(a>0 and np.any(h!=0) and len(h)%2==1,'positive regularization and nonzero odd centered kernel required')
        pad=np.zeros(len(y));pad[:len(h)]=h;pad=np.roll(pad,-(len(h)//2));H=np.fft.rfft(pad);Y=np.fft.rfft(y);x=np.fft.irfft(np.conj(H)*Y/(abs(H)**2+a),n=len(y));need(np.isfinite(x).all(),'nonfinite reconstruction')
        return {'reconstructed':x.tolist(),'residualNorm':float(np.linalg.norm(np.fft.irfft(H*np.fft.rfft(x),n=len(y))-y)),'scope':'periodic one-dimensional convolution inverse with constant spectral Tikhonov/Wiener regularization and centered known kernel; no nonperiodic boundaries or noise estimation'}
    if op=='numpy_arrhenius_fit':
        t=vec(p['temperatureK'],3,8192);r=vec(p['rates'],len(t),len(t));need(np.all((t>=1)&(t<=1e6)) and np.all(r>0),'positive temperature and rate required')
        z=1/t;X=np.column_stack((np.ones(len(t)),z));need(np.linalg.cond(X)<1e10,'insufficient temperature variation');y=np.log(r);b=np.linalg.lstsq(X,y,rcond=None)[0];fit=X@b
        return {'logPrefactor':float(b[0]),'activationEnergyJPerMol':float(-8.31446261815324*b[1]),'fittedLogRates':fit.tolist(),'logRMSE':float(np.sqrt(np.mean((fit-y)**2))),'scope':'unweighted linear fit of ln(rate) against inverse kelvin, single Arrhenius mechanism; does not certify reaction model or extrapolation'}
    if op=='scipy_auc_bootstrap':
        from scipy.stats import rankdata
        y=vec(p['labels'],4,2048);s=vec(p['scores'],len(y),len(y));n=integer(p['replicates'],100,2000);seed=integer(p['seed'],0,2**32-1);c=num(p['confidence']);need(np.all((y==0)|(y==1)) and 0<c<1 and n*len(y)<=2_000_000,'invalid labels, confidence or bootstrap budget')
        a=s[y==1];b=s[y==0];need(len(a)>=2 and len(b)>=2,'at least two observations per class')
        def auc(a,b):
            ranks=rankdata(np.r_[a,b]);return float((ranks[:len(a)].sum()-len(a)*(len(a)+1)/2)/(len(a)*len(b)))
        rng=np.random.default_rng(seed);z=[auc(rng.choice(a,len(a)),rng.choice(b,len(b))) for _ in range(n)];ci=np.quantile(z,[(1-c)/2,(1+c)/2])
        return {'auc':auc(a,b),'interval':ci.tolist(),'replicates':n,'confidence':c,'scope':'Mann-Whitney AUC with half credit for ties and independent stratified percentile bootstrap; no clustered observations, external validation or clinical decision threshold'}
    raise ValueError('unregistered operation')
