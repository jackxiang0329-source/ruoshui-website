export const MATH_PRESETS=[{"category":"代数","title":"精确多项式展开","task":{"op":"expand","expression":"(x+1)^5"}},{"category":"代数","title":"矩阵特征多项式","task":{"op":"characteristic_polynomial","matrix":[["2","1"],["1","2"]]}},{"category":"代数","title":"Sturm 实根隔离","task":{"op":"polynomial_real_root_isolation","polynomial":"x^4-5*x^2+4","bits":24}},{"category":"代数","title":"多项式闭区间根计数","task":{"op":"polynomial_real_root_count","polynomial":"(x-1)^2*(x+2)","lower":"-3","upper":"3"}},{"category":"代数","title":"结式","task":{"op":"polynomial_resultant","left":"x^2-2","right":"x-1"}},{"category":"代数","title":"判别式","task":{"op":"polynomial_discriminant","polynomial":"x^3-x"}},{"category":"代数","title":"Gröbner 基","task":{"op":"groebner_basis","variables":["x","y"],"generators":[[{"coefficient":"1","powers":[2,0]},{"coefficient":"-1","powers":[0,1]}],[{"coefficient":"1","powers":[1,0]},{"coefficient":"-1","powers":[0,1]}]],"order":"lex"}},{"category":"代数","title":"零维方程组","task":{"op":"zero_dimensional_system","variables":["x","y"],"generators":[[{"coefficient":"1","powers":[1,0]},{"coefficient":"-1","powers":[0,1]}],[{"coefficient":"1","powers":[0,2]},{"coefficient":"-2","powers":[0,0]}]],"bits":24}},{"category":"微积分","title":"有理函数不等式","task":{"op":"rational_inequality","numerator":"x-1","denominator":"x+2","relation":"ge","bits":20}},{"category":"微积分","title":"有理函数三阶导数","task":{"op":"rational_function_derivative","numerator":"1","denominator":"x","order":3}},{"category":"微积分","title":"左右极限","task":{"op":"rational_function_limit","numerator":"1","denominator":"x","point":"0"}},{"category":"微积分","title":"渐近线","task":{"op":"rational_function_asymptotes","numerator":"x^2-2","denominator":"x-1","bits":20}},{"category":"微积分","title":"部分分式分解","task":{"op":"rational_function_partial_fractions","numerator":"1","denominator":"x^2-1"}},{"category":"微积分","title":"符号积分","task":{"op":"rational_function_integral","numerator":"1","denominator":"(x^2+1)^2"}},{"category":"微积分","title":"函数性质分析","task":{"op":"rational_function_analysis","numerator":"x^4-2*x^2","denominator":"1","bits":20}},{"category":"微积分","title":"严格定积分","task":{"op":"rational_function_definite_integral","numerator":"1","denominator":"x^2+1","lower":"0","upper":"1","bits":12,"maxPanels":256}},{"category":"高精度","title":"圆周率与常数","task":{"op":"certified_constant","name":"pi","digits":100}},{"category":"高精度","title":"初等函数","task":{"op":"certified_elementary","function":"sqrt","x":"2","digits":100}},{"category":"高精度","title":"区间四则运算","task":{"op":"certified_interval_arithmetic","operator":"multiply","left":["-1","2"],"right":["3","4"],"digits":30}},{"category":"高精度","title":"严格单调求根","task":{"op":"certified_monotone_root","function":"exp","target":"2","lower":"0","upper":"1","digits":20}},{"category":"特殊函数","title":"Gamma 函数","task":{"op":"special_gamma","x":"7/2"}},{"category":"特殊函数","title":"Beta 函数","task":{"op":"special_beta","a":"1/2","b":"1/2"}},{"category":"特殊函数","title":"Zeta 函数","task":{"op":"certified_zeta","s":3,"digits":100}},{"category":"有限域","title":"有限域多项式 GCD","task":{"op":"finite_field_gcd","prime":"5","left":["4","0","1"],"right":["4","1"]}},{"category":"有限域","title":"模多项式逆元","task":{"op":"finite_field_inverse","prime":"2","polynomial":["0","1"],"modulus":["1","1","1"]}},{"category":"有限域","title":"模多项式幂","task":{"op":"finite_field_power","prime":"2","polynomial":["0","1"],"modulus":["1","1","1"],"exponent":"3"}},{"category":"有限域","title":"不可约判定","task":{"op":"finite_field_irreducible","prime":"2","modulus":["1","1","1"]}},{"category":"微分方程","title":"非线性 ODE Taylor 解","task":{"op":"polynomial_ode_taylor","variables":["t","y"],"components":[[{"coefficient":"1","powers":[0,2]}]],"initial":["1"],"initialTime":"0","order":12}},{"category":"微分方程","title":"热方程","task":{"op":"polynomial_heat_equation","initial":"x^4","diffusivity":"1"}},{"category":"微分方程","title":"波方程","task":{"op":"polynomial_wave_equation","initial":"x^2","velocity":"0","speed":"1"}},{"category":"微分方程","title":"Poisson 有限元","task":{"op":"poisson_1d_fem","forcing":"2","diffusion":"1","nodes":["0","1/4","1/2","3/4","1"],"leftValue":"0","rightValue":"0"}},{"category":"统计推断","title":"Fisher 精确检验","task":{"op":"fisher_exact_test","table":[[1,9],[11,3]],"alternative":"two-sided","alpha":"1/20"}},{"category":"统计推断","title":"Clopper–Pearson 置信区间","task":{"op":"binomial_confidence_interval","n":20,"successes":7,"alpha":"1/20","steps":24}},{"category":"数学绘图","title":"精确多项式采样绘图","task":{"op":"sample","expression":"x^3-3*x","lower":"-2","upper":"2","samples":49}}];
export function makeMathTask(preset,values){
 if(!preset||!preset.task||typeof values!=='object'||values===null)throw Error('请选择运算。');
 const task={op:preset.task.op};
 for(const [k,example] of Object.entries(preset.task)){
  if(k==='op')continue;
  const s=values[k];if(typeof s!=='string'||!s.trim()||s.length>12000)throw Error('参数 '+k+' 不能为空或过长。');
  if(typeof example==='number'){if(!/^-?\d+$/.test(s.trim())||!Number.isSafeInteger(Number(s)))throw Error('参数 '+k+' 须为整数。');task[k]=Number(s)}
  else if(Array.isArray(example)||typeof example==='object'){let v;try{v=JSON.parse(s)}catch{throw Error('参数 '+k+' 须为合法 JSON。')}if(Array.isArray(example)&&!Array.isArray(v))throw Error('参数 '+k+' 须为数组。');task[k]=v}
  else task[k]=s.trim();
 }
 if(JSON.stringify(task).length>12000)throw Error('计算任务超过长度上限。');
 return task;
}
export function mathPlotSeries(value){
 const r=value?.result;
 const number=s=>{if(typeof s!=='string'||!/^[-+]?\d+(?:\/\d+)?$/.test(s))return NaN;const [a,b='1']=s.split('/');return Number(a)/Number(b)};
 let points=[],caption='';
 if(r?.kind==='polynomial-samples'&&Array.isArray(r.points)){
  points=r.points.map(p=>Array.isArray(p)&&p.length===2?p.map(number):[NaN,NaN]);caption='多项式精确有理采样点；坐标显示及连线为近似示意。';
 }else if(r?.kind==='exact-poisson-1d-fem'&&Array.isArray(r.nodes)&&Array.isArray(r.nodalValues)&&r.nodes.length===r.nodalValues.length){
  points=r.nodes.map((x,i)=>[number(x),number(r.nodalValues[i])]);caption='一维 P1 有限元分片线性函数；节点间不等同于连续解。';
 }
 if(points.length<2||points.length>65||points.some(p=>p.some(v=>!Number.isFinite(v))||Math.max(...p.map(Math.abs))>1e100)||points.some((p,i)=>i>0&&p[0]<=points[i-1][0]))return null;
 return {points,caption};
}
function renderMathPlot(host,value){
 host.replaceChildren();const series=mathPlotSeries(value);if(!series)return;
 const NS='http://www.w3.org/2000/svg',make=(name,attrs={})=>{const el=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
 const W=600,H=270,L=52,R=18,T=16,B=40,pts=series.points,x0=pts[0][0],x1=pts.at(-1)[0],ys=pts.map(p=>p[1]);let y0=Math.min(...ys),y1=Math.max(...ys);
 if(y0===y1){const d=Math.max(Math.abs(y0)*.1,1);y0-=d;y1+=d}else{const d=(y1-y0)*.08;y0-=d;y1+=d}
 if(!Number.isFinite(y0)||!Number.isFinite(y1)||y1<=y0)return;
 const X=x=>L+(x-x0)/(x1-x0)*(W-L-R),Y=y=>T+(y1-y)/(y1-y0)*(H-T-B);
 const svg=make('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':series.caption,style:'width:100%;max-width:720px;display:block'});
 const line=(x1,y1,x2,y2,opacity=.18)=>svg.append(make('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-opacity':opacity,'stroke-width':1}));
 const label=(x,y,s,anchor='middle')=>{const el=make('text',{x,y,fill:'currentColor','font-size':11,'text-anchor':anchor});el.textContent=s;svg.append(el)};
 const display=v=>Number(v.toPrecision(4)).toString();
 for(let i=0;i<=5;i++){const x=x0+(x1-x0)*i/5,y=y0+(y1-y0)*i/5;line(X(x),T,X(x),H-B);line(L,Y(y),W-R,Y(y));label(X(x),H-B+18,display(x));label(L-6,Y(y)+4,display(y),'end')}
 if(y0<=0&&y1>=0)line(L,Y(0),W-R,Y(0),.55);
 if(x0<=0&&x1>=0)line(X(0),T,X(0),H-B,.55);
 svg.append(make('polyline',{points:pts.map(([x,y])=>`${X(x)},${Y(y)}`).join(' '),fill:'none',stroke:'var(--accent,#285548)','stroke-width':2.5,'stroke-linejoin':'round'}));
 for(const [x,y] of pts){const circle=make('circle',{cx:X(x),cy:Y(y),r:3,fill:'var(--accent,#285548)'}),title=make('title');title.textContent=`(${display(x)}, ${display(y)})`;circle.append(title);svg.append(circle)}
 label(W-R,H-5,'x','end');label(L,T-3,'y');
 const caption=document.createElement('p');caption.className='muted';caption.textContent=series.caption;host.append(svg,caption);
}
export function mountMathConsole(root,{workerFactory=()=>new Worker('/static/latex/math-worker.js',{type:'module'}),timeoutMs=30000}={}){
 if(!root)return null;
 const get=id=>root.querySelector('[data-math="'+id+'"]'),select=get('preset'),fields=get('fields'),status=get('status'),out=get('output'),run=get('run'),stop=get('stop'),copy=get('copy'),plot=get('plot');
 const labels={expression:'多项式表达式',polynomial:'多项式',numerator:'分子',denominator:'分母',left:'左操作数 / 多项式',right:'右操作数 / 多项式',lower:'下界',upper:'上界',bits:'二进制精度',digits:'十进制精度',matrix:'矩阵（JSON）',variables:'变量（JSON）',generators:'生成元（JSON）',order:'阶数 / 单项式序',point:'极限点',relation:'比较关系 lt/le/eq/ne/ge/gt',maxPanels:'最大细分数（2 的幂）',name:'常数 pi/e/ln2',function:'函数 sqrt/exp/ln/sin/cos/atan',x:'自变量',target:'目标值',a:'参数 a',b:'参数 b',s:'Zeta 整数参数',prime:'素数',modulus:'模多项式（JSON）',exponent:'非负指数',operator:'运算 add/subtract/multiply/divide',components:'方程右侧（JSON）',initial:'初值',initialTime:'初始时间',diffusivity:'扩散率',velocity:'初始速度多项式',speed:'波速',forcing:'载荷多项式',diffusion:'扩散系数',nodes:'网格节点（JSON）',leftValue:'左边界值',rightValue:'右边界值',table:'列联表（JSON）',alternative:'备择假设',alpha:'显著性水平',n:'试验次数',successes:'成功次数',steps:'二分步数',samples:'采样点数（2–65）'};
 let active=null,serial=0,result='',inputs=new Map();
 const announce=s=>{status.textContent=s};
 const controls=busy=>{run.disabled=busy;stop.disabled=!busy;select.disabled=busy;for(const el of inputs.values())el.disabled=busy;copy.disabled=busy||!result};
 const end=()=>{if(active){clearTimeout(active.timer);active.worker.terminate();active=null}controls(false)};
 const reset=()=>{result='';out.textContent='';plot.replaceChildren();copy.disabled=true};
 for(const [i,p] of MATH_PRESETS.entries()){
  let group=[...select.children].find(g=>g.label===p.category);
  if(!group){group=document.createElement('optgroup');group.label=p.category;select.append(group)}
  const option=document.createElement('option');option.value=String(i);option.textContent=p.title;group.append(option);
 }
 const show=()=>{
  end();reset();fields.replaceChildren();inputs=new Map();const p=MATH_PRESETS[Number(select.value)];
  for(const [k,v] of Object.entries(p.task)){
   if(k==='op')continue;
   const label=document.createElement('label');label.textContent=labels[k]||k;label.style.display='block';
   const structured=Array.isArray(v)||typeof v==='object',el=document.createElement(structured?'textarea':'input');el.setAttribute('aria-label',labels[k]||k);el.spellcheck=false;el.style.width='100%';el.style.boxSizing='border-box';
   if(structured){el.rows=3;el.value=JSON.stringify(v)}else{el.type='text';el.value=String(v)}
   label.append(el);fields.append(label);inputs.set(k,el);
  }
  announce('修改参数后点击计算。计算在本机独立线程进行，无需 API。');controls(false);
 };
 const start=()=>{
  if(active)return;
  reset();let task;try{task=makeMathTask(MATH_PRESETS[Number(select.value)],Object.fromEntries([...inputs].map(([k,v])=>[k,v.value])))}catch(e){announce(e.message);return}
  const id=++serial;let worker;
  try{worker=workerFactory()}catch{announce('无法启动本机计算线程，请检查浏览器支持与资源加载。');return}
  active={id,worker,timer:null};controls(true);announce('正在本机计算…');
  const finish=message=>{if(active?.id!==id)return;end();announce(message)};
  worker.onmessage=e=>{if(active?.id!==id||e.data?.id!==id)return;
   if(e.data.ok!==true){finish('计算失败：'+String(e.data.error||'参数或资源限制'));return}
   try{result=JSON.stringify(e.data.value,null,2);out.textContent=result;renderMathPlot(plot,e.data.value);finish(e.data.value?.status==='unresolved'?'计算未完全解决；已保留可用结果与证书。':'计算完成；请核对结果的适用范围及证书。')}catch{finish('结果无法显示。')}
  };
  worker.onerror=()=>finish('本机计算线程加载或执行失败。');
  active.timer=setTimeout(()=>finish('计算超过时间预算，已停止；未返回未经核验的结果。'),timeoutMs);
  try{worker.postMessage({id,task})}catch{finish('任务无法发送给本机线程。')}
 };
 select.addEventListener('change',show);run.addEventListener('click',start);stop.addEventListener('click',()=>{end();announce('计算已取消。')});
 copy.addEventListener('click',async()=>{if(!result)return;try{await navigator.clipboard.writeText(result);announce('结果已复制。')}catch{announce('复制权限不可用，可直接选中结果复制。')}});
 const close=()=>end();window.addEventListener('pagehide',close);show();return {cancel:close};
}
if(typeof document!=='undefined')mountMathConsole(document.getElementById('rhMathConsole'));
