"""Bounded quantum, reaction, structural and sparse inverse models."""
import math
import numpy as np

OPS={
    'scipy_spin_chain':('scipy',{'sites','exchange','field','levels'}),
    'scipy_mass_action':('scipy',{'initial','reactants','products','rates','times'}),
    'scipy_structural_transient':('scipy',{'mass','damping','stiffness','initialDisplacement','initialVelocity','force','times'}),
    'scipy_exact_binomial_interval':('scipy',{'successes','trials','confidence'}),
    'scipy_zero_phase_filter':('scipy',{'samples','sampleRate','cutoff','order'}),
    'numpy_randles_impedance':('numpy',{'frequencies','seriesResistance','chargeResistance','capacitance'}),
    'numpy_leslie_projection':('numpy',{'fecundity','survival','initial','steps'}),
    'numpy_spectral_angle':('numpy',{'spectra','references','maxAngleDegrees'}),
    'numpy_seismic_convolution':('numpy',{'impedance','wavelet'}),
    'scipy_gamma_poisson':('scipy',{'counts','exposures','shape','rate','confidence'}),
    'scipy_hardy_weinberg':('scipy',{'genotypes'}),
    'numpy_ab_photometry':('numpy',{'fluxJy'}),
    'numpy_planck_radiance':('numpy',{'wavelengthMeters','temperatureK'}),
    'scipy_asls_baseline':('scipy',{'signal','smoothness','asymmetry','iterations'}),
    'scipy_theis_drawdown':('scipy',{'radiusMeters','timeSeconds','pumpingRate','transmissivity','storativity'}),
    'scipy_voxel_distance':('scipy',{'mask','spacing'}),
    'numpy_leontief':('numpy',{'coefficients','finalDemand','intensity'}),
    'numpy_hall_petch':('numpy',{'grainSize','yieldStrength'}),
    'scipy_kepler_elliptic':('scipy',{'meanAnomaly','eccentricity'}),
    'numpy_probability_calibration':('numpy',{'probabilities','labels','bins'}),
    'scipy_nnls_unmix':('scipy',{'basis','observations'}),
    'scipy_sparse_inverse':('scipy',{'shape','entries','observations','regularization','iterations'}),
}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def num(v):
    need(type(v) in (int,float) and math.isfinite(v) and abs(v)<=1e8,'invalid finite number');return float(v)

def integer(v,a,b):
    need(type(v) is int and a<=v<=b,'integer outside bounds');return v

def vec(v,a,b):
    need(isinstance(v,list) and a<=len(v)<=b,'invalid vector size');return np.array([num(x) for x in v])

def mat(v,r,c):
    need(isinstance(v,list) and 1<=len(v)<=r and isinstance(v[0],list) and 1<=len(v[0])<=c,'invalid matrix');return np.array([vec(x,len(v[0]),len(v[0])) for x in v])

def timeline(v):
    t=vec(v,2,256);need(t[0]==0 and t[-1]<=10000 and np.all(np.diff(t)>0),'time must start at zero and strictly increase');return t

