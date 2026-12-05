import {computeResearchNumerical} from './latex-research-numerical.js';
import {createExternalJob} from './latex-research-external.js';
const numericalOps=new Set(["fem_diffusion_1d","fem_truss_2d","conjugate_gradient","bayesian_normal_mcmc","fft_spectrum","fastq_quality"]);
import {computeResearchApplied} from './latex-research-applied.js';
const appliedOps=new Set(["ndvi_raster","moran_spatial_autocorrelation","gini_lorenz","difference_in_differences","cohen_kappa","cohort_risk_comparison","stress_strain_modulus","weibull_reliability","time_weighted_mean","raster_image_metrics","rna_cpm_normalization","life_cycle_inventory"]);
import {computeResearchScience} from './latex-research-science.js';
const scienceOps=new Set(["heat_equation_1d","wave_equation_1d","poisson_equation_2d","damped_oscillator","welch_psd","cross_correlation","linear_calibration","first_order_kinetics","nernst_potential","ecological_diversity","community_dissimilarity","fasta_audit","dna_motif_scan","geodesic_distance","binary_classifier_metrics","linear_regression_cv","binary_neural_network","ris_bibliography_import"]);
import {computeResearchAdvanced} from './latex-research-advanced.js';
const advancedOps=new Set(["one_sample_ttest","pearson_test","fisher_exact","chi_square_gof","two_way_anova","chemical_stoichiometry"]);
import {computeResearchStatistics} from './latex-research-statistics.js';
const statisticsOps=new Set(["missingness_audit","outlier_screen","impute_numeric","normalize_columns","nonparametric_test","kruskal_wallis","friedman","cronbach_alpha","bland_altman","roc_analysis","knn_classification_cv","ridge_regression","beta_binomial","molar_mass","qpcr_ddct","survival_logrank"]);
import {computeResearchDesign} from './latex-research-design.js';
const designOps=new Set(["sample_size","randomized_blocks","factorial_design","effect_size","meta_analysis","monte_carlo","bibliography_audit","systematic_screening"]);
import {computeResearchExtended} from './latex-research-extended.js';
const extendedOps=new Set(["data_clean","exploratory_plot","multiple_testing","kmeans","logistic_regression","kaplan_meier","signal_spectrum","experimental_integral","solution_dilution","sequence_alignment"]);
import {parseResearchCSV,computeResearch,balanceReaction} from './latex-research-engine.js';
export function executeResearchWorkerMessage(message){
 const id=message?.id;
 try{
  if(!message||typeof message!=='object'||Array.isArray(message)||!Number.isSafeInteger(id)||id<1||Object.keys(message).length!==2||!Object.hasOwn(message,'task'))throw Error('科研任务消息无效。');
  const task=message.task;if(typeof JSON.stringify(task)!=='string'||JSON.stringify(task).length>1100000)throw Error('任务超出预算。');
  const dispatch=task=>task?.op==='balance_reaction'?balanceReaction(task):extendedOps.has(task?.op)?computeResearchExtended(task,parseResearchCSV):designOps.has(task?.op)?computeResearchDesign(task):statisticsOps.has(task?.op)?computeResearchStatistics(task,parseResearchCSV):advancedOps.has(task?.op)?computeResearchAdvanced(task,parseResearchCSV,balanceReaction):scienceOps.has(task?.op)?computeResearchScience(task,parseResearchCSV):appliedOps.has(task?.op)?computeResearchApplied(task):numericalOps.has(task?.op)?computeResearchNumerical(task):task?.op==='external_engine_job'?createExternalJob(task):computeResearch(task);
  const validate=v=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('中间数值溢出或不适定；未输出非有限数值。');if(v&&typeof v==='object')for(const x of Object.values(v))validate(x)};
  let result;
  if(task?.op==="research_pipeline"){
   if(Object.keys(task).length!==2||!Array.isArray(task.tasks)||task.tasks.length<1||task.tasks.length>8)throw Error("流水线须1–8项任务。");
   const steps=[];let previous=null,total=0,failedStep=null;
   for(const [i,raw] of task.tasks.entries()){
    const op=raw?.op;
    try{
     if(!raw||typeof raw!=="object"||Array.isArray(raw)||typeof op!=="string"||op==="research_pipeline")throw Error("不允许嵌套流水线或无效任务。");
     const step={...raw};if(Object.hasOwn(step,"usePreviousCSV")){if(step.usePreviousCSV!==true||Object.hasOwn(step,"csv")||Object.hasOwn(step,"delimiter")||typeof previous?.csv!=="string")throw Error("上一任务无可用 CSV，或重复提供数据。");delete step.usePreviousCSV;step.csv=previous.csv;step.delimiter=",";}
     const r=dispatch(step);validate(r);const bytes=JSON.stringify(r).length;total+=bytes;if(total>2500000)throw Error("流水线累计输出超限。");if(r.kind==="unresolved"||r.kind==="external-job-manifest"){steps.push({index:i+1,op,status:r.kind==="external-job-manifest"?"awaiting-external-execution":"unresolved",result:r});failedStep=i+1;break}
     steps.push({index:i+1,op,status:"completed",result:r});previous=r;
    }catch(e){steps.push({index:i+1,op:typeof op==="string"?op.slice(0,100):"invalid",status:"failed",error:String(e?.message||e).slice(0,300)});failedStep=i+1;break}
   }
   result={kind:"research-pipeline",steps,completedSteps:steps.filter(v=>v.status==="completed").length,failedStep,scope:"依序执行登记算法，首个失败或未解决时停止；仅显式继承上一步 CSV，不运行任意代码；完整输入输出可导出。"};
  }else result=dispatch(task);
  validate(result);if(JSON.stringify(result).length>3000000)throw Error('结果超出显示预算。');return {id,ok:true,result};
 }catch(e){return {id,ok:false,error:String(e?.message||'科研计算失败').slice(0,300)}}
}
if(typeof self!=='undefined'&&typeof document==='undefined')self.onmessage=e=>self.postMessage(executeResearchWorkerMessage(e.data));
