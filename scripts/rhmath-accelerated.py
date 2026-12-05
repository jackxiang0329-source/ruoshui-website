"""Explicit CPU/CUDA scientific linear algebra, with bounded data and no implicit fallback."""
import math

OPS = {
    'torch_device_pca': ('torch', {'features','components','device'}),
    'torch_device_ridge': ('torch', {'features','targets','penalties','device'}),
    'torch_device_gp': ('torch', {'features','targets','prediction','lengthScale','signalSD','noiseSD','device'}),
    'torch_device_svd': ('torch', {'matrix','rank','device'}),
}

def need(ok, message):
    if not ok: raise ValueError(message)

def integer(x, low, high):
    need(type(x) is int and low<=x<=high, 'integer outside bounds')
    return x

def number(x):
    need(type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e8, 'invalid finite number')
    return float(x)

def matrix(x, rows=2048, cols=128):
    need(isinstance(x,list) and 1<=len(x)<=rows and isinstance(x[0],list) and 1<=len(x[0])<=cols, 'matrix dimensions outside bounds')
    width=len(x[0]); need(all(isinstance(r,list) and len(r)==width for r in x), 'ragged matrix')
    return [[number(v) for v in r] for r in x]

def vector(x, length):
    need(isinstance(x,list) and len(x)==length, 'invalid vector length')
    return [number(v) for v in x]

def run(op,p):
    import torch
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1], 'invalid operation fields')
    device=p['device']; need(device in ('cpu','cuda'), 'device must be cpu or cuda')
    if device=='cuda': need(torch.cuda.is_available(), 'CUDA unavailable; install compatible PyTorch/CUDA and use a GPU node')
    torch.set_num_threads(1)
    def t(v): return torch.tensor(v, dtype=torch.float64, device=device)
    def out(v):
        need(bool(torch.isfinite(v).all()), 'nonfinite result')
        return v.detach().cpu().tolist()
    def scalar(v): return float(out(v))
    with torch.no_grad():
        if op=='torch_device_pca':
            X=t(matrix(p['features'])); n,d=X.shape; need(n>=2, 'at least two observations required'); k=integer(p['components'],1,min(n-1,d,32)); mean=X.mean(0); Z=X-mean
            U,S,Vh=torch.linalg.svd(Z,full_matrices=False); energy=(S*S).sum(); need(scalar(energy)>0,'constant data'); scores=U[:,:k]*S[:k]
            return {'device':device,'mean':out(mean),'components':out(Vh[:k]),'scores':out(scores),'explainedVariance':out(S[:k]**2/energy),'scope':'centered unscaled exact dense PCA; component signs and repeated singular subspaces are not unique; bounded CPU/CUDA execution'}
        if op=='torch_device_ridge':
            X=t(matrix(p['features'])); n,d=X.shape; y=t(vector(p['targets'],n)); penalties=p['penalties']; need(isinstance(penalties,list) and 1<=len(penalties)<=32,'invalid penalty count'); a=[number(v) for v in penalties]; need(all(1e-8<=v<=1e8 for v in a),'penalties must be positive')
            mean=X.mean(0); ym=y.mean(); Z=X-mean; yc=y-ym; U,S,Vh=torch.linalg.svd(Z,full_matrices=False); Uy=U.T@yc; lam=t(a)[:,None]; coef=(S*Uy/(S*S+lam))@Vh; intercept=ym-coef@mean; pred=X@coef.T+intercept; rmse=((pred-y[:,None])**2).mean(0).sqrt()
            return {'device':device,'penalties':a,'coefficients':out(coef),'intercepts':out(intercept),'trainingRMSE':out(rmse),'scope':'ridge path computed by one shared SVD with unpenalized intercept; training fit only, no held-out assessment or model selection'}
        if op=='torch_device_gp':
            X=t(matrix(p['features'],512,32)); n,d=X.shape; y=t(vector(p['targets'],n)); P=t(matrix(p['prediction'],256,32)); need(P.shape[1]==d,'feature dimension mismatch'); ell=number(p['lengthScale']); s=number(p['signalSD']); noise=number(p['noiseSD']); need(1e-6<=ell<=1e6 and 1e-6<=s<=1e6 and 1e-6<=noise<=1e6,'invalid kernel scales')
            def kernel(a,b): return s*s*torch.exp(-0.5*(torch.cdist(a,b)/ell)**2)
            K=kernel(X,X)+noise**2*torch.eye(n,dtype=X.dtype,device=device); L,info=torch.linalg.cholesky_ex(K); need(int(info.item())==0,'kernel factorization failed'); cross=kernel(X,P); alpha=torch.cholesky_solve(y[:,None],L); mean=(cross.T@alpha).flatten(); v=torch.linalg.solve_triangular(L,cross,upper=False); var=s*s-(v*v).sum(0); need(scalar(var.min())>=-1e-8*s*s,'posterior variance invalid'); var=var.clamp_min(0)
            return {'device':device,'mean':out(mean),'latentVariance':out(var),'predictiveVariance':out(var+noise**2),'scope':'zero-mean exact Gaussian process with fixed isotropic RBF kernel and Gaussian observation noise; no hyperparameter fitting or calibrated extrapolation guarantee'}
        if op=='torch_device_svd':
            X=t(matrix(p['matrix'])); n,d=X.shape; k=integer(p['rank'],1,min(n,d,32)); U,S,Vh=torch.linalg.svd(X,full_matrices=False); approx=(U[:,:k]*S[:k])@Vh[:k]; denom=scalar(torch.linalg.norm(X)); err=scalar(torch.linalg.norm(X-approx));
            return {'device':device,'singularValues':out(S),'left':out(U[:,:k]),'rightTranspose':out(Vh[:k]),'approximation':out(approx),'relativeError':err/denom if denom else 0.,'scope':'exact dense SVD and rank-k reconstruction; bounded matrix and output; signs and repeated singular subspaces are nonunique'}
    raise ValueError('unknown operation')