def propagate_linear(A,z,t):
    """Reuse a fixed transition on exactly uniform grids; periodically re-anchor."""
    from scipy.linalg import expm
    if len(t)<8 or not np.array_equal(t,np.linspace(0,t[-1],len(t))) or np.linalg.norm(A,ord=np.inf)*t[-1]>1e4:
        return np.array([expm(A*x)@z for x in t])
    P=expm(A*t[1]);Z=np.empty((len(t),len(z)));Z[0]=z
    for i in range(1,len(t)):
        Z[i]=expm(A*t[i])@z if i%32==0 else P@Z[i-1]
    return Z

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='scipy_spin_chain':
        from scipy.linalg import eigh
        n=integer(p['sites'],2,8);J=num(p['exchange']);h=num(p['field']);d=2**n;k=integer(p['levels'],1,min(d,32));H=np.zeros((d,d))
        for i in range(d):
            z=np.array([.5 if i&(1<<j) else -.5 for j in range(n)]);H[i,i]=J*np.dot(z[:-1],z[1:])-h*z.sum()
            for j in range(n-1):
                if bool(i&(1<<j))!=bool(i&(1<<(j+1))):H[i,i^(3<<j)]+=J/2
        E,V=eigh(H,subset_by_index=(0,k-1));err=np.linalg.norm(H@V-V*E,axis=0);need(float(err.max())<=1e-7*max(1.,abs(J)*n,abs(h)*n),'eigenpair residual too large')
        return {'energies':E.tolist(),'residuals':err.tolist(),'dimension':d,'scope':'open spin-1/2 isotropic Heisenberg chain H=J sum S_i·S_{i+1} - h sum S_i^z, exact finite-basis dense diagonalization, no thermodynamic-limit or ab initio prediction'}
    if op=='scipy_mass_action':
        from scipy.integrate import solve_ivp
        y=vec(p['initial'],1,16);R=mat(p['reactants'],32,16);P=mat(p['products'],32,16);t=timeline(p['times']);rates=vec(p['rates'],len(R),len(R));need(R.shape==P.shape and R.shape[1]==len(y) and np.all(y>=0) and np.all(y<=1e4) and np.all(rates>=0) and np.all(rates<=1e5) and np.all((R>=0)&(R<=4)&(R==np.floor(R))) and np.all((P>=0)&(P<=4)&(P==np.floor(P))) and np.all(R.sum(1)<=4) and np.all(P.sum(1)<=4),'invalid mass-action network');S=(P-R).T
        def rhs(_,x):return S@(rates*np.prod(np.maximum(x,0)[None,:]**R,axis=1))
        sol=solve_ivp(rhs,(0,t[-1]),y,t_eval=t,method='BDF',rtol=1e-8,atol=1e-10);need(sol.success and sol.y.shape==(len(y),len(t)) and np.isfinite(sol.y).all() and sol.y.min()>=-1e-6,'integration failed or negative concentrations')
        from scipy.linalg import null_space
        N=null_space(S.T);drift=float(np.max(np.abs(N.T@(sol.y-y[:,None])))) if N.shape[1] else 0.;need(drift<=1e-5*max(1.,float(np.linalg.norm(y))),'conservation residual too large')
        return {'times':t.tolist(),'concentrations':sol.y.T.tolist(),'conservationDimension':int(N.shape[1]),'maxConservationDrift':drift,'functionEvaluations':sol.nfev,'scope':'well-mixed deterministic irreversible mass-action network, SciPy BDF with fixed tolerances; stoichiometric linear invariants, no thermodynamic consistency, kinetics inference or spatial chemistry'}
    if op=='scipy_structural_transient':
        from scipy.linalg import eigh,solve
        M=mat(p['mass'],16,16);n=len(M);C=mat(p['damping'],16,16);K=mat(p['stiffness'],16,16);need(M.shape==C.shape==K.shape==(n,n) and all(np.allclose(A,A.T,rtol=1e-12,atol=1e-12) for A in (M,C,K)),'symmetric square matrices required');need(np.linalg.eigvalsh(M).min()>0 and np.linalg.cond(M)<1e8 and np.linalg.eigvalsh(K).min()>0 and np.linalg.eigvalsh(C).min()>=-1e-10,'positive definite mass and stiffness, positive semidefinite damping required');q=vec(p['initialDisplacement'],n,n);v=vec(p['initialVelocity'],n,n);f=vec(p['force'],n,n);t=timeline(p['times']);A=np.zeros((2*n+1,2*n+1));A[:n,n:2*n]=np.eye(n);A[n:2*n,:n]=-solve(M,K,assume_a='pos');A[n:2*n,n:2*n]=-solve(M,C,assume_a='pos');A[n:2*n,-1]=solve(M,f,assume_a='pos');need(np.linalg.norm(A,ord=np.inf)*t[-1]<=1e6,'matrix exponential work or scale budget exceeded');z=np.r_[q,v,1.];Z=propagate_linear(A,z,t);need(np.isfinite(Z).all(),'nonfinite transient solution');Q=Z[:,:n];V=Z[:,n:2*n];energy=(np.einsum('ij,jk,ik->i',Q,K,Q)+np.einsum('ij,jk,ik->i',V,M,V))/2
        return {'times':t.tolist(),'displacement':Q.tolist(),'velocity':V.tolist(),'mechanicalEnergy':energy.tolist(),'naturalAngularFrequencies':np.sqrt(eigh(K,M,eigvals_only=True)).tolist(),'scope':'linear coupled mechanical system M qdd+C qd+K q=f with constant force, matrix exponential at sampled times, no nonlinear contact or continuum discretization'}
    if op=='scipy_exact_binomial_interval':
        from scipy.stats import binomtest
        n=integer(p['trials'],1,1000000);k=integer(p['successes'],0,n);c=num(p['confidence']);need(0<c<1,'confidence must be in (0,1)')
        ci=binomtest(k,n).proportion_ci(confidence_level=c,method='exact')
        return {'estimate':k/n,'interval':[float(ci.low),float(ci.high)],'confidence':c,'scope':'Clopper-Pearson exact two-sided interval for independent identically distributed Bernoulli trials; conservative coverage, not a clinical decision rule'}
    if op=='scipy_zero_phase_filter':
        from scipy.signal import butter,sosfiltfilt
        x=vec(p['samples'],16,8192);fs=num(p['sampleRate']);fc=num(p['cutoff']);order=integer(p['order'],1,8)
        need(fs>0 and 0<fc<fs/2,'cutoff must be below Nyquist');sos=butter(order,fc,fs=fs,output='sos');pad=3*(2*len(sos)+1-min(int((sos[:,2]==0).sum()),int((sos[:,5]==0).sum())))
        need(len(x)>pad,'signal too short for zero-phase padding');y=sosfiltfilt(sos,x);need(np.isfinite(y).all(),'nonfinite filter result')
        return {'values':y.tolist(),'sampleRate':fs,'cutoff':fc,'padding':pad,'scope':'offline forward-backward Butterworth low-pass SOS filter on uniformly sampled real signal; edge artifacts and squared magnitude response, not causal real-time filtering'}
    if op=='numpy_randles_impedance':
        f=vec(p['frequencies'],1,2048);rs=num(p['seriesResistance']);rc=num(p['chargeResistance']);c=num(p['capacitance'])
        need(np.all(f>0) and rs>=0 and rc>0 and c>0,'positive frequency, charge resistance and capacitance required');z=rs+rc/(1+2j*np.pi*f*rc*c);need(np.isfinite(z).all(),'nonfinite impedance')
        return {'frequencies':f.tolist(),'real':z.real.tolist(),'imaginary':z.imag.tolist(),'magnitude':np.abs(z).tolist(),'phaseDegrees':np.angle(z,deg=True).tolist(),'scope':'ideal series resistance plus parallel charge-transfer resistance and capacitance in SI units; no Warburg diffusion, fitting or electrochemical validation'}
    if op=='numpy_leslie_projection':
        f=vec(p['fecundity'],2,32);n=len(f);s=vec(p['survival'],n-1,n-1);x=vec(p['initial'],n,n);steps=integer(p['steps'],1,128)
        need(np.all((f>=0)&(f<=100)) and np.all((s>=0)&(s<=1)) and np.all(x>=0),'invalid fecundity, survival or initial population');A=np.zeros((n,n));A[0]=f;A[np.arange(1,n),np.arange(n-1)]=s;rows=[x.tolist()]
        for _ in range(steps):
            x=A@x;need(np.isfinite(x).all() and x.max()<=1e100,'population scale exceeds budget');rows.append(x.tolist())
        return {'populations':rows,'totals':np.sum(rows,axis=1).tolist(),'spectralRadius':float(np.max(np.abs(np.linalg.eigvals(A)))),'scope':'discrete age-structured Leslie model with constant rates, deterministic expected counts, no density dependence, migration or demographic uncertainty'}
    if op=='numpy_spectral_angle':
        x=mat(p['spectra'],2048,128);r=mat(p['references'],32,128);threshold=num(p['maxAngleDegrees'])
        need(x.shape[1]==r.shape[1] and 0<=threshold<=180,'incompatible bands or angle threshold');xn=np.linalg.norm(x,axis=1);rn=np.linalg.norm(r,axis=1);need(np.all(xn>0) and np.all(rn>0),'zero spectrum has undefined angle')
        angles=np.degrees(np.arccos(np.clip((x/xn[:,None])@(r/rn[:,None]).T,-1,1)));best=np.argmin(angles,axis=1);mins=angles[np.arange(len(x)),best];labels=np.where(mins<=threshold,best,-1)
        return {'classIndices':labels.tolist(),'minimumAnglesDegrees':mins.tolist(),'scope':'spectral-angle nearest reference classification, zero-based class indices and -1 for rejection; co-registered calibrated bands required, no atmospheric correction or accuracy assessment'}
    if op=='numpy_seismic_convolution':
        z=vec(p['impedance'],2,8192);w=vec(p['wavelet'],1,255);need(np.all(z>0) and len(w)%2==1 and len(w)<=len(z)-1 and np.any(w!=0),'positive impedance and nonzero odd centered wavelet no longer than reflectivity required')
        r=(z[1:]-z[:-1])/(z[1:]+z[:-1]);trace=np.convolve(r,w,mode='same')
        return {'reflectivity':r.tolist(),'trace':trace.tolist(),'scope':'normal-incidence acoustic reflectivity on uniformly sampled interface-time grid convolved with supplied centered wavelet; no multiples, attenuation, depth-time conversion or inversion'}
    if op=='scipy_gamma_poisson':
        from scipy.stats import gamma
        k=vec(p['counts'],1,8192);e=vec(p['exposures'],len(k),len(k));a=num(p['shape']);b=num(p['rate']);c=num(p['confidence'])
        need(np.all(k>=0) and np.all(k==np.floor(k)) and np.all(e>0) and a>0 and b>0 and 0<c<1,'invalid counts, exposures, prior or confidence')
        a+=float(k.sum());b+=float(e.sum());q=gamma.ppf([(1-c)/2,(1+c)/2],a,scale=1/b);need(np.isfinite(q).all(),'nonfinite posterior interval')
        return {'shape':a,'rate':b,'mean':a/b,'credibleInterval':q.tolist(),'scope':'conjugate Gamma(shape, rate) prior and independent Poisson counts with known exposures and common rate; equal-tail credible interval, not frequentist coverage'}
    if op=='scipy_hardy_weinberg':
        from scipy.stats import chi2
        k=vec(p['genotypes'],3,3);need(np.all(k>=0) and np.all(k==np.floor(k)) and k.sum()>0,'three nonnegative integer genotype counts required')
        n=float(k.sum());a=float((2*k[0]+k[1])/(2*n));expected=n*np.array([a*a,2*a*(1-a),(1-a)**2]);need(expected.min()>=5,'expected genotype count below five; use exact test')
        stat=float(np.sum((k-expected)**2/expected))
        return {'alleleFrequency':a,'expected':expected.tolist(),'chiSquare':stat,'pValue':float(chi2.sf(stat,1)),'scope':'biallelic diploid Hardy-Weinberg Pearson test with estimated allele frequency and one degree of freedom; assumes independent observations, no exact small-sample test'}
    if op=='numpy_ab_photometry':
        x=vec(p['fluxJy'],1,8192);need(np.all(x>0),'positive flux density required')
        return {'abMagnitudes':(-2.5*np.log10(x/3631.)).tolist(),'fluxJy':x.tolist(),'scope':'AB magnitude using conventional rounded zero point 3631 Jy for supplied spectral flux density; no bandpass integration, extinction correction or calibration'}
    if op=='numpy_planck_radiance':
        w=vec(p['wavelengthMeters'],1,8192);T=num(p['temperatureK']);need(np.all((w>=1e-10)&(w<=1)) and 1<=T<=1e8,'wavelength or temperature outside bounds')
        h=6.62607015e-34;c=299792458.;k=1.380649e-23;x=h*c/(w*k*T);y=np.zeros_like(x);valid=x<700
        y[valid]=2*h*c*c/(w[valid]**5*np.expm1(x[valid]));need(np.isfinite(y).all(),'nonfinite radiance')
        return {'wavelengthMeters':w.tolist(),'spectralRadiancePerMeter':y.tolist(),'scope':'ideal blackbody Planck spectral radiance in W m^-2 sr^-1 m^-1; wavelengths in meters, temperature in kelvin, no emissivity or atmosphere'}
    if op=='scipy_asls_baseline':
        from scipy.sparse import diags
        from scipy.sparse.linalg import spsolve
        y=vec(p['signal'],5,8192);n=len(y);lam=num(p['smoothness']);a=num(p['asymmetry']);it=integer(p['iterations'],1,50)
        need(0<lam<=1e8 and 1e-5<=a<=.5,'invalid smoothing or asymmetry');D=diags([1,-2,1],[0,1,2],shape=(n-2,n),format='csc');penalty=lam*(D.T@D);w=np.ones(n)
        for _ in range(it):
            z=spsolve(penalty+diags(w,format='csc'),w*y);need(np.isfinite(z).all(),'baseline solve failed');new=np.where(y>z,a,1-a)
            if np.array_equal(new,w):break
            w=new
        return {'baseline':z.tolist(),'corrected':(y-z).tolist(),'scope':'asymmetric penalized least squares on uniformly sampled signal; chosen smoothing and asymmetry affect peak recovery, not automated quantitative calibration'}
    if op=='scipy_theis_drawdown':
        from scipy.special import exp1
        r=vec(p['radiusMeters'],1,256);t=vec(p['timeSeconds'],1,256);Q=num(p['pumpingRate']);T=num(p['transmissivity']);S=num(p['storativity']);need(np.all(r>0) and np.all(t>0) and Q>=0 and T>0 and 0<S<=1,'invalid aquifer parameters')
        u=r[None,:]**2*S/(4*T*t[:,None]);need(np.isfinite(u).all() and np.all(u>0),'dimensionless argument outside numeric range');z=Q/(4*np.pi*T)*exp1(u);need(np.isfinite(z).all(),'nonfinite drawdown')
        return {'radiusMeters':r.tolist(),'timeSeconds':t.tolist(),'drawdownMeters':z.tolist(),'scope':'Theis solution for infinite homogeneous confined aquifer with constant-rate point pumping; SI units, no boundaries, leakage or well storage'}
    if op=='scipy_voxel_distance':
        from scipy.ndimage import distance_transform_edt
        raw=p['mask'];need(isinstance(raw,list) and 1<=len(raw)<=32,'invalid voxel depth');planes=[mat(v,64,64) for v in raw];need(all(v.shape==planes[0].shape for v in planes),'ragged volume')
        a=np.stack(planes);s=vec(p['spacing'],3,3);need(np.all((a==0)|(a==1)) and np.any(a==0) and np.all(s>0),'binary volume with background and positive spacing required');d=distance_transform_edt(a,sampling=s);need(np.isfinite(d).all(),'nonfinite distance')
        return {'shape':list(a.shape),'distance':d.tolist(),'maximumDistance':float(d.max()),'scope':'Euclidean distance from each foreground voxel center to nearest in-volume background voxel center; supplied axis spacing, no image segmentation or diagnostic interpretation'}
    if op=='numpy_leontief':
        A=mat(p['coefficients'],64,64);n=len(A);d=vec(p['finalDemand'],n,n);g=vec(p['intensity'],n,n);need(A.shape==(n,n) and np.all(A>=0) and np.all(d>=0) and np.all(g>=0),'nonnegative square input-output system required')
        rho=float(np.max(np.abs(np.linalg.eigvals(A))));B=np.eye(n)-A;need(rho<1-1e-8 and np.linalg.cond(B)<1e8,'nonproductive or ill-conditioned economy');x=np.linalg.solve(B,d);need(np.isfinite(x).all() and x.min()>=-1e-8,'invalid production solution')
        return {'grossOutput':x.tolist(),'directImpact':(g*x).tolist(),'totalImpact':float(g@x),'spectralRadius':rho,'residualNorm':float(np.linalg.norm(B@x-d)),'scope':'open linear Leontief model with fixed technical coefficients and direct intensity per unit output; not a price, causal or dynamic equilibrium model'}
    if op=='numpy_hall_petch':
        d=vec(p['grainSize'],3,8192);y=vec(p['yieldStrength'],len(d),len(d));need(np.all(d>0),'grain size must be positive');x=1/np.sqrt(d);X=np.column_stack([np.ones(len(x)),x]);need(np.linalg.cond(X)<1e8,'insufficient grain-size variation');b=np.linalg.lstsq(X,y,rcond=None)[0];fit=X@b
        return {'intercept':float(b[0]),'slope':float(b[1]),'fitted':fit.tolist(),'rmse':float(np.sqrt(np.mean((y-fit)**2))),'scope':'unweighted Hall-Petch linear fit versus inverse square root grain size; consistent input units, no uncertainty model or nanoscale validity guarantee'}
    if op=='scipy_kepler_elliptic':
        from scipy.optimize import brentq
        M=vec(p['meanAnomaly'],1,2048);e=num(p['eccentricity']);need(0<=e<1 and np.all((M>=0)&(M<=2*np.pi)),'elliptic eccentricity and mean anomaly in [0,2pi] required')
        E=np.array([brentq(lambda z:z-e*np.sin(z)-m,0,2*np.pi,xtol=1e-13) for m in M]);v=np.mod(np.arctan2(np.sqrt(1-e*e)*np.sin(E),np.cos(E)-e),2*np.pi)
        return {'eccentricAnomaly':E.tolist(),'trueAnomaly':v.tolist(),'maxResidual':float(np.max(np.abs(E-e*np.sin(E)-M))),'scope':'two-body elliptic Kepler equation in radians, principal revolution only, no perturbations or relativistic effects'}
    if op=='numpy_probability_calibration':
        q=vec(p['probabilities'],1,8192);y=vec(p['labels'],len(q),len(q));n=integer(p['bins'],2,50);need(np.all((q>=0)&(q<=1)) and np.all((y==0)|(y==1)),'probabilities and binary labels required')
        index=np.minimum((q*n).astype(int),n-1);counts=np.bincount(index,minlength=n);probs=np.bincount(index,weights=q,minlength=n);hits=np.bincount(index,weights=y,minlength=n);rows=[{'bin':i,'count':int(c),'meanProbability':float(probs[i]/c),'observedFraction':float(hits[i]/c)} for i,c in enumerate(counts) if c]
        return {'brierScore':float(np.mean((q-y)**2)),'expectedCalibrationError':float(np.abs(probs-hits).sum()/len(q)),'bins':rows,'scope':'binary probability calibration on supplied evaluation sample, equal-width nonempty bins, no independent test guarantee or recalibration'}
    if op=='scipy_nnls_unmix':
        from scipy.optimize import nnls
        A=mat(p['basis'],128,16);Y=mat(p['observations'],128,128);need(Y.shape[1]==A.shape[0] and A.shape[0]>=A.shape[1] and np.all(A>=0) and np.all(Y>=0) and np.linalg.cond(A)<1e8,'nonnegative identifiable basis and matching spectra required')
        results=[nnls(A,y) for y in Y];X=np.array([r[0] for r in results]);need(np.isfinite(X).all(),'nonfinite unmixing result')
        return {'coefficients':X.tolist(),'residualNorms':[float(r[1]) for r in results],'scope':'nonnegative linear spectral unmixing with supplied fixed basis, no sum-to-one constraint, unknown component discovery or uncertainty'}
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import lsqr
    shape=p['shape'];need(isinstance(shape,list) and len(shape)==2,'shape must be [rows,columns]');m=integer(shape[0],1,4096);n=integer(shape[1],1,2048);e=p['entries'];need(isinstance(e,list) and 1<=len(e)<=32768,'sparse entries exceed budget');rows=[];cols=[];values=[];seen=set()
    for x in e:
        need(isinstance(x,list) and len(x)==3,'entry must be [row,column,value]');i=integer(x[0],0,m-1);j=integer(x[1],0,n-1);need((i,j) not in seen,'duplicate sparse entry');seen.add((i,j));rows.append(i);cols.append(j);values.append(num(x[2]))
    A=coo_matrix((values,(rows,cols)),shape=(m,n)).tocsr();b=vec(p['observations'],m,m);reg=num(p['regularization']);it=integer(p['iterations'],1,2000);need(reg>0 and A.nnz>0 and np.any(A.data!=0),'positive Tikhonov parameter and nonzero matrix required');r=lsqr(A,b,damp=math.sqrt(reg),atol=1e-10,btol=1e-10,iter_lim=it);x=r[0];need(r[1] in (0,1,2,4,5) and np.isfinite(x).all(),'LSQR did not converge within budget');res=A@x-b;grad=A.T@res+reg*x
    return {'solution':x.tolist(),'residualNorm':float(np.linalg.norm(res)),'normalResidualNorm':float(np.linalg.norm(grad)),'iterations':int(r[2]),'stopCode':int(r[1]),'scope':'sparse linear Tikhonov inverse problem min ||Ax-b||²+lambda||x||², LSQR; supplied forward operator, no nonnegativity, geometry reconstruction or uncertainty model'}
