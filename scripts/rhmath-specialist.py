"""Bounded adapters to established crystallographic, geospatial and neurophysiology libraries."""
import math
import numpy as np

OPS={
    'gemmi_reflections':('gemmi',{'cell','spaceGroup','hkl'}),
    'gemmi_cif_structure':('gemmi',{'cif'}),
    'xarray_area_series':('xarray',{'values','latitudes','longitudes','missing'}),
    'xarray_month_anomaly':('xarray',{'values','months'}),
    'shapely_polygon_overlay':('shapely',{'polygonA','polygonB'}),
    'rasterio_polygon_mask':('rasterio',{'polygon','bounds','rows','columns'}),
    'mne_evoked_average':('mne',{'epochs','sampleRate','startTime','baseline'}),
}

def need(ok,msg):
    if not ok: raise ValueError(msg)

def num(v):
    need(type(v) in (int,float) and math.isfinite(v) and abs(v)<=1e12,'invalid finite number');return float(v)

def integer(v,a,b):
    need(type(v) is int and a<=v<=b,'integer outside bounds');return v

def vec(v,a=1,b=4096):
    need(isinstance(v,list) and a<=len(v)<=b,'invalid vector');return np.array([num(x) for x in v])

def mat(v,r,c):
    need(isinstance(v,list) and 1<=len(v)<=r and isinstance(v[0],list) and 1<=len(v[0])<=c,'invalid matrix');return np.array([vec(x,len(v[0]),len(v[0])) for x in v])

def cube(v,a,b,c,max_points=100000):
    need(isinstance(v,list) and 1<=len(v)<=a,'invalid tensor');x=[mat(z,b,c) for z in v];need(all(z.shape==x[0].shape for z in x) and len(x)*x[0].size<=max_points,'tensor shape or size exceeds budget');return np.array(x)

def cell_check(cell):
    need(all(math.isfinite(v) and v>0 for v in (cell.a,cell.b,cell.c,cell.volume)) and all(0<v<180 for v in (cell.alpha,cell.beta,cell.gamma)),'invalid unit cell')

def polygon(v):
    from shapely.geometry import Polygon
    X=mat(v,512,2);need(len(X)>=3 and X.shape[1]==2,'polygon needs at least three 2D vertices');p=Polygon(X);need(p.is_valid and not p.is_empty and math.isfinite(p.area) and p.area>0,'invalid simple polygon');return p

