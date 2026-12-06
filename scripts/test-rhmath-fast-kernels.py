import math,time,unittest
import numpy as np
from rhmath_fast_kernels import lj_force,km_rows

def reference_force(x):
    f=np.zeros_like(x);energy=0.
    for i in range(len(x)):
        for j in range(i):
            delta=x[i]-x[j];r2=float(delta@delta)
            if r2<.64:raise ValueError('separation')
            s=r2**-3;a=24*s*(2*s-1)/r2*delta
            f[i]+=a;f[j]-=a;energy+=4*s*(s-1)
    return f,energy

def reference_km(t,e,z):
    s=1.;g=0.;rows=[];median=None
    for x in sorted(set(t[e==1])):
        at=int(sum(t>=x));d=int(sum((t==x)&(e==1)));s*=1-d/at
        if at>d:g+=d/(at*(at-d))
        if 0<s<1:
            h=math.log(-math.log(s));se=math.sqrt(g)/abs(math.log(s))
            lo=math.exp(-math.exp(h+z*se));hi=math.exp(-math.exp(h-z*se))
        else:lo=hi=s
        rows.append({'time':float(x),'atRisk':at,'events':d,'survival':s,'confidence95':[lo,hi]})
        if median is None and s<=.5:median=float(x)
    return rows,median

class Tests(unittest.TestCase):
    def test_force(self):
        for d in (2,3):
            for n in (2,5,16,32):
                rng=np.random.default_rng(n+d);x=np.zeros((n,d));x[:,0]=np.arange(n)*1.2;x+=rng.uniform(-.05,.05,x.shape)
                a,b=reference_force(x);c,v=lj_force(x,np.tril_indices(n,-1))
                np.testing.assert_allclose(c,a,rtol=1e-12,atol=1e-12)
                self.assertAlmostEqual(v,b,places=11)
                np.testing.assert_allclose(c.sum(0),0,atol=1e-12)
        with self.assertRaises(ValueError):lj_force(np.array([[0.,0.],[.1,0.]]),np.tril_indices(2,-1))
    def test_trajectory(self):
        x=np.array([[0.,0.],[1.15,.1],[2.4,-.1],[3.6,.2]])
        velocity=np.array([[.02,0.],[-.01,.01],[.0,-.02],[-.01,.01]])
        def evolve(force):
            X=x.copy();V=velocity.copy();F,E=force(X)
            for _ in range(1000):
                V+=.0005*F;X+=.001*V;F,E=force(X);V+=.0005*F
            return X,V,E
        a=evolve(reference_force);b=evolve(lambda x:lj_force(x,np.tril_indices(len(x),-1)))
        for x,y in zip(a,b):np.testing.assert_allclose(x,y,rtol=1e-11,atol=1e-11)
    def test_dense_trajectory(self):
        rng=np.random.default_rng(34)
        for d in (2,3):
            x=np.zeros((32,d));x[:,0]=np.arange(32)%8*1.15;x[:,1]=np.arange(32)//8*1.15
            x+=rng.uniform(-.02,.02,x.shape);v=rng.uniform(-.01,.01,x.shape);pairs=np.tril_indices(len(x),-1)
            def evolve(force):
                X=x.copy();V=v.copy();F,E=force(X)
                for _ in range(200):
                    V+=.0005*F;X+=.001*V;F,E=force(X);V+=.0005*F
                return X,V,E
            a=evolve(reference_force);b=evolve(lambda x:lj_force(x,pairs))
            for p,q in zip(a,b):np.testing.assert_allclose(p,q,rtol=1e-11,atol=1e-11)
            np.testing.assert_allclose(b[1].sum(0),v.sum(0),atol=1e-11)
    def test_survival(self):
        rng=np.random.default_rng(17);z=1.959963984540054
        for t,e in [(np.array([1,2,3,4]),np.array([1,0,1,1])),(np.array([0,0,1,1,1]),np.array([0,1,1,0,1])),(np.arange(4),np.zeros(4)),(np.arange(4),np.ones(4)),(rng.integers(0,500,4096),rng.integers(0,2,4096))]:
            a,b=reference_km(t,e,z);c,d=km_rows(t,e,z)
            self.assertEqual(a,c);self.assertEqual(b,d)
if __name__=='__main__':unittest.main()
