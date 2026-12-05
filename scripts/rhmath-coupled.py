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
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import lsqr
    shape=p['shape'];need(isinstance(shape,list) and len(shape)==2,'shape must be [rows,columns]');m=integer(shape[0],1,4096);n=integer(shape[1],1,2048);e=p['entries'];need(isinstance(e,list) and 1<=len(e)<=32768,'sparse entries exceed budget');rows=[];cols=[];values=[];seen=set()
    for x in e:
        need(isinstance(x,list) and len(x)==3,'entry must be [row,column,value]');i=integer(x[0],0,m-1);j=integer(x[1],0,n-1);need((i,j) not in seen,'duplicate sparse entry');seen.add((i,j));rows.append(i);cols.append(j);values.append(num(x[2]))
    A=coo_matrix((values,(rows,cols)),shape=(m,n)).tocsr();b=vec(p['observations'],m,m);reg=num(p['regularization']);it=integer(p['iterations'],1,2000);need(reg>0 and A.nnz>0 and np.any(A.data!=0),'positive Tikhonov parameter and nonzero matrix required');r=lsqr(A,b,damp=math.sqrt(reg),atol=1e-10,btol=1e-10,iter_lim=it);x=r[0];need(r[1] in (0,1,2,4,5) and np.isfinite(x).all(),'LSQR did not converge within budget');res=A@x-b;grad=A.T@res+reg*x
    return {'solution':x.tolist(),'residualNorm':float(np.linalg.norm(res)),'normalResidualNorm':float(np.linalg.norm(grad)),'iterations':int(r[2]),'stopCode':int(r[1]),'scope':'sparse linear Tikhonov inverse problem min ||Ax-b||²+lambda||x||², LSQR; supplied forward operator, no nonnegativity, geometry reconstruction or uncertainty model'}
