'use strict';
// Local deterministic retrieval. Never generate numerical inputs or automatically execute a task.
function createResearchFinder(){
 const norm=v=>String(v??"").normalize("NFKC").toLowerCase().replace(/[‐‑–—−]/g,"-").replace(/[_-]+/g," ").replace(/\s+/g," ").trim();
 const terms={
  "scipy_meta_paule_mandel":["meta分析","荟萃分析","随机效应","meta analysis","paule mandel"],
  "numpy_bland_altman":["一致性","测量一致性","bland altman"],
  "numpy_deming_regression":["测量误差","deming","误差变量回归"],
  "numpy_fdr_bh":["多重检验","假发现率","fdr","benjamini hochberg"],
  "scipy_fisher_exact_2x2":["列联表","精确检验","fisher exact"],
  "numpy_shannon_diversity":["生物多样性","物种多样性","shannon","simpson"],
  "numpy_multiclass_metrics":["混淆矩阵","多分类","macro f1","classification metrics"],
  "numpy_thin_film_reflectance":["薄膜","反射率","thin film","reflectance"],
  "scipy_signal_cross_correlation":["互相关","时延","cross correlation"],
  "numpy_plane_stress":["主应力","平面应力","von mises"],
  "scipy_zero_phase_filter":["去噪","低通滤波","零相位","butterworth","low pass"],
  "scipy_welch":["功率谱","功率谱密度","psd","welch","power spectral density"],
  "scipy_lomb_scargle":["不等间隔","非均匀采样","lomb scargle","periodogram"],
  "scipy_asls_baseline":["基线校正","基线漂移","asls","baseline correction"],
  "scipy_xrd_peaks":["衍射峰","xrd","峰识别","diffraction peaks"],
  "numpy_williamson_hall":["晶粒尺寸","微应变","williamson hall"],
  "numpy_hall_petch":["晶粒强化","hall petch","屈服强度"],
  "scipy_nnls_unmix":["非负解混","光谱解混","nnls","spectral unmixing"],
  "numpy_wiener_deconvolution":["反卷积","维纳","wiener","deconvolution"],
  "scipy_periodic_heat_2d":["热扩散","热传导","temperature field","heat diffusion"],
  "scipy_structural_transient":["瞬态响应","结构动力学","transient response"],
  "scipy_modal_analysis":["模态分析","固有频率","modal analysis"],
  "numpy_kalman_1d":["卡尔曼","状态估计","kalman","state estimation"],
  "scipy_cantilever_beam":["悬臂梁","cantilever"],
  "numpy_cantilever_beam":["悬臂梁","梁挠度","cantilever"],
  "numpy_compositional_clr":["组成数据","中心对数比","clr","微生物组","compositional"],
  "torch_device_pca":["主成分","降维","pca","principal component"],
  "sklearn_singlecell_pca":["单细胞","single cell","主成分","降维"],
  "scipy_hardy_weinberg":["哈代温伯格","遗传平衡","hardy weinberg","hwe"],
  "numpy_heterozygosity_fst":["群体分化","杂合度","fst","heterozygosity"],
  "scipy_sir_model":["流行病","sir","传播模型","epidemic"],
  "scipy_kaplan_meier":["生存曲线","生存分析","kaplan meier","survival"],
  "statsmodels_cox":["风险比","比例风险","cox","hazard"],
  "scipy_auc_bootstrap":["auc","roc","区分度","bootstrap"],
  "scipy_exact_binomial_interval":["二项比例","精确区间","clopper pearson","binomial"],
  "numpy_panel_fixed_effects":["双向固定效应","面板回归","fixed effects","panel data"],
  "statsmodels_panel_did":["双重差分","政策评估","difference in differences","did"],
  "statsmodels_ipw_ate":["逆概率加权","因果效应","ipw","causal inference"],
  "scipy_gumbel_return":["重现期","重现水平","极值","gumbel","return level"],
  "scipy_mann_kendall":["趋势检验","气候趋势","mann kendall","theil sen"],
  "scipy_ordinary_kriging":["克里金","空间插值","kriging"],
  "pyproj_raster_resample":["栅格重采样","坐标变换","重投影","reprojection"],
  "rasterio_polygon_mask":["多边形掩膜","栅格化","polygon mask"],
  "scipy_raster_zonal":["分区统计","zonal statistics"],
  "numpy_seismic_convolution":["地震反射","地震合成","seismic convolution"],
  "numpy_leslie_projection":["种群投影","年龄结构","leslie","population projection"],
  "scipy_theis_drawdown":["地下水","降深","theis","groundwater"],
  "numpy_randles_impedance":["电化学阻抗","奈奎斯特","randles","impedance"],
  "scipy_acid_titration":["酸碱滴定","弱酸滴定","titration","ph curve"],
  "numpy_arrhenius_fit":["活化能","反应动力学","arrhenius","activation energy"],
  "rdkit_conformer":["分子构象","conformer","molecular geometry"],
  "mdtraj_rmsd":["分子轨迹","rmsd","molecular dynamics"],
  "numpy_ab_photometry":["星等","测光","ab magnitude","photometry"],
  "numpy_planck_radiance":["黑体辐射","普朗克","planck","blackbody"],
  "scipy_kepler_elliptic":["开普勒","椭圆轨道","kepler","elliptic orbit"],
  "signal-spectrum":["去噪","功率谱","低通滤波","welch","psd","denoise"],
  "xrd-baseline":["基线校正","衍射峰","xrd","baseline","peak"],
  "gis-zonal":["栅格重采样","多边形掩膜","分区统计","zonal","gis"],
  "microbiome-clr-pca":["微生物组","中心对数比","组成数据","主成分","clr","pca"],
  "inverse-spectrum":["反卷积","频谱","wiener","welch","deconvolution","spectrum"],
  "climate-extremes":["极值","重现期","趋势检验","gumbel","mann kendall"],
  "population-genetics":["群体遗传","遗传平衡","群体分化","hwe","fst"],
  "control-sensitivity":["卡尔曼","过程噪声","敏感性","kalman"],
  "epidemiology-scenarios":["sir","传播率","流行病","情景比较"],
  "panel-sensitivity":["面板","固定效应","敏感性","panel","fixed effects"]
 };
 function contains(q,t){return /[\u3400-\u9fff]/.test(t)?q.includes(t):(" "+q.replace(/[^a-z0-9]+/g," ")+" ").includes(" "+t.replace(/[^a-z0-9]+/g," ")+" ")}
 function find(query,catalog,disciplines,recipes=[]){
  const raw=String(query??"");if(raw.length>500)throw Error("科研问题最多500字符");const q=norm(raw);if(q.length<2)return [];
  const items=[...catalog.map(p=>({type:"operation",id:p.job.operation,title:p.title,category:disciplines[p.job.operation]||"",engine:p.job.engine,parameters:Object.keys(p.job.parameters)})),...recipes.map(r=>({type:"recipe",id:r.id,title:r.title,category:"完整科研工作流",steps:r.project.jobs.length,scope:r.scope}))];
  const ranked=[];
  for(const a of items){
   const id=norm(a.id),title=norm(a.title),category=norm(a.category);
   const aliases=[...new Set([...(terms[a.id]||[]).map(norm),...title.split(/[：:、，,\/（）()·]+/).map(norm),...id.split(" ").filter(s=>s.length>=4&&!["numpy","scipy","torch","statsmodels","sklearn","device"].includes(s))])].filter(t=>t.length>=2&&!["分析","计算","模型","方法","科学","研究","数据","专业","拟合","模拟","回归","统计","工程"].includes(t));
   const matches=aliases.filter(t=>contains(q,t));let score=matches.reduce((n,t)=>n+Math.min(20,5+t.length),0);
   if(q===id)score+=1000;if(q===title)score+=500;
   if(q===category&&category)score+=30;
   if(matches.length>=2&&a.type==="recipe")score+=15;
   if(!score)continue;
   ranked.push({...a,score,matches:matches.slice(0,5)});
  }
  return ranked.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,8).map(({score,...a})=>a);
 }
 function mount(host,{catalog,disciplines,recipes,onSelect}){
  const d=host.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n};
  const label=el("label","描述科研问题（中英文方法、学科或实验目标）"),input=el("input"),go=el("button","查找科研方法"),out=el("div");
  input.type="search";input.maxLength=500;input.placeholder="例如：低通去噪后计算功率谱";input.setAttribute("aria-label","科研问题");go.type="button";out.setAttribute("aria-live","polite");label.append(input);host.append(label,go,out);
  const run=()=>{out.replaceChildren();try{const hits=find(input.value,catalog,disciplines,recipes);if(!hits.length){out.append(el("p","未找到明确匹配。请补充方法名称、学科或数据类型。未生成计算参数。"));return}
   out.append(el("p","以下为本地关键词推荐，并非模型推理或实际计算。选择后核验示例参数、数据与适用条件。"));
   for(const h of hits){const row=el("div"),b=el("button",h.title),p=el("small",h.type==="recipe"?h.steps+" 项 · "+h.scope:h.category+" · "+h.engine+" · 参数："+h.parameters.join("、"));b.type="button";b.onclick=()=>onSelect(h);row.append(b,p);out.append(row)}
  }catch(e){out.append(el("p",e.message))}};
  go.onclick=run;input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();run()}});
 }
 return Object.freeze({find,mount});
}
Object.defineProperty(globalThis,"RHMathResearchFinder",{value:createResearchFinder(),writable:false,configurable:false});
