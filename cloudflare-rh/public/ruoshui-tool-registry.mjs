// Registry projects metadata only. No execution, file inputs, credentials or model requests.
import {ALL_TOOLS,TOOL_CATEGORY_LABELS} from './toolbox/toolbox-catalog.js';
import {toolboxSearchEntries} from './toolbox/toolbox-navigation.js';
const routes=[
 ['math','RHMath 数学计算','数学','/latex.html#rhMathConsole','符号 数值 微积分 方程 矩阵','browser'],
 ['open-math','开放数学与 Lean','数学','/open-math.html','猜想 证明 形式化 数论','mixed'],
 ['research','科研计算','科研','/research-compute.html#rhResearchConsole','科学计算 物理 化学 统计 实验','mixed'],
 ['projects','科研项目中心','科研','/research-projects.html','项目 文件 备份','browser'],
 ['review','文献综述','科研','/research-review.html','参考文献 BibTeX 证据','browser'],
 ['measurement','科研测量','科研','/research-measurement.html','量纲 不确定度','browser'],
 ['publication','LaTeX 与 Office 专业出版','文档','/latex.html#rhPublication','PDF Word Excel PPT Elegant 讲义','mixed'],
 ['latex','LaTeX 编辑与编译','文档','/latex.html#rhEditor','TeX XeLaTeX 公式 编译','mixed'],
 ['exam','学科题库','教育','/exam/','试题 练习 数学 物理 化学','mixed'],
 ['exam-ai','AI 智能组卷','教育','/exam-ai/','考试 试卷 解析 模型','service'],
 ['exam-live','在线练习','教育','/exam-live/','练习 试题','mixed'],
 ['media','本地媒体处理','媒体','/toolbox/media-local.html','音频 视频 转换','browser'],
 ['mdnice','Markdown Nice 排版','文档','/toolbox/mdnice.html','Markdown 主题 富文本 公式 SVG PNG','mixed'],
 ['media-download','授权视频与音频下载','媒体','/toolbox/media.html','Cobalt 公开授权链接 视频 音频 批量下载','service'],
 ['subtitles','字幕工作台','媒体','/toolbox/media-subtitles.html','字幕 SRT VTT 时间轴','browser'],
 ['network','网络诊断中心','网络','/network-lab.html','IP DNS WebRTC 测速','mixed'],
 ['pdf-collector','PDF 智能采集','采集','/pdf-collector/','下载 资料 归档','desktop'],
 ['directory','综合科研目录','科研','/research-hub.html','专业算法 学科 工作流','browser'],
 ['toolbox','通用工具箱','通用','/toolbox/','图片 PDF 文本 开发 数据','mixed'],
 ['gameanything','GameAnything 游戏创作','创作','/gameanything.html','游戏 教育 创作 任务书','mixed'],
 ['disk-time-machine','磁盘时光机（Windows 预览版）','通用','/disk-time-machine/','磁盘 容量 历史 扫描','desktop'],
 ['public-catalog','公开学科目录','教育','/public-catalog.html','数学 物理 化学 已发布目录','browser'],
 ['short-links','弱水短链接','通用','/toolbox/short-links.html','长链 短链 网址还原 二维码 CSV 访问统计 密码保护','service'],
 ['short-links-review','短链接安全审核','通用','/toolbox/short-links-review.html','举报 封禁 审核 域名','service'],
 ['account','用户中心','个人空间','/account-center.html','会话 登录 账户','service']
];
const modeLabels={browser:'浏览器工具入口',mixed:'部分功能需额外配置',desktop:'需本机程序',service:'需站点服务或授权'};
export function validRegistryHref(href){
 if(typeof href!=='string'||!href.startsWith('/')||href.startsWith('//')||/[\\\x00-\x20\x7f]/.test(href))return false;
 try{const u=new URL(href,'https://registry.invalid');return u.origin==='https://registry.invalid'&&!u.username&&!u.password}catch{return false}
}
export function registryEntries(){
 const base=routes.map(([id,name,category,href,keywords,mode])=>({id,name,category,href,keywords,mode,description:modeLabels[mode],availability:'入口已登记，运行状态需独立核验'}));
 const toolEntries=toolboxSearchEntries(ALL_TOOLS,TOOL_CATEGORY_LABELS).map((t,i)=>({
  id:'tool-'+ALL_TOOLS[i].id,name:t.name,category:TOOL_CATEGORY_LABELS[ALL_TOOLS[i].category],href:t.href,
  keywords:ALL_TOOLS[i].id+' '+t.context,mode:ALL_TOOLS[i].private?'service':'browser',description:t.description,availability:'入口已登记，运行状态需独立核验'
 }));
 const all=[...base,...toolEntries],ids=new Set(),hrefs=new Set();
 for(const row of all){if(!/^[a-z0-9][a-z0-9-]{0,90}$/.test(row.id)||!validRegistryHref(row.href)||ids.has(row.id)||hrefs.has(row.href))throw Error('注册中心重复或非法入口');ids.add(row.id);hrefs.add(row.href)}
 return all;
}
export function registrySearchEntries(rows=registryEntries()){
 return rows.map(r=>({href:r.href,name:r.name,context:[r.category,r.keywords,r.description].join(' · ')}));
}
