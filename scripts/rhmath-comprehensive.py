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
    'scipy_welch_interval':('scipy',{'a','b','confidence'}),
    'scipy_mcnemar_exact':('scipy',{'discordantAB','discordantBA'}),
    'numpy_weighted_line':('numpy',{'x','y','sigma'}),
    'scipy_pchip_resample':('scipy',{'x','y','query'}),
    'scipy_point_neighbors':('scipy',{'points','query'}),
    'scipy_mask_components':('scipy',{'mask','connectivity'}),
    'numpy_cottrell_current':('numpy',{'electrons','areaM2','diffusivityM2S','concentrationMolM3','timesS'}),
    'numpy_degree_days':('numpy',{'dailyMeanC','baseC'}),
    'numpy_magnitude_extinction':('numpy',{'magnitudes','airmass','extinctionPerAirmass','referenceMagnitude'}),
    'numpy_haplotype_ld':('numpy',{'counts'}),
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

    if op=='scipy_welch_interval':
        from scipy.stats import t
        a=vec(p['a'],2,4096);b=vec(p['b'],2,4096);c=num(p['confidence'])
        need(.001<=c<=.9999,'invalid confidence')
        u=float(a.var(ddof=1)/len(a));v=float(b.var(ddof=1)/len(b));s=u+v
        need(s>0,'nonzero sampling variance required')
        df=s*s/(u*u/(len(a)-1)+v*v/(len(b)-1));delta=float(a.mean()-b.mean());se=math.sqrt(s);q=float(t.ppf((1+c)/2,df))
        return {'difference':delta,'standardError':se,'degreesOfFreedom':df,'interval':[delta-q*se,delta+q*se],'pValue':float(2*t.sf(abs(delta/se),df)),'scope':'independent samples, Welch-Satterthwaite approximate t interval; no paired, clustered or multiplicity adjustment'}
    if op=='scipy_mcnemar_exact':
        from scipy.stats import binomtest
        a=integer(p['discordantAB'],0,1000000);b=integer(p['discordantBA'],0,1000000);n=a+b
        return {'discordantPairs':n,'pValue':float(binomtest(a,n,.5).pvalue) if n else 1.,'scope':'two-sided exact conditional McNemar test on independent matched pairs; no effect size or multiple-test adjustment'}
    if op=='numpy_weighted_line':
        x=vec(p['x'],3,4096);y=vec(p['y'],len(x),len(x));s=vec(p['sigma'],len(x),len(x))
        need(np.all((s>=1e-12)&(s<=1e12)),'positive bounded known uncertainties required')
        A=np.column_stack((np.ones(len(x)),x))/s[:,None];z=y/s
        need(np.linalg.cond(A)<1e8,'ill-conditioned design')
        U,d,Vt=np.linalg.svd(A,full_matrices=False);coef=Vt.T@((U.T@z)/d);cov=(Vt.T/d**2)@Vt;fit=coef[0]+coef[1]*x
        return {'intercept':float(coef[0]),'slope':float(coef[1]),'covariance':cov.tolist(),'fitted':fit.tolist(),'chiSquare':float(np.sum(((y-fit)/s)**2)),'degreesOfFreedom':len(x)-2,'scope':'weighted least squares with independent known absolute standard deviations, not errors in x or estimated variance rescaling'}
    if op=='scipy_pchip_resample':
        from scipy.interpolate import PchipInterpolator
        x=vec(p['x'],2,4096);y=vec(p['y'],len(x),len(x));q=vec(p['query'],1,4096)
        need(np.all(np.diff(x)>0) and np.all((q>=x[0])&(q<=x[-1])),'strictly increasing grid and in-range queries required')
        f=PchipInterpolator(x,y,extrapolate=False);z=f(q);need(np.isfinite(z).all(),'nonfinite interpolation')
        return {'query':q.tolist(),'values':z.tolist(),'scope':'piecewise cubic Hermite shape-preserving interpolation; no extrapolation, smoothing or uncertainty'}
    if op=='scipy_point_neighbors':
        from scipy.spatial import cKDTree
        a=mat(p['points'],4096,3);q=mat(p['query'],4096,3)
        need(a.shape[1] in (2,3) and q.shape[1]==a.shape[1],'matching 2D or 3D coordinates required')
        d,i=cKDTree(a).query(q,k=1,workers=1);need(np.isfinite(d).all(),'nonfinite distances')
        return {'distances':d.tolist(),'indices':i.tolist(),'scope':'Euclidean nearest point in supplied common Cartesian coordinates; zero-based indices, ties may return any nearest point; no CRS conversion or registration'}
    if op=='scipy_mask_components':
        from scipy.ndimage import label,generate_binary_structure
        a=mat(p['mask'],256,256);k=integer(p['connectivity'],4,8);need(k in (4,8) and np.all((a==0)|(a==1)),'binary mask and 4 or 8 connectivity required')
        labels,n=label(a,structure=generate_binary_structure(2,1 if k==4 else 2));counts=np.bincount(labels.ravel(),minlength=n+1)
        return {'componentCount':int(n),'areasPixels':counts[1:].tolist(),'foregroundPixels':int(counts[1:].sum()),'labels':labels.tolist(),'scope':'2D binary connected components; background label zero, no threshold estimation, physical area calibration or clinical interpretation'}
    if op=='numpy_cottrell_current':
        n=integer(p['electrons'],1,20);a=num(p['areaM2']);d=num(p['diffusivityM2S']);c=num(p['concentrationMolM3']);t=vec(p['timesS'],1,4096)
        need(0<a<=1 and 0<d<=1 and 0<=c<=1e6 and np.all(t>=1e-12),'invalid diffusion inputs')
        i=n*96485.33212*a*c*np.sqrt(d/(math.pi*t))
        return {'timesS':t.tolist(),'currentMagnitudeA':i.tolist(),'scope':'ideal planar semi-infinite diffusion-limited potential step, consistent SI units; excludes kinetics, convection and double-layer current'}
    if op=='numpy_degree_days':
        t=vec(p['dailyMeanC'],1,4096);b=num(p['baseC']);need(-100<=b<=100 and np.all((t>=-100)&(t<=100)),'temperature outside bounds')
        h=np.maximum(b-t,0);c=np.maximum(t-b,0)
        return {'heatingDegreeDays':float(h.sum()),'coolingDegreeDays':float(c.sum()),'dailyHeating':h.tolist(),'dailyCooling':c.tolist(),'scope':'daily mean temperatures in Celsius, one value per equally weighted day, base supplied by user; no missing-day correction or energy demand model'}
    if op=='numpy_magnitude_extinction':
        m=vec(p['magnitudes'],1,4096);x=vec(p['airmass'],len(m),len(m));k=num(p['extinctionPerAirmass']);r=num(p['referenceMagnitude'])
        need(np.all(abs(m)<=100) and abs(r)<=100 and 0<=k<=5 and np.all((x>=1)&(x<=10)),'invalid magnitude or extinction inputs')
        corrected=m-k*x;flux=10**(-.4*(corrected-r))
        return {'correctedMagnitudes':corrected.tolist(),'relativeFlux':flux.tolist(),'scope':'first-order atmospheric extinction correction m0=m-kX and relative flux in one consistent photometric band; no color term or absolute calibration'}
    if op=='numpy_haplotype_ld':
        raw=p['counts'];need(isinstance(raw,list) and len(raw)==4,'four AB, Ab, aB, ab counts required')
        a=np.array([integer(v,0,100000000) for v in raw],dtype=float);n=float(a.sum());need(n>0,'positive total count required');f=a/n
        pa=float(f[0]+f[1]);pb=float(f[0]+f[2]);den=pa*(1-pa)*pb*(1-pb);need(den>0,'both loci must be polymorphic')
        D=float(f[0]-pa*pb);r2=D*D/den
        return {'haplotypeFrequencies':f.tolist(),'D':D,'rSquared':min(1.,max(0.,r2)),'scope':'descriptive LD from phased biallelic haplotype counts in AB, Ab, aB, ab order; no phasing inference, sampling correction or association test'}
    raise ValueError('unregistered operation')
