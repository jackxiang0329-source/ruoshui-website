// Keep MathJax configuration out of inline script; no API credentials or user data.
window.MathJax={tex:{inlineMath:[['$','$'],['\\(','\\)']],displayMath:[['$$','$$'],['\\[','\\]']]},svg:{fontCache:'global'},options:{skipHtmlTags:['script','style','textarea','pre']}};
document.addEventListener('error',event=>{
 if(event.target?.id==='exam-mathjax'){
  const show=()=>{const warning=document.getElementById('math-warning');if(warning)warning.hidden=false;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show();
 }
},true);
