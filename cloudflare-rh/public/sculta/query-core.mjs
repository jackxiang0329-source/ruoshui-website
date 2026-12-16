// Native Sculta 0.4.7 query text adapter; deliberately fails closed on unknown output.
export function queryCommand(kind,part,other,z,names){
 const safe=name=>typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(name)&&names.includes(name);
 if(!safe(part))throw Error('请选择有效部件（查询支持英文字母开头的标识符）');
 if(kind==='clearance'){if(!safe(other)||other===part)throw Error('请选择两个不同的有效部件');return 'clearance('+part+', '+other+')'}
 if(kind!=='section'||!['number','string'].includes(typeof z)||String(z).trim()===''||!Number.isFinite(Number(z))||Math.abs(Number(z))>1e9)throw Error('截面高度无效');
 const value=Number(z),fixed=value.toFixed(8);if(Number(fixed)!==value)throw Error('截面高度最多支持八位小数，避免静默舍入');
 return 'section('+part+', '+(Number(fixed)===0?'0':fixed.replace(/\.?0+$/,''))+')';
}
export function queryReport(kind,part,other,z,text,unit){
 if(!['m','cm','mm','um','in','ft'].includes(unit)||typeof text!=='string'||text.length>1000000)throw Error('引擎查询输出无效');
 const prefix=kind==='section'?'section('+part+', z=':'clearance('+part+', '+other+'): ';
 const lines=text.split(/\r?\n/).filter(l=>l.trim().startsWith('query: '+prefix));
 if(lines.length!==1)throw Error('未收到唯一的原生几何查询结果');
 const line=lines[0].trim().slice(7);
 if(kind==='section'){
  // The pinned native report prints z to three decimals. Check its identity
  // before associating geometry with the requested plane.
  const m=/^(-?\d+(?:\.\d+)?)\): loops=(\d+) area=(\d+(?:\.\d+)?) perim=(\d+(?:\.\d+)?) xy=/.exec(line.slice(prefix.length));
  if(!m)throw Error('无法识别原生截面报告');
  const requested=Number(z),reported=Number(m[1]);
  if(!['number','string'].includes(typeof z)||String(z).trim()===''||!Number.isFinite(requested)||Math.abs(requested)>1e9||!Number.isFinite(reported)||Math.abs(reported-requested)>0.0005+Number.EPSILON*Math.max(1,Math.abs(requested),Math.abs(reported)))throw Error('原生截面高度与请求不一致');
  const [loops,area,perimeter]=m.slice(2).map(Number);
  if(![loops,area,perimeter].every(Number.isFinite)||!Number.isSafeInteger(loops))throw Error('截面结果无效');
  return {kind,part,unit,z:Number(z),loops,area,perimeter,raw:line,notes:'水平 Z 截面；面积单位为模型单位平方，周长为模型单位。引擎文本舍入至四位小数；不代表精确 CAD 解析曲面。'};
 }
 if(kind!=='clearance')throw Error('未知查询');
 const match=/^(INTERSECTING|CONTACT|CLEAR)(?: \(min_dist=| min_dist=)(\d+(?:\.\d+)?)(?:[ ,)]|$)/.exec(line.slice(prefix.length));
 if(!match||!Number.isFinite(Number(match[2])))throw Error('无法识别原生间隙报告');
 return {kind,part,other,unit,state:match[1],minDistance:Number(match[2]),raw:line,notes:'引擎网格间隙与相交判断；距离显示四位小数，CLEAR 且显示 0 不等于实际接触。不能代替制造或装配安全验收。'};
}
