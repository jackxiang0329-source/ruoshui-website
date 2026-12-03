// Bounded OMML structural transcription. Unsupported semantic structures fail closed.
// Typography, style, and page geometry are not preserved.
const M='http://schemas.openxmlformats.org/officeDocument/2006/math';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const kids=n=>Array.from(n.children||[]);
const named=(n,k)=>kids(n).filter(x=>x.namespaceURI===M&&x.localName===k);
const attr=(n,k)=>n?.getAttributeNS(M,k)??null;
const fail=k=>{throw Error('DOCX 含尚不支持的数学结构（'+k+'），请另存 PDF 后视觉识别。')};
const symbols=Object.fromEntries([...('α β γ δ ε ζ η θ ι κ λ μ ν ξ π ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω').split(' ')].map((c,i)=>[c,'\\'+('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega').split(' ')[i]+' ']));
Object.assign(symbols,{'−':'-','×':'\\times ','÷':'\\div ','·':'\\cdot ','∞':'\\infty ','≤':'\\le ','≥':'\\ge ','≠':'\\ne ','≈':'\\approx ','±':'\\pm ','∈':'\\in ','∉':'\\notin ','∂':'\\partial ','∇':'\\nabla ','→':'\\to ','∑':'\\sum ','∏':'\\prod ','∫':'\\int ','∪':'\\cup ','∩':'\\cap ','∅':'\\emptyset ','∀':'\\forall ','∃':'\\exists ','%':'\\%','_':'\\_','{':'\\{','}':'\\}','#':'\\#','&':'\\&','$':'\\$','\\':'\\backslash ','~':'\\sim ',' ':'\\ '});
function mathText(s){
 let out='';
 for(const c of s){
  if(Object.hasOwn(symbols,c))out+=symbols[c];
  else if(/^[A-Za-z0-9+\-*/=<>()[\].,:;!?|'"]$/.test(c))out+=c;
  else fail('未映射字符 U+'+c.codePointAt(0).toString(16).toUpperCase());
 }
 return out;
}
export function ommlToLatex(root){
 let visited=0;
 function walk(n,depth=0){
  if(++visited>2000||depth>40)fail('公式规模');
  if(n.namespaceURI!==M)fail(n.localName);
  const k=n.localName,children=kids(n),go=x=>walk(x,depth+1);
  const check=(allowed,props=[])=>{
   for(const x of children)if(x.namespaceURI!==M||!allowed.includes(x.localName)&&!props.includes(x.localName))fail(k+'/'+x.localName);
  };
  const get=(name,optional=false)=>{
   const matches=named(n,name);if(matches.length!==1&&!(optional&&!matches.length))fail(k+'/'+name);
   return matches[0]?go(matches[0]):'';
  };
  const prop=(name,allowed)=>{
   const p=named(n,name);if(p.length>1)fail(name);
   if(p[0])for(const x of kids(p[0]))if(x.namespaceURI!==M||!allowed.includes(x.localName))fail(name+'/'+x.localName);
   return p[0];
  };
  const pv=(p,key)=>{const a=p?named(p,key):[];if(a.length>1)fail(key);return a[0]?attr(a[0],'val'):null};
  const flag=(p,key)=>{
   const a=p?named(p,key):[];if(a.length>1)fail(key);if(!a.length)return false;
   const v=attr(a[0],'val');if(v===null||['1','true','on'].includes(v))return true;
   if(['0','false','off'].includes(v))return false;fail(key);
  };
  if(k==='t'){if(children.length)fail('t');return mathText(n.textContent||'')}
  if(k==='r'){
   let upright=false;
   for(const x of children){
    if(x.namespaceURI===W&&x.localName==='rPr')continue;
    if(x.namespaceURI===M&&x.localName==='rPr'){
     // Math alphabet and normal-text semantics can affect meaning; don't silently discard.
     if(kids(x).some(p=>p.namespaceURI!==M||!['sty','nor'].includes(p.localName)))fail('rPr');
     if(named(x,'nor').some(p=>!['0','false','off'].includes(attr(p,'val')))||named(x,'sty').some(p=>!['i','p'].includes(attr(p,'val'))))fail('数学字体或普通文本');
     upright=named(x,'sty').some(p=>attr(p,'val')==='p');
     continue;
    }
    if(x.namespaceURI!==M||x.localName!=='t')fail('r/'+x.localName);
   }
   const value=named(n,'t').map(go).join('');return upright?'\\mathrm{'+value+'}':value;
  }
  if(['oMath','e','num','den','sub','sup','deg','fName','lim'].includes(k)){
   return children.map(x=>{if(x.namespaceURI===M&&x.localName==='argPr'){if(kids(x).some(p=>p.localName!=='argSz'))fail('argPr');return ''}return go(x)}).join('');
  }
  if(k==='f'){
   check(['num','den'],['fPr']);const p=prop('fPr',['type','ctrlPr']),type=pv(p,'type');
   if(type!==null&&type!=='bar')fail('非横线分式 '+type);
   return '\\frac{'+get('num')+'}{'+get('den')+'}';
  }
  if(['sSup','sSub','sSubSup'].includes(k)){
   const sub=k!=='sSup',sup=k!=='sSub';check(['e',...(sub?['sub']:[]),...(sup?['sup']:[])],[k+'Pr']);prop(k+'Pr',['ctrlPr','alnScr']);
   return '{'+get('e')+'}'+(sub?'_{'+get('sub')+'}':'')+(sup?'^{'+get('sup')+'}':'');
  }
  if(k==='rad'){
   check(['deg','e'],['radPr']);const p=prop('radPr',['degHide','ctrlPr']),hidden=pv(p,'degHide'),degree=get('deg',true);
   if(hidden!==null&&!['1','true','on','0','false','off'].includes(hidden))fail('degHide');
   if(['1','true','on'].includes(hidden)&&degree.trim())fail('隐藏的根指数');
   return '\\sqrt'+(degree.trim()?'[{'+degree+'}]':'')+'{'+get('e')+'}';
  }
  if(k==='d'){
   check(['e'],['dPr']);const p=prop('dPr',['begChr','endChr','sepChr','grow','shp','ctrlPr']);
   const delimiters={'(':'(',')':')','[':'[',']':']','{':'\\{','}':'\\}','|':'|','‖':'\\Vert ','⟨':'\\langle ','⟩':'\\rangle ','':''};
   const l=pv(p,'begChr')??'(',r=pv(p,'endChr')??')',sep=pv(p,'sepChr')??'|';
   if(!Object.hasOwn(delimiters,l)||!Object.hasOwn(delimiters,r)||!Object.hasOwn(delimiters,sep))fail('定界符');
   const args=named(n,'e');if(!args.length)fail('d/e');
   const body=args.map(go).join(sep?'\\middle'+delimiters[sep]:'');
   return '\\left'+(delimiters[l]||'.')+' '+body+'\\right'+(delimiters[r]||'.')+' ';
  }
  if(k==='nary'){
   check(['sub','sup','e'],['naryPr']);const p=prop('naryPr',['chr','limLoc','grow','subHide','supHide','ctrlPr']);
   // Only explicit operators are accepted; never infer a missing operator.
   const ops={'∫':'\\int','∬':'\\iint','∭':'\\iiint','∮':'\\oint','∑':'\\sum','∏':'\\prod','∐':'\\coprod','⋃':'\\bigcup','⋂':'\\bigcap','⋁':'\\bigvee','⋀':'\\bigwedge'};
   const chr=pv(p,'chr'),loc=pv(p,'limLoc');
   if(!Object.hasOwn(ops,chr)||loc!==null&&!['subSup','undOvr'].includes(loc))fail('nary 运算符或上下限位置');
   const lower=get('sub'),upper=get('sup'),body=get('e');
   if(flag(p,'subHide')&&lower.trim()||flag(p,'supHide')&&upper.trim())fail('隐藏的非空上下限');
   if(!body.trim())fail('空运算主体');
   return ops[chr]+(loc==='subSup'?'\\nolimits':loc==='undOvr'?'\\limits':'')+(lower.trim()?'_{'+lower+'}':'')+(upper.trim()?'^{'+upper+'}':'')+' { '+body+' }';
  }
  if(k==='limLow'||k==='limUpp'){
   check(['e','lim'],[k+'Pr']);prop(k+'Pr',['ctrlPr']);const base=get('e'),lim=get('lim');
   if(!base.trim()||!lim.trim())fail('空极限结构');
   const op=base==='lim'||base==='\\mathrm{lim}'?'\\lim':base==='limsup'||base==='\\mathrm{limsup}'?'\\limsup':base==='liminf'||base==='\\mathrm{liminf}'?'\\liminf':null;
   return k==='limLow'?(op?op+'_{'+lim+'}':'\\underset{'+lim+'}{'+base+'}'):'\\overset{'+lim+'}{'+base+'}';
  }
  if(k==='func'){
   check(['fName','e'],['funcPr']);prop('funcPr',['ctrlPr']);const name=get('fName'),body=get('e');
   const plain=/^\\mathrm\{([A-Za-z]+)\}$/.exec(name)?.[1]??name;
   const known=['sin','cos','tan','cot','sec','csc','sinh','cosh','tanh','arcsin','arccos','arctan','ln','log','exp','lim','max','min','sup','inf','det','gcd'];
   if(!body.trim()||!name.trim())fail('空函数');
   // Preserve the actual delimiters of the argument, do not invent parentheses.
   return (known.includes(plain)?'\\'+plain:name)+' { '+body+' }';
  }
  if(k==='eqArr'){
   check(['e'],['eqArrPr']);prop('eqArrPr',['baseJc','maxDist','objDist','rSp','rSpRule','ctrlPr']);
   const rows=named(n,'e');if(!rows.length||rows.length>64)fail('方程组行数');
   // Alignment markers occur inside rows; do not reinterpret nested ampersands.
   const lines=rows.map(row=>{
    const direct=kids(row),chunks=[];let markers=0;
    for(const child of direct){
     if(child.namespaceURI===M&&child.localName==='r'){
      const v=go(child);
      const n=(v.match(/\\&/g)||[]).length;
      if(n&&v.includes('\\mathrm{'))fail('正体对齐标记');
      markers+=n;chunks.push(v.replace(/\\&/g,' & '));
     }else{
      const v=go(child);if(v.includes('\\&'))fail('嵌套对齐标记');chunks.push(v);
     }
    }
    if(markers>1)fail('多列公式对齐');
    const line=chunks.join('');if(!line.trim())fail('空方程行');
    return {line,markers};
   });
   if(lines.some(r=>r.markers!==lines[0].markers))fail('不一致的方程对齐');
   return '\\begin{'+(lines[0].markers?'aligned':'gathered')+'}'+lines.map(r=>r.line).join(' \\\\ ')+'\\end{'+(lines[0].markers?'aligned':'gathered')+'}';
  }
  if(k==='acc'){
   check(['e'],['accPr']);const p=prop('accPr',['chr','ctrlPr']);
   const accents={'̂':'\\hat','̌':'\\check','̃':'\\tilde','̄':'\\bar','̇':'\\dot','̈':'\\ddot','⃗':'\\vec','⃛':'\\dddot'};
   const chr=pv(p,'chr');if(!Object.hasOwn(accents,chr))fail('未知重音符号');
   return accents[chr]+'{'+get('e')+'}';
  }
  if(k==='m'){
   check(['mr'],['mPr']);prop('mPr',['ctrlPr','baseJc','plcHide','rSp','rSpRule','cGp','cGpRule','cSp','mcs']);
   const rows=named(n,'mr');if(!rows.length||rows.length>20)fail('矩阵行数');
   let width=null;
   const content=rows.map(row=>{
    const cols=named(row,'e');if(!cols.length||cols.length>20||kids(row).length!==cols.length||width!==null&&width!==cols.length)fail('矩阵列数');
    width=cols.length;return cols.map(go).join(' & ');
   }).join(' \\\\ ');
   return '\\begin{matrix}'+content+'\\end{matrix}';
  }
  fail(k);
 }
 if(root?.localName!=='oMath')fail('oMath');
 const result=walk(root);if(!result.trim()||result.length>16000)fail('公式为空或过长');
 return result;
}
export function extractWordMathParagraphs(doc){
 const paragraphs=Array.from(doc.getElementsByTagNameNS(W,'p')),allMath=Array.from(doc.getElementsByTagNameNS(M,'oMath'));
 if(paragraphs.length>10000||allMath.length>500)fail('正文或公式数量');
 const seen=new Set();let count=0;
 function read(n,depth=0){
  if(++count>100000||depth>64)fail('正文结构');
  if(n.namespaceURI===M){
   if(n.localName==='oMath'){seen.add(n);return '\\('+ommlToLatex(n)+'\\)'}
   if(n.localName==='oMathPara'){
    if(kids(n).some(x=>x.namespaceURI!==M||!['oMath','oMathParaPr'].includes(x.localName)))fail('oMathPara');
    return '\n'+named(n,'oMath').map(x=>{seen.add(x);return '\\['+ommlToLatex(x)+'\\]'}).join('\n')+'\n';
   }
   fail(n.localName);
  }
  if(n.namespaceURI===W){
   if(n.localName==='t')return n.textContent;
   if(['tab','br','cr'].includes(n.localName))return n.localName==='tab'?'\t':'\n';
   if(['pPr','rPr'].includes(n.localName))return '';
   if(['del','moveFrom','ins','moveTo','fldSimple','instrText','fldChar','sym','noBreakHyphen','softHyphen'].includes(n.localName))fail('修订、域或特殊字符 '+n.localName);
   if(!['p','r','hyperlink','smartTag','sdt','sdtContent','customXml'].includes(n.localName)){
    if(kids(n).length)fail(n.localName);return '';
   }
  }else if(kids(n).length)fail(n.localName);
  return kids(n).map(x=>read(x,depth+1)).join('');
 }
 const lines=paragraphs.map(p=>read(p));
 if(seen.size!==allMath.length||allMath.some(n=>!seen.has(n)))fail('未覆盖全部公式');
 return {paragraphs:lines,formulaCount:seen.size};
}
