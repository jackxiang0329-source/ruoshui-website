"""Bounded scientific algorithms for RHMath; local execution only."""
import math
import numpy as np

OPS = {
    'scipy_triangular_fem': ('scipy', {'nodes','triangles','boundary','source'}),
    'scipy_quantum_well': ('scipy', {'length','potential','states'}),
    'scipy_lj_dynamics': ('scipy', {'positions','velocities','dt','steps'}),
    'scipy_spectrogram': ('scipy', {'values','sampleRate','segmentLength'}),
    'scipy_xrd_peaks': ('scipy', {'angles','intensities','prominence'}),
    'statsmodels_rna_nb': ('statsmodels', {'counts','groups','librarySizes','dispersion'}),
    'sklearn_group_regression': ('scikit-learn', {'features','targets','groups','folds'}),
    'pyproj_coordinates': ('pyproj', {'points','sourceEPSG','targetEPSG'}),
    'networkx_graph': ('networkx', {'nodeCount','edges'}),
    'skimage_registration': ('scikit-image', {'reference','moving'}),
    'pandas_group_summary': ('pandas', {'csv','group','column'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def integer(x,lo,hi):
    need(type(x) is int and lo<=x<=hi,'invalid integer'); return x

def num(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e20,'invalid number'); return float(x)

def vec(x,lo=1,hi=4096):
    need(isinstance(x,list) and lo<=len(x)<=hi,'invalid vector'); return np.array([num(v) for v in x])

def mat(x,rows=2048,cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols,'invalid matrix'); return np.array([vec(r,len(x[0]),len(x[0])) for r in x])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'unregistered fields')
    if op=='scipy_triangular_fem':
        from scipy.sparse import coo_matrix
        from scipy.sparse.linalg import spsolve
        from collections import Counter
        import warnings
        X=mat(p['nodes'],1024,2); n=len(X); need(X.shape==(n,2) and n>=4 and len(set(map(tuple,X)))==n,'invalid nodes')
        tri=p['triangles']; need(isinstance(tri,list) and 1<=len(tri)<=2048,'triangle budget'); boundary=p['boundary']; need(isinstance(boundary,list) and 1<=len(boundary)<n,'boundary budget')
        fixed=set(integer(i,0,n-1) for i in boundary); need(len(fixed)==len(boundary),'duplicate boundary node'); edges=Counter(); seen=set(); used=set(); I=[]; J=[]; V=[]; F=np.zeros(n); f=num(p['source'])
        for t in tri:
            need(isinstance(t,list) and len(t)==3,'invalid triangle'); a,b,c=[integer(i,0,n-1) for i in t]; key=tuple(sorted((a,b,c))); need(len(set(key))==3 and key not in seen,'duplicate or degenerate triangle'); seen.add(key); used.update(key)
            for e in [(a,b),(b,c),(c,a)]: edges[tuple(sorted(e))]+=1
            xy=X[[a,b,c]]; D=np.column_stack((np.ones(3),xy)); area=abs(np.linalg.det(D))/2; need(area>1e-14*max(1,float(np.max(np.abs(xy-xy[0])))**2),'degenerate triangle'); grad=np.linalg.inv(D)[1:,:]; K=area*grad.T@grad
            for i,ii in enumerate((a,b,c)):
                F[ii]+=f*area/3
                for j,jj in enumerate((a,b,c)): I.append(ii); J.append(jj); V.append(K[i,j])
        need(len(used)==n and max(edges.values())<=2 and all(set(e)<=fixed for e,k in edges.items() if k==1),'all exterior nodes must be fixed; invalid topology')
        K=coo_matrix((V,(I,J)),shape=(n,n)).tocsr(); free=sorted(set(range(n))-fixed); u=np.zeros(n)
        with warnings.catch_warnings():
            warnings.simplefilter('error'); u[free]=spsolve(K[free,:][:,free],F[free])
        residual=float(np.max(np.abs((K@u-F)[free]))); need(np.all(np.isfinite(u)) and residual<=1e-7*max(1,float(np.max(np.abs(F)))),'discrete equilibrium failed')
        return {'values':u.tolist(),'maxResidual':residual,'energy':float(u@K@u/2),'scope':'P1 triangular Galerkin -Laplacian, constant source, zero boundary; mesh geometry validity and continuous error not certified'}
    if op=='scipy_quantum_well':
        from scipy.linalg import eigh_tridiagonal
        L=num(p['length']); V=vec(p['potential'],8,2048); n=len(V); k=integer(p['states'],1,min(12,n)); need(L>0,'length must be positive'); h=L/(n+1); q=1/(2*h*h)
        E,U=eigh_tridiagonal(V+2*q,np.full(n-1,-q),select='i',select_range=(0,k-1)); U=U/np.sqrt(h); residual=[]
        for i,e in enumerate(E):
            v=U[:,i]; Hv=(V+2*q)*v; Hv[1:]-=q*v[:-1]; Hv[:-1]-=q*v[1:]; residual.append(float(np.linalg.norm(Hv-e*v)*np.sqrt(h)))
        return {'energies':E.tolist(),'grid':(h*np.arange(1,n+1)).tolist(),'wavefunctions':U.T.tolist(),'residuals':residual,'scope':'1D stationary Schrodinger in dimensionless units hbar=mass=1; Dirichlet finite difference, not electronic structure chemistry'}
    if op=='scipy_lj_dynamics':
        X=mat(p['positions'],32,3); V=mat(p['velocities'],32,3); n,d=X.shape; dt=num(p['dt']); steps=integer(p['steps'],1,2000); need(n>=2 and d in (2,3) and V.shape==X.shape and 0<dt<=.005 and n*n*steps<=1_000_000,'MD budget exceeded')
        def force(x):
            F=np.zeros_like(x); energy=0.
            for i in range(n):
                for j in range(i):
                    delta=x[i]-x[j]; r2=float(delta@delta); need(r2>=.64,'particle separation below stable limit'); s=r2**-3; a=24*s*(2*s-1)/r2*delta; F[i]+=a; F[j]-=a; energy+=4*s*(s-1)
            return F,energy
        F,potential=force(X); initial=float(np.sum(V*V)/2+potential); curve=[[0,initial]]; drift=0.
        for i in range(1,steps+1):
            V+=.5*dt*F; X+=dt*V; F,potential=force(X); V+=.5*dt*F; E=float(np.sum(V*V)/2+potential); drift=max(drift,abs(E-initial))
            if i%max(1,steps//200)==0 or i==steps: curve.append([i*dt,E])
        return {'positions':X.tolist(),'velocities':V.tolist(),'initialEnergy':initial,'maxEnergyDrift':drift,'energyCurve':curve,'scope':'reduced-unit Lennard-Jones particles, velocity Verlet, no periodic boundaries or thermostat; not atomistic biomolecular force fields'}
    if op=='scipy_spectrogram':
        from scipy.signal import stft
        x=vec(p['values'],8); fs=num(p['sampleRate']); k=integer(p['segmentLength'],8,min(256,len(x))); need(fs>0,'sample rate must be positive'); f,t,z=stft(x,fs=fs,nperseg=k,boundary=None,padded=False)
        return {'frequencies':f.tolist(),'times':t.tolist(),'magnitude':np.abs(z).tolist(),'scope':'Hann STFT magnitude, half overlap, no boundary padding; not calibrated PSD'}
    if op=='scipy_xrd_peaks':
        from scipy.signal import find_peaks,peak_widths
        x=vec(p['angles'],3); y=vec(p['intensities'],len(x),len(x)); prom=num(p['prominence']); need(np.all(np.diff(x)>0) and np.all(y>=0) and prom>0,'invalid XRD series'); ids,props=find_peaks(y,prominence=prom); w=peak_widths(y,ids,rel_height=.5); grid=np.arange(len(x))
        return {'peaks':[{'angle':float(x[i]),'intensity':float(y[i]),'prominence':float(props['prominences'][j]),'halfProminenceWidth':float(np.interp(w[3][j],grid,x)-np.interp(w[2][j],grid,x))} for j,i in enumerate(ids)],'scope':'peak detection and interpolated half-prominence widths; not phase identification or crystallographic refinement'}
    if op=='statsmodels_rna_nb':
        import statsmodels.api as sm
        from statsmodels.stats.multitest import multipletests
        import warnings
        C=mat(p['counts'],128,128); g=vec(p['groups'],C.shape[1],C.shape[1]); sizes=vec(p['librarySizes'],len(g),len(g)); alpha=num(p['dispersion']); need(set(g)=={0,1} and min(np.sum(g==0),np.sum(g==1))>=3 and np.all(C>=0) and np.all(C==np.floor(C)) and np.all(sizes>0) and np.all(C.sum(0)<=sizes) and 0<alpha<=10,'invalid RNA counts/design')
        A=np.column_stack((np.ones(len(g)),g)); results=[]
        for y in C:
            try:
                need(np.all([sum(y[g==i])>0 for i in (0,1)]),'zero group count')
                with warnings.catch_warnings():
                    warnings.simplefilter('error'); r=sm.GLM(y,A,offset=np.log(sizes),family=sm.families.NegativeBinomial(alpha=alpha)).fit(maxiter=100)
                need(r.converged and np.all(np.isfinite(r.params)) and np.all(np.isfinite(r.pvalues)),'fit unresolved'); results.append({'log2FoldChange':float(r.params[1]/math.log(2)),'pValue':float(r.pvalues[1]),'status':'completed'})
            except Exception: results.append({'status':'unresolved','pValue':1.0})
        q=multipletests([r['pValue'] for r in results],method='fdr_bh')[1]
        for r,v in zip(results,q): r['fdr']=float(v)
        return {'genes':results,'dispersion':alpha,'scope':'fixed user-supplied NB dispersion, library-size offset, two-group Wald test with BH including unresolved genes as p=1; not DESeq2 dispersion estimation'}
    if op=='sklearn_group_regression':
        from sklearn.model_selection import GroupKFold,cross_val_predict
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler
        from sklearn.linear_model import Ridge
        X=mat(p['features'],1000,32); y=vec(p['targets'],len(X),len(X)); groups=p['groups']; k=integer(p['folds'],2,10); need(isinstance(groups,list) and len(groups)==len(X) and all(isinstance(v,str) and 1<=len(v)<=80 for v in groups) and len(set(groups))>=k,'invalid groups')
        cv=GroupKFold(k); pred=cross_val_predict(make_pipeline(StandardScaler(),Ridge(alpha=1)),X,y,groups=groups,cv=cv,n_jobs=1); split=[{'trainGroups':len(set(np.array(groups)[a])),'testGroups':len(set(np.array(groups)[b]))} for a,b in cv.split(X,y,groups)]
        return {'predictions':pred.tolist(),'rmse':float(np.sqrt(np.mean((pred-y)**2))),'folds':split,'scope':'group-held-out ridge regression with training-fold scaling, no group leakage; not temporal validation'}
    if op=='pyproj_coordinates':
        from pyproj import Transformer,network
        a=integer(p['sourceEPSG'],1,99999); b=integer(p['targetEPSG'],1,99999); allowed={4326,3857,*range(32601,32661),*range(32701,32761)}; X=mat(p['points'],4096,2); need(a in allowed and b in allowed and X.shape[1]==2,'unsupported CRS or point shape'); network.set_network_enabled(False)
        if a==4326: need(np.all(np.abs(X[:,0])<=180) and np.all(np.abs(X[:,1])<=90),'longitude/latitude out of range')
        t=Transformer.from_crs(a,b,always_xy=True); x,y=t.transform(X[:,0],X[:,1],errcheck=True); Y=np.column_stack((x,y)); need(np.all(np.isfinite(Y)),'transformation failed')
        return {'points':Y.tolist(),'sourceEPSG':a,'targetEPSG':b,'scope':'offline PROJ WGS84/Web Mercator/UTM coordinate transformation; always x,y order; check CRS area of use independently'}
    if op=='networkx_graph':
        import networkx as nx
        n=integer(p['nodeCount'],1,256); edges=p['edges']; need(isinstance(edges,list) and len(edges)<=4096,'edge budget'); G=nx.Graph(); G.add_nodes_from(range(n))
        for e in edges:
            need(isinstance(e,list) and len(e)==2,'edge format'); a,b=[integer(v,0,n-1) for v in e]; need(a!=b and not G.has_edge(a,b),'duplicate or self edge'); G.add_edge(a,b)
        return {'components':[sorted(c) for c in nx.connected_components(G)],'degree':[G.degree(i) for i in range(n)],'betweenness':[v for v in nx.betweenness_centrality(G).values()],'density':nx.density(G),'scope':'undirected simple graph, unweighted normalized betweenness; descriptive network analysis'}
    if op=='skimage_registration':
        from skimage.registration import phase_cross_correlation
        A=mat(p['reference'],256,256); B=mat(p['moving'],256,256); need(A.shape==B.shape and min(A.shape)>=4 and np.ptp(A)>0 and np.ptp(B)>0,'invalid image pair'); shift,error,phase=phase_cross_correlation(A,B,upsample_factor=10,normalization=None)
        return {'shift':shift.tolist(),'normalizedError':float(error),'phase':float(phase),'scope':'FFT periodic translation registration, shift to apply to moving image; no deformation or medical interpretation'}
    if op=='pandas_group_summary':
        import io
        import pandas as pd
        csv=p['csv']; group=p['group']; column=p['column']; need(isinstance(csv,str) and len(csv)<=100000 and isinstance(group,str) and isinstance(column,str) and group!=column,'invalid CSV parameters'); d=pd.read_csv(io.StringIO(csv),nrows=10001); need(len(d)<=10000 and len(d.columns)<=64 and group in d and column in d,'CSV budget or missing column'); y=pd.to_numeric(d[column],errors='raise'); need(np.isfinite(y.dropna()).all(),'nonfinite data'); d=d.assign(**{column:y}); clean=d.dropna(subset=[group,column]); need(len(clean)>0 and clean[group].nunique()<=128,'invalid group count'); r=clean.groupby(group,sort=False)[column].agg(['count','mean','std','median']).reset_index(); r=r.rename(columns={group:'group'}); return {'rows':r.astype(object).where(pd.notna(r),None).to_dict('records'),'omitted':len(d)-len(clean),'scope':'CSV complete-case group descriptive summaries, sample standard deviation; no inferential test'}
    raise ValueError('unregistered operation')
