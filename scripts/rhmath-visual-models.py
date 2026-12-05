"""Bounded scientific isosurfaces and explicit differentiable models."""
import math
import numpy as np

OPS={
    'vtk_isosurface':('vtk',{'field','origin','spacing','level'}),
    'jax_logistic_derivatives':('jax',{'features','labels','coefficients','penalty'}),
    'jax_decay_derivatives':('jax',{'times','observations','weights','parameters'}),
}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def num(v):
    need(type(v) in (int,float) and math.isfinite(v) and abs(v)<=1e6,'invalid finite number');return float(v)

def vec(v,a,b):
    need(isinstance(v,list) and a<=len(v)<=b,'invalid vector length');return np.array([num(x) for x in v])

def mat(v,r,c):
    need(isinstance(v,list) and 1<=len(v)<=r and isinstance(v[0],list) and 1<=len(v[0])<=c,'invalid matrix');return np.array([vec(x,len(v[0]),len(v[0])) for x in v])

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='vtk_isosurface':
        from vtkmodules.vtkCommonDataModel import vtkImageData
        from vtkmodules.vtkFiltersCore import vtkFlyingEdges3D
        from vtkmodules.util.numpy_support import numpy_to_vtk,vtk_to_numpy
        f=p['field'];need(isinstance(f,list) and 2<=len(f)<=64,'invalid field depth');planes=[mat(x,64,64) for x in f];need(min(planes[0].shape)>=2 and all(x.shape==planes[0].shape for x in planes) and len(planes)*planes[0].size<=65536,'invalid field shape or size');A=np.array(planes);o=vec(p['origin'],3,3);h=vec(p['spacing'],3,3);level=num(p['level']);need(np.all(h>=1e-6) and A.min()<level<A.max(),'positive spacing and interior level required')
        image=vtkImageData();image.SetDimensions(*A.shape[::-1]);image.SetOrigin(*o);image.SetSpacing(*h);image.GetPointData().SetScalars(numpy_to_vtk(A.ravel(),deep=True));extract=vtkFlyingEdges3D();extract.SetInputData(image);extract.SetValue(0,level);extract.ComputeNormalsOff();extract.ComputeGradientsOff();extract.ComputeScalarsOff();extract.Update();mesh=extract.GetOutput();n=mesh.GetNumberOfPoints();m=mesh.GetNumberOfPolys();need(0<n<=10000 and 0<m<=20000,'isosurface mesh exceeds output budget or empty');V=vtk_to_numpy(mesh.GetPoints().GetData()).astype(float);polys=mesh.GetPolys();offsets=vtk_to_numpy(polys.GetOffsetsArray());ids=vtk_to_numpy(polys.GetConnectivityArray());need(np.all(np.diff(offsets)==3),'nontriangular isosurface');T=ids.reshape(-1,3);areas=np.linalg.norm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),axis=1)/2;need(np.all(np.isfinite(V)) and np.all(np.isfinite(areas)) and areas.sum()>0,'invalid isosurface geometry');edges=np.sort(np.concatenate((T[:,[0,1]],T[:,[1,2]],T[:,[2,0]])),axis=1);_,counts=np.unique(edges,axis=0,return_counts=True)
        return {'vertices':V.tolist(),'triangles':T.tolist(),'surfaceArea':float(areas.sum()),'boundaryEdges':int(np.sum(counts==1)),'nonmanifoldEdges':int(np.sum(counts>2)),'degenerateTriangles':int(np.sum(areas==0)),'scope':'VTK FlyingEdges3D scalar isosurface on regular grid [z][y][x], origin/spacing in xyz; geometric area in squared coordinate units; not volumetric segmentation, certified topology or continuum error'}
    import jax
    import jax.numpy as jnp
    jax.config.update('jax_enable_x64',True)
    with jax.default_device(jax.devices('cpu')[0]):
        if op=='jax_logistic_derivatives':
            X=mat(p['features'],1024,32);n,d=X.shape;y=vec(p['labels'],n,n);b=vec(p['coefficients'],d+1,d+1);pen=num(p['penalty']);need(np.all((y==0)|(y==1)) and pen>=0,'binary labels and nonnegative penalty required');X=jnp.array(np.column_stack((np.ones(n),X)));y=jnp.array(y);b=jnp.array(b)
            def objective(q):
                z=X@q;return jnp.mean(jnp.logaddexp(0.,z)-y*z)+pen*jnp.sum(q[1:]**2)/2
            pred=jax.nn.sigmoid(X@b)
        else:
            t=vec(p['times'],2,2048);y=vec(p['observations'],len(t),len(t));w=vec(p['weights'],len(t),len(t));b=vec(p['parameters'],3,3);need(np.all(t>=0) and np.all(w>0) and b[1]>=0,'nonnegative times and decay rate, positive weights required');t,y,w,b=map(jnp.array,(t,y,w,b))
            def predict(q):return q[0]*jnp.exp(-q[1]*t)+q[2]
            def objective(q):return jnp.sum(w*(predict(q)-y)**2)/(2*jnp.sum(w))
            pred=predict(b)
        value,grad=jax.value_and_grad(objective)(b);H=jax.hessian(objective)(b);arrays=[np.asarray(x) for x in (value,grad,H,pred)];need(all(np.isfinite(x).all() for x in arrays),'nonfinite derivatives')
        return {'loss':float(arrays[0]),'gradient':arrays[1].tolist(),'hessian':arrays[2].tolist(),'predictions':arrays[3].tolist(),'device':'cpu','scope':'JAX float64 automatic differentiation of fixed '+('mean binary logistic loss with L2 slope penalty and unpenalized intercept' if op=='jax_logistic_derivatives' else 'weighted half mean squared exponential decay model y=a exp(-k t)+c')+'; derivatives at supplied parameters, not an optimized fit or uncertainty interval'}
