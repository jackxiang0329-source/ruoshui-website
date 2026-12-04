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
  const result=task?.op==='balance_reaction'?balanceReaction(task):extendedOps.has(task?.op)?computeResearchExtended(task,parseResearchCSV):designOps.has(task?.op)?computeResearchDesign(task):statisticsOps.has(task?.op)?computeResearchStatistics(task,parseResearchCSV):advancedOps.has(task?.op)?computeResearchAdvanced(task,parseResearchCSV,balanceReaction):scienceOps.has(task?.op)?computeResearchScience(task,parseResearchCSV):computeResearch(task);
  const validate=v=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('中间数值溢出或不适定；未输出非有限数值。');if(v&&typeof v==='object')for(const x of Object.values(v))validate(x)};
  validate(result);if(JSON.stringify(result).length>3000000)throw Error('结果超出显示预算。');return {id,ok:true,result};
 }catch(e){return {id,ok:false,error:String(e?.message||'科研计算失败').slice(0,300)}}
}
if(typeof self!=='undefined'&&typeof document==='undefined')self.onmessage=e=>self.postMessage(executeResearchWorkerMessage(e.data));
