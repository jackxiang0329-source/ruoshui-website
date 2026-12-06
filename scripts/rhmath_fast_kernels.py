"""Bounded vectorized kernels; callers validate the scientific input and resource budgets."""
import math
import numpy as np

def lj_force(x,pairs):
    """One force per unordered pair; Newton's third law applied to both endpoints."""
    i,j=pairs
    delta=x[i]-x[j]
    r2=np.einsum('ij,ij->i',delta,delta)
    if not np.all(np.isfinite(r2)) or np.any(r2<.64):
        raise ValueError('particle separation below stable limit or nonfinite')
    s=r2**-3
    a=(24*s*(2*s-1)/r2)[:,None]*delta
    force=np.zeros_like(x)
    if x.dtype==np.float64 and len(i)>=128:
        for axis in range(x.shape[1]):
            force[:,axis]=(np.bincount(i,weights=a[:,axis],minlength=len(x))
                           -np.bincount(j,weights=a[:,axis],minlength=len(x)))
    else:
        np.add.at(force,i,a)
        np.add.at(force,j,-a)
    return force,float(np.sum(4*s*(s-1)))

def km_rows(t,e,z):
    """Sort once; event/censor ties share the same risk set before removals."""
    order=np.argsort(t,kind='stable')
    times=t[order];events=e[order]
    starts=np.r_[0,np.flatnonzero(times[1:]!=times[:-1])+1]
    deaths=np.add.reduceat(events,starts)
    s=1.;g=0.;rows=[];median=None
    for k in np.flatnonzero(deaths):
        x=float(times[starts[k]]);at=len(t)-int(starts[k]);d=int(deaths[k])
        s*=1-d/at
        if at>d:g+=d/(at*(at-d))
        if 0<s<1:
            h=math.log(-math.log(s));se=math.sqrt(g)/abs(math.log(s))
            lo=math.exp(-math.exp(h+z*se));hi=math.exp(-math.exp(h-z*se))
        else:lo=hi=s
        rows.append({'time':x,'atRisk':at,'events':d,'survival':s,'confidence95':[lo,hi]})
        if median is None and s<=.5:median=x
    return rows,median
