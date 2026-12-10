import {parseNativeStatus,nativeReviewBrief,STATUS_LIMIT} from './gameanything-status.mjs';
const $=id=>document.getElementById(id),file=$('gaStatusFile'),result=$('gaStatusResult'),message=$('gaStatusMessage'),doc=document;
let epoch=0;
function text(parent,tag,content){const e=doc.createElement(tag);e.textContent=content;parent.append(e);return e}
const labels={id:'编号',text:'内容',state:'状态',since:'版本',verified_by:'报告核验者',evidence:'自报证据',severity:'严重性',plan:'计划',item:'需求',what:'回归内容',broke_in:'发生版本',cause:'原因',fixed_in:'修复版本',last_build:'最近复查版本',last_result:'复查结果',at:'时间',by:'复查者',event:'事件'};
const sections={items:'需求验收',known_issues:'已知问题',regressions:'回归',recheck:'每轮复查',open_feedback:'用户反馈',decisions:'已记录决定'};
file.onchange=()=>{epoch++;result.replaceChildren();message.textContent='文件已变更，请重新导入。'};
$('gaStatusLoad').onclick=async()=>{const ticket=++epoch;result.replaceChildren();try{const f=file.files?.[0];if(!f||!f.size||f.size>STATUS_LIMIT)throw Error('请选择256 KiB以内的状态 JSON');const s=parseNativeStatus(await f.text());if(ticket!==epoch)return;
 text(result,'h2','上游自报状态 · '+(s.build||'未指定版本'));
 text(result,'p','更新时间：'+(s.updated||'未知')+'；不代表本次实时运行。');
 text(result,'p','已报告完成 '+s.counts.done+' / '+s.groups.items.length+'，部分 '+s.counts.partial+'，待做 '+s.counts.todo+'，损坏 '+s.counts.broken+'，回归 '+s.counts.regressed+'，未知 '+s.counts.unknown+'。');
 text(result,'p','未关闭回归 '+s.regressions+'；未通过或未复查 '+s.rechecks+'；待处理反馈 '+s.pending+'。');
 text(result,'h3','验收提示（不判定发布通过）');
 for(const flag of s.flags.length?s.flags:['未发现上述结构性警告；仍须核对实际构建及试玩证据。'])text(result,'p',flag);
 for(const problem of s.problems)text(result,'p','诊断：'+problem);
 for(const [key,rows] of Object.entries(s.groups)){const d=doc.createElement('details');text(d,'summary',sections[key]+'（'+rows.length+'）');for(const row of rows){const item=text(d,'div','');for(const [k,v] of Object.entries(row))if(v)text(item,'p',(labels[k]||k)+'：'+v)}result.append(d)}
 $('gaReviewBuild').value=s.build;message.textContent='已在本机解析；没有上传、没有连接官方 CLI，也没有验证外部证据。';
 }catch(e){if(ticket===epoch)message.textContent='导入失败：'+String(e.message||'错误').slice(0,200)}};
$('gaReviewSave').onclick=()=>{try{const value=nativeReviewBrief({build:$('gaReviewBuild').value,decision:$('gaReviewDecision').value,feedback:$('gaReviewText').value});const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));const a=doc.createElement('a');a.href=url;a.download='gameanything-playtest-feedback.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message.textContent='已发起反馈下载；尚未提交给本机 agent。'}catch(e){message.textContent=e.message}};