def run(op,p):
    need(op in OPS and isinstance(p,dict) and set(p)==OPS[op][1],'invalid operation fields')
    if op=='gemmi_reflections':
        import gemmi
        v=vec(p['cell'],6,6);cell=gemmi.UnitCell(*v);cell_check(cell);name=p['spaceGroup'];need(isinstance(name,str) and 1<=len(name)<=80,'invalid space group');sg=gemmi.find_spacegroup_by_name(name);need(sg is not None,'unknown space group');need(cell.is_compatible_with_spacegroup(sg),'cell incompatible with space group')
        h=p['hkl'];need(isinstance(h,list) and 1<=len(h)<=2048,'invalid reflection count');rows=[];ops=sg.operations()
        for t in h:
            need(isinstance(t,list) and len(t)==3 and any(t),'invalid Miller index');idx=[integer(k,-256,256) for k in t];d=cell.calculate_d(idx);need(math.isfinite(d) and d>0,'invalid spacing');rows.append({'hkl':idx,'dSpacing':d,'systematicallyAbsent':ops.is_systematically_absent(idx)})
        return {'volume':cell.volume,'spaceGroupNumber':sg.number,'reflections':rows,'scope':'Gemmi reciprocal spacing and space-group systematic absences; no diffraction intensity, refinement or phase identification'}
    if op=='gemmi_cif_structure':
        import gemmi
        cif=p['cif'];need(isinstance(cif,str) and 1<=len(cif.encode('utf-8'))<=100000,'CIF input exceeds budget');doc=gemmi.cif.read_string(cif);need(len(doc)==1,'single CIF block required');s=gemmi.make_small_structure_from_block(doc.sole_block());cell_check(s.cell);need(1<=len(s.sites)<=512,'invalid site count');sites=[]
        for a in s.sites:
            f=[a.fract.x,a.fract.y,a.fract.z];need(all(math.isfinite(x) and abs(x)<=1e6 for x in f) and math.isfinite(a.occ) and 0<=a.occ<=1 and a.element.atomic_number>0,'invalid atom site');sites.append({'label':a.label,'element':a.element.name,'fractional':f,'occupancy':a.occ})
        return {'cell':[s.cell.a,s.cell.b,s.cell.c,s.cell.alpha,s.cell.beta,s.cell.gamma],'volume':s.cell.volume,'spaceGroup':s.spacegroup_hm,'sites':sites,'scope':'Gemmi single small-molecule CIF asymmetric-unit site extraction; no symmetry expansion, validation of experimental refinement or macromolecular mmCIF interpretation'}
    if op=='xarray_area_series':
        import xarray as xr
        A=cube(p['values'],64,128,128);lat=vec(p['latitudes'],2,128);lon=vec(p['longitudes'],2,128);missing=num(p['missing']);need(A.shape[1:]==(len(lat),len(lon)) and np.all(abs(lat)<90) and np.all(np.abs(lon)<=360),'invalid coordinates');need(np.all(np.diff(lat)>0) and np.all(np.diff(lon)>0) and np.allclose(np.diff(lat),np.diff(lat)[0]) and np.allclose(np.diff(lon),np.diff(lon)[0]) and lon[-1]-lon[0]<360,'regular ascending grid without duplicate meridian required')
        d=xr.DataArray(A,dims=('time','lat','lon'),coords={'lat':lat,'lon':lon}).where(A!=missing);w=xr.DataArray(np.cos(np.deg2rad(lat)),dims='lat',coords={'lat':lat});mean=d.weighted(w).mean(('lat','lon'));valid=d.notnull().sum(('lat','lon'));need(np.all(valid.values>0),'empty time slice');return {'weightedMean':mean.values.tolist(),'validCells':valid.values.tolist(),'scope':'cosine-latitude weighted mean for regular latitude/longitude cell-center grids, missing sentinel excluded; not irregular cell area or geodesic integration'}
    if op=='xarray_month_anomaly':
        import xarray as xr
        A=mat(p['values'],240,64);months=p['months'];need(isinstance(months,list) and len(months)==len(A),'month count mismatch');months=[integer(x,1,12) for x in months];d=xr.DataArray(A,dims=('sample','variable'),coords={'month':('sample',months)});clim=d.groupby('month').mean('sample');anomaly=d.groupby('month')-clim;return {'months':clim.month.values.tolist(),'climatology':clim.values.tolist(),'anomaly':anomaly.values.tolist(),'scope':'within-supplied-sample monthly group means and anomalies for each variable; no external baseline period, trend correction or missing values'}
    if op=='shapely_polygon_overlay':
        a=polygon(p['polygonA']);b=polygon(p['polygonB']);i=a.intersection(b);u=a.union(b);need(math.isfinite(u.area) and u.area>0,'invalid overlay');return {'areaA':a.area,'areaB':b.area,'intersectionArea':i.area,'unionArea':u.area,'jaccard':i.area/u.area,'distance':a.distance(b),'intersectionType':i.geom_type,'scope':'GEOS planar overlay of valid simple polygons in consistent projected units; no geographic reprojection, geodesic area or uncertainty'}
    if op=='rasterio_polygon_mask':
        from rasterio.features import rasterize
        from rasterio.transform import from_bounds
        a=polygon(p['polygon']);b=vec(p['bounds'],4,4);r=integer(p['rows'],1,256);c=integer(p['columns'],1,256);need(b[0]<b[2] and b[1]<b[3],'invalid west south east north bounds');transform=from_bounds(*b,c,r);mask=rasterize([(a,1)],out_shape=(r,c),transform=transform,fill=0,all_touched=False,dtype='uint8');return {'mask':mask.tolist(),'selectedCells':int(mask.sum()),'affine':[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f],'scope':'Rasterio planar polygon rasterization, north-up pixel grid and default center-based inclusion; no CRS conversion, fractional coverage or geodesic area'}
    if op=='mne_evoked_average':
        import mne
        A=cube(p['epochs'],64,16,1024);n,ch,k=A.shape;rate=num(p['sampleRate']);start=num(p['startTime']);baseline=vec(p['baseline'],2,2);need(n>=2 and k>=2 and 1<=rate<=100000 and abs(start)<=100 and baseline[0]<=baseline[1],'invalid epochs or sampling');t0=round(start*rate)/rate;times=t0+np.arange(k)/rate;need(baseline[0]>=times[0]-1e-10 and baseline[1]<=times[-1]+1e-10 and np.any((times>=baseline[0]-1e-12)&(times<=baseline[1]+1e-12)),'baseline outside sampled time range');info=mne.create_info([f'EEG{i+1}' for i in range(ch)],rate,ch_types='eeg');epochs=mne.EpochsArray(A,info,tmin=t0,baseline=tuple(baseline),verbose='ERROR');evoked=epochs.average();data=epochs.get_data(copy=True);return {'times':evoked.times.tolist(),'mean':evoked.data.tolist(),'sem':(data.std(axis=0,ddof=1)/math.sqrt(n)).tolist(),'epochs':n,'scope':'MNE baseline-corrected arithmetic evoked average and across-epoch SEM; input EEG amplitudes in volts, no artifact rejection, source localization or clinical diagnosis'}
    raise ValueError('unknown operation')
