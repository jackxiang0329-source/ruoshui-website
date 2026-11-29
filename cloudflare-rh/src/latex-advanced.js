// Only open a user-supplied URL. No project or credentials are sent.
export function advancedUrl(raw,origin){
 const u=new URL(String(raw).trim());
 const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if(!(u.protocol==='https:'||(local&&u.protocol==='http:'))||u.username||u.password||u.search||u.hash)throw Error('请输入 HTTPS 地址或本机 localhost HTTP 地址，不要附带令牌。');
 if(u.origin===origin)throw Error('高级编译器须使用独立域名或端口，避免与主站存储和 Service Worker 冲突。');
 if(!['/texlyre/','/texlyre/rhmath-quick/','/','/texlyre','/texlyre/rhmath-quick'].includes(u.pathname))throw Error('请输入独立部署根地址或 /texlyre/rhmath-quick/。');
 u.pathname='/texlyre/rhmath-quick/';return u.href;
}
export function bindAdvanced({url,open,status}){
 const key='rhmath.latex.advanced.url';
 try{url.value=localStorage.getItem(key)||''}catch{}
 open.onclick=()=>{try{
  const href=advancedUrl(url.value,location.origin);
  try{localStorage.setItem(key,href)}catch{}
  const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.click();
  status.textContent='已请求打开独立编译器。请确认服务可用并手动导入 ZIP。';
 }catch(e){status.textContent=e.message}};
}
