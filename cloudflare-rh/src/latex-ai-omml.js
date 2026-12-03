// Bounded OMML structural transcription. Unsupported semantic structures fail closed.
// Typography, style, and page geometry are not preserved.
const M='http://schemas.openxmlformats.org/officeDocument/2006/math';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const kids=n=>Array.from(n.children||[]);
const named=(n,k)=>kids(n).filter(x=>x.namespaceURI===M&&x.localName===k);
const attr=(n,k)=>n?.getAttributeNS(M,k)??null;
const fail=k=>{throw Error('DOCX 含尚不支持的数学结构（'+k+'），请另存 PDF 后视觉识别。')};
const symbols=Object.fromEntries([...('α β γ δ ε ζ η θ ι κ λ μ ν ξ π ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω').split(' ')].map((c,i)=>[c,'\\'+('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega').split(' ')[i]+' ']));
Object.assign(symbols,{'−':'-','×':'\\times ','÷':'\\div ','·':'\\cdot ','∞':'\\infty ','≤':'\\le ','≥':'\\ge ','≠':'\\ne ','≈':'\\approx ','±':'\\pm ','∈':'\\in ','∉':'\\notin ','∂':'\\partial ','∇':'\\nabla ','→':'\\to ','∑':'\\sum ','∏':'\\prod ','∫':'\\int ','∪':'\\cup ','∩':'\\cap ','∅':'\\emptyset ','∀':'\\forall ','∃':'\\exists ','%':'\\%','_':'\\_','{':'\\{','}':'\\}','#':'\\#','&':'\\&','$':'\\$','\\':'\\backslash ','^':'\\hat{}','~':'\\sim ',' ':'\\ '});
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
  if(k==='t'){if(children.length)fail('t');return mathText(n.textContent||'')}
  if(k==='r'){
   for(const x of children){
    if(x.namespaceURI===W&&x.localName==='rPr')continue;
    if(x.namespaceURI===M&&x.localName==='rPr'){
     // Math alphabet and normal-text semantics can affect meaning; don't silently discard.
     if(kids(x).some(p=>p.namespaceURI!==M||!['sty','nor'].includes(p.localName)))fail('rPr');
     if(named(x,'nor').some(p=>!['0','false','off'].includes(attr(p,'val')))||named(x,'sty').some(p=>!['i','p'].includes(attr(p,'val'))))fail('数学字体或普通文本');
     continue;
    }
    if(x.namespaceURI!==M||x.localName!=='t')fail('r/'+x.localName);
   }
   return named(n,'t').map(go).join('');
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
