import '../cloudflare-rh/public/research-measurement-core.js';
function measurementTests(api){
 let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++},near=(a,b,t=1e-10)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),bad=(f,m)=>{let caught=false;try{f()}catch{caught=true}ok(caught,m)};
 for(const [v,a,b,w] of [[100,"cm","m",1],[1,"m/s","km/h",3.6],[1,"N","kg*m/s^2",1],[1,"L","cm^3",1000],[1,"MPa","Pa",1e6],[1,"eV","J",1.602176634e-19],[1,"mol/L","mol/m^3",1000],[1,"μm","nm",1000],[180,"deg","rad",Math.PI]])ok(near(api.convert(v,a,b),w),"conversion "+a);
 for(const u of ["°C","m//s","m^100","m^0.5","kg m","m s","unknown","__proto__"])bad(()=>api.unit(u),"bad unit "+u);
 bad(()=>api.convert(1,"kg","m"),"dimension mismatch");
 // Temperature offsets apply only to standalone absolute conversions, never to uncertainty.
 for(const [v,a,b,w] of [[0,"°C","K",273.15],[100,"℃","℉",212],[32,"°F","°C",0],[-40,"°C","°F",-40],[-273.15,"°C","K",0],[-459.67,"°F","K",0],[0,"K","°F",-459.67],[10,"Δ°C","Δ°F",18],[18,"Δ°F","ΔK",10],[-18,"Δ°F","Δ°C",-10],[0,"ΔK","Δ°F",0],[25,"°C","°C",25]])ok(near(api.convert(v,a,b),w),"temperature "+a+" -> "+b);
 for(const [v,a,b] of [[-274,"°C","K"],[-460,"°F","°C"],[-1,"K","°C"],[-274,"°C","°C"],[1,"Δ°C","K"],[1,"°F","Δ°F"],[1,"°C/s","K/s"],[1,"m","°C"],[Number.MAX_VALUE,"K","°F"]])bad(()=>api.convert(v,a,b),"invalid temperature "+a+" -> "+b);
 for(const u of ["°F","Δ°C","Δ°F","ΔK","℃"])bad(()=>api.unit(u),"affine/delta unit not in propagation "+u);

 const spec={variables:[{name:"m",value:2,unit:"kg",u:.1},{name:"v",value:3,unit:"m/s",u:.2}],expression:{op:"mul",left:.5,right:{op:"mul",left:{var:"m"},right:{op:"pow",arg:{var:"v"},power:2}}},outputUnit:"J",correlation:null,coverageFactor:2};
 const r=api.evaluate(spec);ok(near(r.value,9)&&near(r.standardUncertainty,Math.hypot(.45,1.2)),"kinetic energy and uncertainty");ok(near(r.sensitivities[0].outputPerInput,4.5)&&near(r.sensitivities[1].outputPerInput,6),"analytic derivative");
 const corr=api.evaluate({...spec,correlation:[[1,1],[1,1]]});ok(near(corr.standardUncertainty,1.65),"singular positive correlation");
 const anti=api.evaluate({...spec,correlation:[[1,-1],[-1,1]]});ok(near(anti.standardUncertainty,.75),"negative correlation");
 bad(()=>api.evaluate({...spec,outputUnit:"Pa"}),"output mismatch");bad(()=>api.evaluate({...spec,expression:{op:"add",left:{var:"m"},right:{var:"v"}}}),"add mismatch");bad(()=>api.evaluate({...spec,correlation:[[1,.2],[.3,1]]}),"asymmetry");
 const v3=[...spec.variables,{name:"q",value:1,unit:"1",u:.1}];bad(()=>api.evaluate({...spec,variables:v3,correlation:[[1,.9,.9],[.9,1,-.9],[.9,-.9,1]]}),"indefinite");
 const angle={variables:[{name:"theta",value:30,unit:"deg",u:1}],expression:{op:"sin",arg:{var:"theta"}},outputUnit:"1",correlation:null,coverageFactor:1};
 ok(near(api.evaluate(angle).value,.5)&&near(api.evaluate(angle).standardUncertainty,Math.cos(Math.PI/6)*Math.PI/180),"degree derivative");
 const sq={...spec,variables:[{name:"a",value:4,unit:"cm^2",u:.2}],expression:{op:"sqrt",arg:{var:"a"}},outputUnit:"cm"};ok(near(api.evaluate(sq).value,2)&&near(api.evaluate(sq).standardUncertainty,.05),"square root");
 bad(()=>api.evaluate({...spec,expression:{op:"eval",arg:"x"}}),"no code execution");
 ok(near(api.convert(1,"kg * m / s^2","N"),1),"explicit operators with spaces");
 const nearSingular={variables:[{name:"a",value:1,unit:"1",u:1},{name:"b",value:1,unit:"1",u:1}],expression:{op:"sub",left:{var:"a"},right:{var:"b"}},outputUnit:"1",coverageFactor:1,correlation:[[1,1-1e-12],[1-1e-12,1]]};const rr=api.evaluate(nearSingular);ok(rr.standardUncertainty>0&&Math.abs(rr.standardUncertainty/Math.sqrt(2e-12)-1)<1e-3,"preserve positive tiny variance");
 const high={...nearSingular,variables:[{name:"a",value:0,unit:"1",u:1e200},{name:"b",value:0,unit:"1",u:1e200}],correlation:null};ok(near(api.evaluate(high).standardUncertainty,Math.SQRT2*1e200),"scaled norm avoids variance overflow");
 // 完全相关变量的抵消不应因输入排列丢失小量。
 const cancellation={variables:[{name:"a",value:0,unit:"1",u:1e16},{name:"b",value:0,unit:"1",u:1},{name:"c",value:0,unit:"1",u:1e16}],expression:{op:"sub",left:{op:"add",left:{var:"a"},right:{var:"b"}},right:{var:"c"}},outputUnit:"1",correlation:Array.from({length:3},()=>[1,1,1]),coverageFactor:2};
 for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){const result=api.evaluate({...cancellation,variables:order.map(i=>cancellation.variables[i])});ok(result.standardUncertainty===1&&result.expandedUncertainty===2,"correlated cancellation "+order.join(","))}
 const exactZero=api.evaluate({...cancellation,variables:cancellation.variables.map(v=>v.name==="b"?{...v,u:0}:v)});ok(exactZero.standardUncertainty===0,"exact cancellation remains zero");
 // An extreme ratio may overflow or underflow even when the final result is finite.
 for(const [v,a,b,w] of [[1e-100,"Tm^12","fm^12",1e224],[-1e-100,"Tm^12","fm^12",-1e224],[1e100,"fm^12","Tm^12",1e-224],[-1e100,"fm^12","Tm^12",-1e-224],[0,"Tm^12","fm^12",0],[0,"fm^12","Tm^12",0],[1e-100,"Tm^12","pm^12",1e188],[1e100,"pm^12","Tm^12",1e-188]]){
  const got=api.convert(v,a,b);
  ok(w===0?got===0:Number.isFinite(got)&&Math.abs(got/w-1)<1e-12,"extreme scale "+a+" -> "+b);
 }
 bad(()=>api.convert(1,"Tm^12","fm^12"),"actual result overflow");
 bad(()=>api.convert(0,"Tm^12","s^12"),"zero still requires equal dimensions");
 const start=Date.now();for(let i=0;i<1000;i++)api.evaluate(spec);return {assertions:n,meanMs:(Date.now()-start)/1000};
}
console.log(JSON.stringify(measurementTests(globalThis.RHMathMeasurement)));
