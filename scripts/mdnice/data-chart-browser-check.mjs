// Real Chromium native SVG chart check, reading actual source from the candidate repository.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const raw=await readFile(process.argv[2],'utf8'),marker='// RHMath native data charts:';
import {browserFixtureSource} from './browser-fixture-source.mjs';
const code=browserFixtureSource(raw,{start:marker});
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.setContent('<style>body{margin:12px}img{max-width:100%;height:auto}</style><img id="chart" alt="图表">');
  await page.addScriptTag({content:code});
  const count=await page.evaluate(async()=>{
   let n=0;const check=v=>{if(!v)throw Error('assertion '+n);n++};
   const pie='rh-pie\ntitle 实验分组\n甲: 3\n乙: 1\n丙: 0',bar='rh-bar\n甲: 0\n乙: 1.25\n丙: 1000000';
   for(const source of [pie,bar]){
    const svg=renderDataChart(source),doc=new DOMParser().parseFromString(svg,'image/svg+xml');
    check(doc.documentElement.localName==='svg'&&!doc.querySelector('parsererror,script,foreignObject'));
    check(doc.querySelector('desc').textContent.includes('乙'));
    const image=document.querySelector('#chart');image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await image.decode();
    check(image.naturalWidth===640&&image.naturalHeight>0);check(image.getBoundingClientRect().width<=innerWidth-23);
   }
   check(renderDataChart(pie).includes('75.0%'));check(renderDataChart('rh-pie\n唯一: 1').includes('<circle'));
   for(const invalid of ['rh-pie\n甲: 0','rh-bar\n甲: -1','rh-bar\n<script>: 2','rh-pie\n甲: 1\n甲: 2','rh-bar\n甲: 1000001','rh-pie\n甲: 1e3']){let rejected=false;try{parseDataChart(invalid)}catch{rejected=true}check(rejected)}
   return n;
  });
  assert.equal(count,16);
  console.log(browser.version(),width,count,'native data chart assertions passed');
  await page.close();
 }
}finally{await browser.close()}
