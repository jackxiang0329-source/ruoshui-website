# RHMath 综合科研工作台 · research-3.8.0

本模块为浏览器本机 Worker 执行的科研计算工具集。它与专业数学计算引擎并列，不以 Office 文档作为核心交付。科研输入默认在本机处理，不要求模型 API；本地计算不意味着结论自动正确，也不代表已覆盖所有学科的专业软件。

- 当前科研工具目录：**90 项本地科研计算入口 + 1 项外部任务入口（120 种外部科研算法）**
- 数学计算入口：沿用既有 RHMath 专业数学引擎
- 数据导入：CSV / TSV，单文件最多 1 MB；表头唯一，最多 10,000 行、64 列
- 结果输出：摘要、完整 JSON、适用范围、可用科研图表与 SVG 导出
- 研究记录：输入、结果、引擎版本、时间、SHA-256 指纹；恢复记录时校验后恢复输入，必须重新计算

## 科研工具目录

### 数据分析

- **描述统计**（`describe`）
- **Pearson / Spearman 相关**（`correlation`）
- **数据清洗与选列**（`data_clean`）

### 数据建模

- **多元线性回归 OLS**（`regression`）
- **主成分分析 PCA**（`pca`）
- **Ridge 岭回归**（`ridge_regression`）

### 实验统计

- **Welch / 配对 t 检验**（`ttest`）
- **单因素方差分析**（`anova`）
- **卡方独立性检验**（`chi_square`）
- **Bootstrap 均值置信区间**（`bootstrap_mean`）
- **多重检验校正 BH / Holm**（`multiple_testing`）
- **Cohen d / Hedges g 效应量**（`effect_size`）
- **单样本 t 检验与置信区间**（`one_sample_ttest`）
- **Fisher 2×2 精确检验**（`fisher_exact`）
- **卡方拟合优度检验**（`chi_square_gof`）
- **双因素均衡 ANOVA 与交互效应**（`two_way_anova`）

### 时间序列

- **移动平均与自相关**（`time_series`）

### 物理与工程

- **测量不确定度传播**（`measurement_uncertainty`）
- **科学单位换算**（`unit_conversion`）
- **实验信号单边频谱**（`signal_spectrum`）
- **实验曲线数值积分**（`experimental_integral`）
- **Monte Carlo 不确定度模拟**（`monte_carlo`）

### 生物信息

- **DNA 序列、GC 与翻译**（`dna_sequence`）
- **DNA 全局序列比对**（`sequence_alignment`）
- **qPCR ΔΔCt 相对表达量**（`qpcr_ddct`）

### 化学

- **化学方程式精确配平**（`balance_reaction`）
- **溶液稀释守恒计算**（`solution_dilution`）
- **化学式摩尔质量**（`molar_mass`）
- **限量试剂与理论产率摩尔计算**（`chemical_stoichiometry`）

### 科研图表

- **散点图 / 直方图**（`exploratory_plot`）

### 机器学习

- **K-means 聚类**（`kmeans`）
- **二元 Logistic 回归**（`logistic_regression`）

### 生存分析

- **Kaplan–Meier 生存曲线**（`kaplan_meier`）
- **两组 Log-rank 生存比较**（`survival_logrank`）

### 实验设计

- **双样本均值样本量与功效**（`sample_size`）
- **平衡区组随机分配**（`randomized_blocks`）
- **两水平全因子实验设计**（`factorial_design`）

### 证据综合

- **固定 / 随机效应 Meta 分析**（`meta_analysis`）
- **系统综述筛选与排除原因台账**（`systematic_screening`）

### 文献管理

- **文献元数据与 DOI 去重审计**（`bibliography_audit`）

### 数据质量

- **缺失数据模式审计**（`missingness_audit`）
- **异常值筛查 IQR / MAD / Z-score**（`outlier_screen`）
- **数值缺失值插补**（`impute_numeric`）

### 数据预处理

- **Z-score / Min-Max / Robust 标准化**（`normalize_columns`）

### 非参数统计

- **Mann–Whitney U / Wilcoxon 符号秩检验**（`nonparametric_test`）
- **Kruskal–Wallis 多组秩检验**（`kruskal_wallis`）
- **Friedman 重复测量秩检验**（`friedman`）

### 量表分析

- **Cronbach α 内部一致性**（`cronbach_alpha`）

### 方法学评价

- **Bland–Altman 方法一致性**（`bland_altman`）

### 机器学习评估

- **ROC 曲线与 AUC**（`roc_analysis`）
- **KNN 分类 K 折交叉验证**（`knn_classification_cv`）

### 贝叶斯统计

- **Beta–Binomial 后验与可信区间**（`beta_binomial`）

### 相关分析

- **Pearson 相关显著性与 Fisher 区间**（`pearson_test`）

## 工作流能力

1. 导入 CSV/TSV，预览字段和数据；逐工具选择变量、分组和方法。
2. 执行缺失值审计、数据清洗、插补、异常值标记与标准化。原始数据不被自动覆盖；清洗、插补和标准化结果可显式载入数据区。
3. 进行描述统计、参数/非参数检验、效应量、实验设计、回归、分类、聚类、生存分析、贝叶斯后验、Meta 分析及不确定度模拟。
4. 使用科研图表检查分布、拟合残差、PCA、聚类、生存曲线、ROC、频谱、积分、模拟分布与 Meta 森林图。
5. 导出完整 JSON 或 SVG；研究记录可恢复、核验内部指纹并重新运行。

## 方法与适用范围

- 统计检验使用双精度近似或明确标注的精确方法；部分非参数检验使用渐近 p 值，小样本应使用精确或置换检验。
- 双因素 ANOVA 当前仅支持均衡完全交叉设计；KNN 固定种子随机 K 折、不自动分层；模型评价仍须保留独立测试集。
- 样本量使用正态近似；Meta 分析使用固定逆方差或 DerSimonian–Laird 随机效应；不自动评估发表偏倚或研究质量。
- 生存分析中的 Log-rank 当前支持两组；Kaplan–Meier 与非信息性删失等假设有关。
- qPCR ΔΔCt 假设扩增效率相近、参考基因稳定；DNA 序列工具不是临床诊断或功能预测。
- 化学摩尔质量仅覆盖代码内明确列出的元素原子量；反应计量假设反应完全、无副反应。配平不判断反应可行性。
- 文献 DOI 工具仅审计语法和重复，不联网核验文献真实性；系统综述台账记录人工筛选决定，不自动评估偏倚风险。
- SHA-256 指纹只检测记录内容是否变化，不是数字签名，不证明作者、来源或科研结论正确。

## 当前明确未覆盖的专业领域

不能把本目录描述成“所有科研功能已经齐全”。目前仍未实现或未达到专业级的能力包括：通用深度学习训练与 GPU 计算、分子动力学与量子化学、有限元/CFD/多物理场仿真、医学影像处理、遥感/地理信息、专业蛋白结构预测、完整组学流程、自动联网文献检索及 DOI 元数据权威验证、复杂临床统计、多层/广义混合模型、贝叶斯 MCMC、因果推断、复杂抽样调查分析和学术期刊投稿工作流。这些应作为后续独立模块，不用简化公式冒充专业系统。

## 验收

- 独立科研回归：`node --test scripts/test-rh-latex-research.mjs`
- 综合数学回归会包含科研回归入口。
- 浏览器原生 SHA-256、实际静态构建、真机交互、Cloudflare 生产部署必须单独验收；代码级隔离测试不能替代这些验收。

## 1.5.0 跨学科科研新增目录

- 物理与工程：一维热方程 FTCS（`heat_equation_1d`）
- 物理与工程：一维波动方程（`wave_equation_1d`）
- 物理与工程：二维 Poisson 方程（`poisson_equation_2d`）
- 物理与工程：阻尼振子 RK4（`damped_oscillator`）
- 信号处理：Welch 功率谱密度（`welch_psd`）
- 信号处理：滞后互相关（`cross_correlation`）
- 分析化学：线性标准曲线与逆预测（`linear_calibration`）
- 化学：一级反应动力学（`first_order_kinetics`）
- 电化学：Nernst 平衡电势（`nernst_potential`）
- 生态科学：Shannon / Simpson 多样性（`ecological_diversity`）
- 生态科学：Bray–Curtis / Jaccard 差异（`community_dissimilarity`）
- 生物信息：DNA FASTA 质控与 N50（`fasta_audit`）
- 生物信息：DNA motif 双链扫描（`dna_motif_scan`）
- 地球科学：Haversine 球面测地距离（`geodesic_distance`）
- 机器学习评估：二分类混淆矩阵与 MCC（`binary_classifier_metrics`）
- 机器学习评估：线性回归 K 折折外预测（`linear_regression_cv`）
- 机器学习：小型神经网络二分类训练（`binary_neural_network`）
- 文献管理：RIS 文献导入与 DOI 去重（`ris_bibliography_import`）

仿真为有界有限差分和 RK4，不是完整有限元/CFD；神经网络为小型本地二分类模型，不是 GPU 深度学习平台；RIS/FASTA 为本地基础解析。所有边界、稳定性与误差限制见各计算结果。

## 1.6.0 应用科学与科研自动化

- 遥感与地球科学：NDVI 栅格指数（`ndvi_raster`）
- 空间统计：全局 Moran I（`moran_spatial_autocorrelation`）
- 经济与社会科学：Gini 与 Lorenz 曲线（`gini_lorenz`）
- 计量经济学：两组两期双重差分（`difference_in_differences`）
- 量表与方法学：Cohen κ 评分者一致性（`cohen_kappa`）
- 医学研究统计：队列风险比与风险差（`cohort_risk_comparison`）
- 材料科学：应力–应变弹性模量（`stress_strain_modulus`）
- 可靠性工程：Weibull 可靠度曲线（`weibull_reliability`）
- 环境科学：不规则采样时间加权平均（`time_weighted_mean`）
- 图像科学：灰度矩阵 MSE / PSNR / SSIM（`raster_image_metrics`）
- 生物信息：RNA 计数 CPM 归一化（`rna_cpm_normalization`）
- 环境科学：生命周期清单分项负荷（`life_cycle_inventory`）
- 科研自动化：有界多任务科研流水线（`research_pipeline`）

流水线支持 1–8 个登记任务，按序执行，显式继承上一结果 CSV，遇失败停止；不执行任意代码。NDVI/影像质量是矩阵级分析，不是完整 GIS 或医学影像软件；DID 只给点估计，RNA CPM 不等于完整组学；其余专业限制见结果。

## 2.0.0 专业科研计算与外部执行

- 有限元与工程：一维非均匀网格扩散有限元（`fem_diffusion_1d`）
- 有限元与工程：二维线弹性桁架有限元（`fem_truss_2d`）
- 数值线性代数：共轭梯度 SPD 线性系统（`conjugate_gradient`）
- 贝叶斯计算：正态均值 Metropolis MCMC（`bayesian_normal_mcmc`）
- 信号处理：快速傅里叶变换与逆变换复核（`fft_spectrum`）
- 生物信息：FASTQ Phred+33 质量审计（`fastq_quality`）
- 专业科研引擎：专业 Python 科研引擎任务（导出执行）（`external_engine_job`）

外部任务入口生成待执行的白名单 JSON，不在浏览器执行 Python。使用工作台复制完整结果 JSON 或导出研究记录，保存为 job.json。在克隆仓库的本机 Python 环境执行：

```bash
python -m pip install -r scripts/rhmath-external-requirements.txt
python scripts/rhmath-external-runner.py < job.json > result.json
python scripts/test-rhmath-external.py
```

支持 SciPy 稀疏 Poisson、非线性拟合、约束优化；scikit-learn 随机森林；statsmodels Cox；RDKit 描述符；Biopython 仿射缺口比对；scikit-image 滑窗 SSIM。结果含 Python/NumPy/引擎版本及 Python 规范化任务 SHA-256；不等同于浏览器记录哈希，不验证来源或记录签名。任务只读标准输入，输出标准输出，不访问网络或执行任意代码。运行前需用户安装依赖；未配置时不冒充完成。生产网页不具备 Python 服务端。有限元限一维扩散、二维线弹性桁架，不能替代通用 CFD/FEM；MCMC 仅正态均值模型，FFT 为有界基2变换。

## 2.1.0 本机专业科研实验室

新增10种专业算法：精确有理线性方程组（sympy_exact_system）、自适应线性微分方程（scipy_linear_ode）、HiGHS 线性规划（scipy_linear_program）、Welch 功率谱（scipy_welch）、SVM 分层交叉验证（sklearn_svm_cv）、Poisson 广义线性模型（statsmodels_poisson_glm）、PyTorch 神经网络回归（torch_mlp_regression）、三维分子构象（rdkit_conformer）、BLOSUM62 蛋白质序列比对（biopython_protein_alignment）、Otsu 分割与连通域（skimage_otsu）。

安装既有依赖及 SymPy/PyTorch 后，在仓库根目录执行 `python scripts/rhmath-lab.py --serve 8765`，打开 `http://127.0.0.1:8765/`。粘贴科研任务 JSON 或项目清单 `{"schema":"rhmath-scientific-project/1","jobs":[...]}`，每个项目最多8个任务；支持失败停止、保留已经完成的任务。也可执行 `python scripts/rhmath-lab.py < job.json > result.json`。每个任务子进程90秒超时，结果包含原始规范化JSON字符串与SHA-256。仅本机回环服务，拒绝非本机Host、跨Origin及错误令牌，不提供公网服务或任意代码执行。指纹只能检查内容完整性，不能证明来源或正确性。旧8种算法继续通过原执行器；新增10种必须使用新lab入口。PyTorch为有界CPU回归示范，不是通用GPU训练；RDKit单构象不是动力学或量子化学。

在线科研工作台新增“专业科研实验室：执行与导入结果”面板。导入本机 lab 导出的项目结果后逐条计算 jobJson/resultJson 的 SHA-256，检查登记任务与输出引擎/操作匹配，展示每项完整结果、版本与失败步骤。导入不会覆盖当前本地分析任务，也不把指纹核验当作重新计算或签名验证。

PyTorch 在 CPU 环境单独安装：`python -m pip install torch==2.10.0 --index-url https://download.pytorch.org/whl/cpu`（按操作系统选择可用安装方式）。其余依赖使用 requirements 文件。

## 2.2.0 专业领域扩展

- 二维三角网格稀疏有限元（`scipy_triangular_fem`）
- 一维量子势阱本征态（`scipy_quantum_well`）
- Lennard–Jones 粒子动力学（`scipy_lj_dynamics`）
- 短时傅里叶变换时频分析（`scipy_spectrogram`）
- XRD 峰识别与半突出度峰宽（`scipy_xrd_peaks`）
- RNA 计数负二项 GLM 与 FDR（`statsmodels_rna_nb`）
- 分组隔离岭回归交叉验证（`sklearn_group_regression`）
- GIS WGS84 / UTM 坐标转换（`pyproj_coordinates`）
- 复杂网络连通分量及中心性（`networkx_graph`）
- 亚像素平移图像配准（`skimage_registration`）
- CSV 分组数据清洗与统计汇总（`pandas_group_summary`）

三角有限元要求给定合法网格及固定边界；量子势阱为一维无量纲模型，LJ为简化粒子模型，不是完整量子化学或分子力场。RNA NB采用用户给定离散参数；图像配准为周期平移；坐标转换限登记CRS并关闭网络。结果均含适用范围。新增Pandas、PROJ、NetworkX。

本机实验室现提供29种专业算法检索、参数表单、已安装引擎版本显示、项目队列排序/删除、本地JSON导入及项目/结果导出。复杂矩阵仍以JSON数组填写。科研项目记录额外保存完整原始计划及SHA-256（含因失败未运行的任务）；在线导入时核对完成任务与原始清单，兼容无清单指纹的2.1旧记录。项目执行不含自动跨步骤数据映射。

## 2.3.0 跨学科方法与依赖式项目

- 周期对流扩散守恒有限体积（`scipy_transport_fvm`）
- Bootstrap 均值区间（`scipy_bootstrap_mean`）
- ARIMA 时间序列预测（`statsmodels_arima`）
- 倾向评分 IPW 效应点估计（`statsmodels_ipw_ate`）
- 单细胞计数归一化与 PCA（`sklearn_singlecell_pca`）
- CPU 卷积神经网络分类（`torch_cnn_classifier`）
- 栅格分区统计（`scipy_raster_zonal`）
- Kaplan–Meier 与 Greenwood 区间（`scipy_kaplan_meier`）
- 二维/三维匹配点刚体配准（`scipy_rigid_registration`）
- 精确多项式 Gröbner 基与零维判定（`sympy_polynomial_system`）

新增 `rhmath-scientific-project/2` 项目协议：参数可使用 `{"$ref":{"step":1,"path":["values"]}}` 从已完成前序任务的 result 中引用数值、字符串或数组。仅允许顶层参数引用、12层路径及最多8项任务，拒绝未来步骤、任意表达式、原型键与越界索引。原始清单、解析后任务及实际结果均保存，导入时重新解析引用对照。项目额外保存 Python、平台、架构、包版本与源文件 SHA-256；指纹不是签名、环境镜像或科学结论证明。旧项目协议继续兼容。有限体积仅周期一维对流扩散，CNN为CPU小样本示例，单细胞仅归一化/PCA，IPW只给点估计，不等同于通用CFD、完整组学、临床分析或因果证明。

本机表单可勾选“引用前序任务结果”并输入引用对象，也可导入 v2 清单。为防止编号重排改变语义，存在引用时禁用排序与非末项删除。运行及在线导入均可展示执行环境。项目最多8项，未实现任意 DAG 并行调度或远程集群。


## 2.4.0 本机科研资料库与全目录验收

默认不保存科研数据。显式启动 `python scripts/rhmath-lab.py --serve 8765 --workspace research.sqlite3` 后，本机界面显示 SQLite 资料库，可保存科研项目、计算结果、原始 CSV、文献元数据和笔记，按标题或标签查找、导出及删除、恢复项目。内容 SHA-256 去重，重复内容保留首次标题标签。CSV 统计缺失单元格和重复行；文献元数据核验 DOI 语法、重复 DOI 与标准化题名，不连接学术数据库。结果核验项目、输入输出与环境清单指纹并重新解析前序引用。资料库不加密；删除不是安全擦除，敏感数据由用户自行授权及管理。仅回环地址及既有同源令牌保护；不得暴露公网。

运行 `python scripts/rhmath-lab.py --audit-catalog` 可执行全部登记默认任务，逐项报告失败、耗时、版本和执行环境。退出码非零表示失败。该命令纳入专业科研 CI；它检查默认算例执行与输出结构，不等同于所有数值算法的误差证明。


## 2.4.0 高级跨学科专业方法

- 二维周期不可压缩 Navier–Stokes 谱方法（`scipy_periodic_navier_stokes`）
- 竞争风险 Aalen–Johansen 累积发生率（`scipy_competing_risks`）
- Paule–Mandel 随机效应 Meta 分析（`scipy_meta_paule_mandel`）
- 嵌套交叉验证与 Logistic 超参数选择（`sklearn_nested_logistic`）
- DNA 邻接法系统发育树（`biopython_neighbor_joining`）
- Morgan 分子指纹相似度矩阵（`rdkit_morgan_similarity`）
- Louvain 社区识别与模块度（`networkx_louvain`）
- GIS 栅格投影转换与最近邻重采样（`pyproj_raster_resample`）

流体算法为周期正方形零均值二维不可压缩涡量谱方法，限制网格与时间步，不提供复杂边界、湍流闭合或工程认证；竞争风险只给累积发生率；Meta 分析采用共同效应尺度和独立研究；邻接树需要已比对 DNA；分子指纹仅描述结构相似性；栅格重采样为轴对齐数值矩阵，非完整 GIS 文件处理。

建议将资料库放在仓库外的私人目录；默认示例文件 research.sqlite3 及其日志已加入 Git 忽略规则。自定义数据库路径也须自行排除版本控制。

科研资料可以导出为单项 JSON，之后从另一资料库重新导入（最多5 MB）。导入时重新验证内容 ID、资料类型与结果指纹，不信任原摘要；新资料库重新记录导入时间，标题和标签不属于内容哈希。单项导出若超过5 MB，当前版本不支持重新导入。


## 2.5.0 科研方法深化

- 二维平面应力三角有限元（`scipy_plane_stress_fem`）
- 二维周期热传导 Fourier 谱解（`scipy_periodic_heat_2d`）
- Sobol 准蒙特卡洛不确定性传播（`scipy_sobol_uncertainty`）
- D 最优实验设计（贪心近似）（`scipy_d_optimal_design`）
- 配对面板双重差分与 HC3 推断（`statsmodels_panel_did`）
- Lomb–Scargle 不规则采样周期分析（`scipy_lomb_scargle`）
- 单细胞 PCA 聚类及轮廓系数（`sklearn_singlecell_clusters`）
- Richardson–Lucy 图像反卷积（`skimage_deconvolution`）
- 水文模拟 NSE 与 KGE 评价（`numpy_hydrology_metrics`）
- 二维 Fraunhofer 远场衍射（`scipy_fraunhofer_diffraction`）

二维弹性有限元仅线性各向同性平面应力；二维热传导为周期 Fourier 离散解；Sobol QMC 为可解析对照的独立均匀变量可加二次响应，非通用敏感性指标；D 最优为贪心近似；面板 DID 假设独立个体及平行趋势；Lomb–Scargle 不给显著性；单细胞聚类不作类型鉴定；图像反卷积不作医学诊断；水文评价不代替独立验证；光学仅标量远场。新增 NumPy 作为独立计算引擎（已列入依赖）。

本机科研实验室增加独立单参数扫描：填写当前数值参数名和2–8个不同数值，自动生成同算法项目任务（总任务上限8）。项目结果可按数值路径比较（如 `["finalEnergy"]`），校验所有计划仅指定参数不同、实际输入与原计划一致，输出数值CSV，保留失败及未运行步骤空值。仅对当前本机返回的结果进行比较，不支持任意参数表达式或全局敏感性证明。


## 2.6.0 科研文件交换

本机专业实验室支持 CSV/TSV（首行唯一列名）、数值 JSON 数组、FASTA、单帧 XYZ、NumPy NPY（标准 C 顺序，有限实数，1–3维）、8/16位整数 PCM WAV（1/2声道）、P2/P5 PGM。文件最多1 MB、数值数组最多65536元素；原始文件在浏览器解析，显示 SHA-256 和基本结构。选择数据项与目标参数后显式填充，类型检查不代替算法输入验证；原始文件哈希当前仅显示，不纳入项目记录，项目记录保存实际解析后的参数。结果可按路径导出1–2维数值CSV，无标题与单位。禁止对象 NPY 和不规则数组。XYZ 不推断坐标单位、化学键或周期晶胞；WAV 不自动重采样。未支持 HDF5/NetCDF、GeoTIFF、DICOM、完整分子轨迹、任意压缩档案或通用文件解码。

另提供可信本机文件离线转换命令（不增加HTTP文件读取端点）：

```bash
python -m pip install -r scripts/rhmath-file-requirements.txt
python scripts/rhmath-science-file.py experiment.h5 /group/dataset --array-only > array.json
```

支持 HDF5 内部实数数据集、MAT v5 数值变量、经典 NetCDF 原始数值变量、单张灰度 TIFF 数值页（选择器为零起始页号）。仅可信本机文件、输入16 MB以内、数组至多65536元素；拒绝 HDF5 软/外部链接、虚拟/外部存储及不支持类型。默认输出数据、源文件SHA-256、选择器、形状及类型；`--array-only` 输出可在本机实验室导入的纯数组。不会自动解析单位、缩放、缺失标记、投影或时间轴；不支持 NetCDF4 的完整坐标语义、MAT v7.3 封装、完整 GeoTIFF 地理元数据、DICOM。原生库解析不面向不可信输入；不要将此CLI暴露为任意文件服务。


### 多项目批量执行

`python scripts/rhmath-lab.py --batch < batch.json > results.jsonl` 接受 `rhmath-scientific-batch/1` 清单（`projects` 为含 `id` 与 `project` 的对象数组，`project` 使用既有 `/1` 或 `/2` 项目结构）。最多16项目、总计32任务，每个项目仍按原有8任务限制与逐步骤失败停止规则执行；一个项目失败不阻塞后续项目。每个项目完成后立即输出并刷新一行 JSON，含项目 ID、原始计划指纹与原结果，最后输出汇总行；存在失败时退出非零。若进程中断，已有完整 JSONL 行可以保留，但不自动续跑、不支持并行或远程集群。建议输出至仓库外的私人目录，避免提交科研原始数据。


## 2.7.0 科研图表、题录交换与复现实验

本机实验室支持对已完成步骤的结果数值路径生成折线、散点、直方和矩阵热图，手动指定横轴数组、题名及坐标单位；输出独立SVG及对应CSV。最多6条曲线，矩阵热图最多16384元素；不自动推断物理坐标、误差条或显著性。预览通过本地Blob图像，不注入任意HTML，标题转义。

RIS和CSL JSON可直接导入、双向导出、按DOI及规范化题名审计重复，并填入可选本机资料库。转换保留六类基本题录字段（题名、作者、年份、DOI、期刊、URL），不保存原始条目类型、复杂作者结构、卷期页码等扩展字段；不联网核实文献。

复现实验读取已完成的项目结果，先验证项目和逐步指纹，重新执行原始任务（含前序引用），按 `|a-b| <= atol+rtol*max(|a|,|b|)` 比较所有数值结果字段，非数值按类型及内容精确比较，列出最多30个差异路径/步骤，单独报告执行环境指纹变化。默认绝对容差1e-10、相对容差1e-8；用户可在本机网页调整。CLI `python scripts/rhmath-lab.py --replay < result.json > replay.json` 使用默认容差，差异或失败退出非零。报告包含新结果。算法的符号表达式、向量基、随机模型或顺序可能有等价但不同输出；数值重放不是独立科学验证、来源签名或统计等效性证明。保留本机同源与令牌保护，不提供云端自动重放。


## 2.8.0 联网学术题录检索

默认离线；只有显式执行 `python scripts/rhmath-lab.py --serve 8765 --literature` 才显示联网检索。每次检索须明确同意，仅发送本次检索词给 Crossref REST API 或 Europe PMC REST API，最多25条首屏题录，显示来源、时间、数据库报告总量及去重数；可导出完整检索记录，转入RIS/CSL与本机资料库。不抓取全文、不自动发送实验数据、不验证撤稿、不当作系统综述。固定HTTPS域名、拒绝重定向、不使用代理环境、限制响应及子进程25秒、复用同源令牌与并发限制。外部服务失效会明确报错；不返回伪造文献。接口参考 https://api.crossref.org/swagger-ui/index.html 和 https://europepmc.org/RestfulWebService 。


### 本机与 Slurm 科研批处理任务包

`python scripts/rhmath-hpc.py prepare batch.json bundle --wall-minutes 60 --memory-mib 4096` 生成新目录（不覆盖现有文件），包含原始批次JSON、计算源文件指纹、依赖版本与固定的单CPU Slurm脚本。将任务包和相同代码版本移至科研服务器并安装依赖后，执行 `python scripts/rhmath-hpc.py check bundle`，检查原始任务、登记算法、源码一致性、必需依赖与版本差异；`python scripts/rhmath-hpc.py run bundle --strict-env` 可在本机或计算节点执行，严格模式拒绝版本差异。或进入任务包目录执行 `sbatch submit.slurm /absolute/path/to/checkout`。结果写入新的 `results.jsonl`，不覆盖已有结果。Slurm脚本不自动提交或获取服务器凭据，默认不要求版本完全一致（执行前自行check）。该机制沿用已有32任务上限和单线程子进程，不是并行MPI/GPU调度；集群账号、配额、环境、调度器及专业计算库须由使用者配置。


## 2.9.0 综合学科计算与交互性能

本机实验室与在线任务登记目录同步增加六种可执行专业算法：二体轨道状态（比能、角动量、偏心率和半长轴）、一元酸水溶液电荷平衡（含水自电离）、连续 SISO Bode 频率响应与分母根、超几何物种丰富度稀释、二分类诊断准确性与 Wilson 区间、Williamson–Hall 晶粒尺寸与微应变。所有操作沿用白名单、显式输入、边界校验、子进程超时与结果溯源；具体模型限制在各结果的 scope 字段中。在线网页仅生成任务及导入本机结果，不在 Cloudflare 执行 Python。

`python scripts/rhmath-lab.py --batch --workers 2 < batch.json > results.jsonl` 可并发独立项目（1–4 个执行槽，默认1）；项目内部的依赖步骤继续按顺序执行，输出按项目输入顺序保存 JSONL，单项目失败不阻塞其余项目。最多16项目/32任务，建议按可用内存选择并发数。现有 Slurm 单CPU任务包保持串行，不自动申请更多CPU。并发不是 GPU 或 MPI；实际加速受计算、内存和输入顺序影响，不宣称固定倍数。

实验室结果详情在展开时才格式化，单步 JSON 预览上限200,000字符，完整结果仍可保存和用于科研图表、导出、复核。此措施减少初次结果展示的主线程开销，但仍需真实浏览器、低端设备及大任务实测确认性能。数值基准和并发回归已加入既有测试入口。


## 3.0.0 跨学科科研计算与发布验收

本机及网页统一登记71项外部科研算法（网页仅生成任务和导入结果；计算须本机专业引擎）。新增结构动力学广义特征模态、地统计经验半变异函数、基因组区间覆盖、共轭贝叶斯线性回归、单反应理想溶液平衡、Kaplan–Meier 限制平均生存时间、独立样本均值置换检验、双通道 Welch 相干谱。计算范围见各结果 scope，不能代替复杂专业软件或临床/结构认证。

科研网页的结果文本预览最多24,000字符（另加省略提示）、1,500个节点、8层；超过范围只显示预览，不改变完整结果、复制或导出内容。外部项目每步详情在打开时生成预览；CSV 输入预览180毫秒防抖。适用规模仍受各算法及 Worker 时间限制，真机性能须另测。

`python scripts/rhmath-hpc.py prepare batch.json bundle --workers 4 --wall-minutes 60 --memory-mib 8192` 可准备1–4个CPU执行槽，默认1；Slurm任务申请相同CPU数，运行前检查声明资源和实际 Slurm CPU 配额（若环境变量存在）。内存参数须至少512 MiB/槽，这只是声明下限，不是实际内存用量保障。保持原JSONL顺序、失败隔离和禁止覆盖结果文件。不是GPU/MPI或通用集群调度器。

发布门禁：网页/本机完整目录逐项相等、无重复操作、专业算法字段和引擎一致、每项默认任务通过真实子进程执行、独立数值与非法输入回归、科研网页算法回归及生产构建/浏览器验收。审计报告记录每项执行耗时，不将默认示例通过等同于全输入科学正确性或全设备流畅度。


## 3.1.0 显式设备科研计算与完整回归证据

新增四项 PyTorch 双精度专业算法：PCA、共享单次 SVD 的岭回归正则化路径、固定 RBF 核的精确高斯过程回归、SVD 低秩矩阵重构。本机及网页任务登记目录共75项。默认示例使用 CPU；将登记任务的 device 改为 cuda 时必须有兼容 PyTorch 与可用 GPU，否则明确报错，不静默降级。结果保存实际选择的设备。输入和输出沿用原有预算，SVD 的符号及重根子空间不唯一。共享分解减少岭回归路径的重复分解，不承诺固定加速倍数。CUDA 一致性回归在无 GPU 环境标记跳过，必须在真实 GPU 节点验证。

既有 Slurm 任务包只申请 CPU，拒绝 CUDA 或动态设备引用，GPU 任务须由用户在已正确分配 GPU 的环境直接运行本机实验室命令（建议单执行槽）。目前不自动调度或申请 GPU。在线站点仍不直接执行 Python/CUDA。

独立科研 CI 运行13组 Python 套件、5个 Node 测试文件及75项登记算例，即使其中一个独立套件失败也继续收集其余诊断，最终仍保留失败状态；回归日志和目录耗时审计以 Actions artifact 保存。新提交取消同分支过时的重复执行。整个站点真实构建及浏览器性能仍须独立验收；不能用 CPU 单元测试代替 CUDA 或生产性能验收。


## 3.2.0 跨学科实验扫描、断点恢复与单GPU科研集群

科研批次可以由统一的显式参数网格生成：schema 为 rhmath-parameter-sweep/1，job 为已登记任务清单，grid 为最多4个参数名到候选数组的映射，按参数名排序后做笛卡尔积，最多16个独立项目（每项目单任务）。例如对已登记任务的某个数值参数提供3个候选值、另一个参数提供2个候选值，将得到6项独立项目。只核验登记字段、输入类型与组合预算；具体数值有效性仍由各算法执行时校验。禁止表达式、动态前序引用和重复候选；不自动执行。CLI：`python scripts/rhmath-lab.py --sweep < sweep.json > batch.json`。本机实验室提供多参数扫描表单，调用同一有界后端，导出批次 JSON。

执行：`python scripts/rhmath-lab.py --batch --workers 4 --output results.jsonl < batch.json`。中断或部分失败后，在相同源码、Python、平台及登记依赖版本指纹的环境，执行 `python scripts/rhmath-lab.py --batch --workers 4 --resume results.jsonl --output resumed.jsonl < batch.json`。只复用原始项目与每步输入输出指纹完整、已完成且环境清单严格相同的项目，保留输入顺序；重新计算失败或尚未完成项目。最多16个项目，32个任务。忽略中断造成的末尾无换行部分，其他损坏记录拒绝；输出必须是新文件，禁止覆盖原记录。指纹不是签名，也不保证同款硬件、驱动、确定性或独立科学正确性。新源码版本会导致旧环境指纹不一致，须重新执行；恢复仍受单任务90秒等现有预算约束。

Slurm 新增显式单GPU资源模式：`python scripts/rhmath-hpc.py prepare batch.json bundle --workers 1 --gpus 1 --wall-minutes 60 --memory-mib 8192`。批次至少有一个 torch 任务指定 device=cuda，脚本声明 --gres=gpu:1；默认 --gpus 0 仍为CPU模式，拒绝CUDA任务。GPU模式只允许一个执行槽，运行前检查实际 CUDA 可见性；不会自动分配或提交集群，不支持多GPU/MPI，不保证所有站点的 Slurm GRES 配置相同。无真实GPU时不能验收 CUDA 科学运算。

本轮独立测试：批处理4组、HPC5组全部通过，四个被测源码/测试文件的 Git blob 哈希与远端回读一致。HPC测试模拟资源及子进程返回，不代表真实Slurm/GPU。浏览器内嵌脚本与页面81处ID静态引用一致，未运行完整浏览器；75项外部目录未增加，仍需全量科研CI及生产环境验收。


## 3.3.0 跨学科专业计算、统一检索及性能实测

新增八项登记算法：三维均匀网格齐次 Dirichlet Poisson（DST 与离散残差）、Gray–Scott 周期反应扩散（显式步长/工作量约束）、普通克里金（固定指数协方差）、非负光谱解混（已知端元）、基因集超几何富集及 BH 校正、协变量校正定量性状遗传关联、正交周期材料结构邻居及配位数、有限实对称量子哈密顿量热平衡态。所有输入经过显式字段及资源预算验证；各算法 scope 描述科学适用边界。它们不等同于大型任意网格多物理场求解、第一性原理量子化学、全基因组生产流水线或临床诊断。

本机与网页登记83项专业任务，网页统一检索覆盖90项本地计算、通用外部入口以及所有83项专业任务，允许按名称/操作标识/引擎直接定位示例；专业任务仍需导出后在本机 Python 执行，不能在网页 Worker 或 Cloudflare 直接执行 Python/CUDA。新增检索和任务映射回归，未完成浏览器真机验收。

独立数值基准和非法输入两组 unittest 已在 Python 3.13.5、NumPy 2.3.5、SciPy 1.17.0 环境实际通过，覆盖八项新增方法；模块和测试文件 Git blob 与本机运行文件完全一致。另实测四个代表性内核，单线程 BLAS，预热一次、重复五次：

| 工作负载 | 中位耗时（ms） | 最大耗时（ms） |
|---|---:|---:|
| 32×32×32 三维 Poisson 内点网格 | 9.032 | 13.857 |
| 64×64 Gray–Scott，500 步 | 55.012 | 56.475 |
| 克里金128个观测和128个预测点 | 2.509 | 2.573 |
| 光谱解混256波段、16端元、32谱 | 4.030 | 4.862 |

复现命令：`OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 python scripts/benchmark-rhmath-multiphysics.py`。这些是预热后的数值内核时间（含参数转换及结果构造，不含进程启动、JSON序列化、网络、浏览器渲染或GPU），并非整站响应速度承诺。CI 额外保存性能报告。当前 GitHub Actions 47483080927 失败且日志下载404，未取得失败步骤诊断；容器 DNS 无法克隆 github.com，不得宣称全仓构建、生产发布或全设备性能已经通过。


## 3.4.0 可直接使用的跨学科批量实验工作台

本机科研实验室新增「批量科研计算与实时进度」及「科研环境与设备自检」。本轮维持90项浏览器计算入口、83项专业引擎任务，不增加Office功能。

- 启动本机服务：`python scripts/rhmath-lab.py --serve 8765`，打开 http://127.0.0.1:8765。只有本机浏览器访问，POST继续要求匹配Host、Origin及会话令牌；不开放公网、不自动上传。
- 多参数扫描表单生成的批次可直接执行，亦可导入此前导出的4 MB以内批次JSON。选择1–4个执行槽（默认1），每批最多16项目、32任务；项目内依赖顺序不变。CUDA或动态设备项目只允许1个执行槽。
- 本机服务逐项目返回有界NDJSON；界面仅显示进度、项目ID及完成/失败摘要，不渲染完整大型数组。项目结果按输入顺序返回，慢项目可能使后续进度暂时停在前一项；没有实时的单个求解器内部进度。
- 执行中可保存已接收的完整结果行，也可导出单项目记录供既有复现、图表及归档使用。换批次、重新执行前确认是否清除旧预览；仍须用户主动保存文件。断开连接后检测到写入失败时不再调度后续项目，已启动任务不保证立即取消；没有持久化后台队列。部分JSONL可由原有CLI断点恢复，同环境、任务和结果指纹验证仍由后端严格执行。浏览器接收时校验响应结构及顺序，不等同完整科学验证或逐步重新哈希。
- 结果比较指定步骤、数值字段路径（JSON数组）、最多4个参数列（JSON数组），逐行提取有限数值并导出CSV。缺失、失败、未执行保留不同状态，不自动补零或混合不同单位；导出文本防常见电子表格公式注入。界面预览截断，完整CSV保留。批次仍受总响应82 MB预算，单行解析在浏览器主线程；大结果/低配置真机流畅性须验收。
- 环境检查：`python scripts/rhmath-lab.py --doctor --imports --gpu`。检查登记依赖的安装、版本差异、独立子进程导入以及CUDA可见性；不自动安装任何包、不联网。网页可选择快速检查或深度检查并导出JSON。按直接登记依赖统计不可用项目，不保证所有间接依赖或科学算法均可执行。

### 本轮独立实测和发布边界

实际运行4项批处理、3项HTTP流式（包括本地127.0.0.1真实HTTP与三次Poisson计算）、4项Node流式解析/比较、2项环境检查回归，共13项全部通过；相关核心源码和测试文件均与远端Git blob核对一致。环境自检使用远端83项登记的引擎计数与相同依赖版本，Python 3.13.5容器中12种专业依赖、h5py和tifffile共14项实际独立导入全部通过，耗时5.232秒；PyTorch为CPU版，CUDA不可用。该检查不是83项算法的全量数值运行审计。

本机页面101处ID静态匹配，完整内嵌JavaScript语法检查通过。新增实际完整本机服务的HTTP授权及端到端回归已登记CI，但本轮未执行完整仓库版本的端到端测试；DNS无法克隆github.com，最新Actions运行47484258671失败且日志404。整站、真实浏览器、GPU与生产部署仍未完成验收，不强行合并。


## 3.5.0 专业科研库集成与真实数值验收

新增五套真实专业库：Gemmi 0.7.4、xarray 2026.4.0、Shapely 2.1.2、Rasterio 1.5.0、MNE 1.11.0，版本固定于专业引擎安装清单。专业任务从83增至90项，涉及17个登记引擎；保留90项浏览器本地计算。网页仍仅生成专业任务清单，不在Cloudflare上执行这些Python库。

- 晶体学：晶胞、晶面间距与系统消光；单块小分子CIF不对称单元结构提取。CIF文件可在本机界面导入，保留原始多行文本，浏览器仅做文本预检，正式解析由Gemmi执行。
- 气候科学：规则经纬网格余弦纬度加权平均、指定缺失值排除；按输入月份分组的均值与距平。
- GIS：有效简单平面多边形叠加、面积及交并比；Rasterio北向栅格掩膜。必须使用一致坐标和单位，不自动进行投影转换。
- 神经科学：MNE多段EEG基线校正、诱发响应平均与跨段标准误，幅度输入单位伏特，不进行临床诊断或源定位。

本机环境检查加入五套库独立导入探测；Rasterio多边形栅格任务额外声明Shapely依赖，集群包与环境检查都覆盖该依赖。单任务和整批仍沿用原有大小、超时与执行槽约束。上述专业方法不是完整晶体精修、通用大型气候数据集处理、全功能GIS或脑电分析软件。

实际运行专业模块两组独立unittest（7项数值基准、7项非法输入及7项额外字段拒绝），环境自检3组unittest，全部通过；四个本机执行的源码/测试Git blob与远端一致。远端JavaScript CIF导入正例及三个拒绝例实际执行通过；新增完整Node回归尚未在全仓环境执行。预热一次、重复5次、单线程BLAS，Python本机内核实测中位数与最大值如下（毫秒）：

| 负载 | 中位数 | 最大值 |
|---|---:|---:|
| Gemmi 1024组Miller指数 | 1.072 | 1.213 |
| xarray 12×64×64格点加权平均 | 11.267 | 13.697 |
| Rasterio 256×256掩膜 | 0.763 | 2.223 |
| MNE 24段×8通道×256采样点 | 11.849 | 13.044 |

耗时包括输入转换与结果构造，不包含进程启动、JSON序列化、网络及UI渲染；不代表整站流畅度。当前容器github.com DNS仍失败，无法直接克隆完整仓库，不宣称完成生产构建、真实浏览器、GPU/Slurm或全部90项专业方法的重新验收。仍不强行合并主分支。


## 3.6.0 分子轨迹、科研音频、大型文件窗口及独立发布门禁

新增真实 MDTraj 1.11.1.post1 与 librosa 0.11.0 库，专业目录95项、19种登记引擎，浏览器90项本地计算保持。MDTraj 三项方法使用纳米坐标计算对齐 RMSD、非周期距离与键角，以及基于元素质量的回转半径/质心；不生成分子动力学轨迹，不执行周期展开。librosa 两项方法使用归一化波形计算 MFCC、谱质心/带宽/85%滚降，限制采样率、FFT长度和工作量；不做语音识别或临床诊断。专业任务仍在本机Python计算。

大型文件：新增本机命令 `python scripts/rhmath-array-slice.py data.h5 /dataset '[[4,8,2],[5,9,2]]'`，支持可信本地HDF5及经典NetCDF文件，最大2 GB，1–5维显式起点/终点/步长，单窗口65536个有限数值；拒绝软链接、外部链接、自定义过滤器及超预算解压工作。前后流式计算文件SHA-256，不整文件装入内存；完整文件哈希仍有I/O成本。仅支持原始数值，不自动处理单位、坐标、缺失值或缩放。输出的带指纹转换记录可直接通过本机实验室JSON导入（浏览器限1–3维、1 MB及现有数组预算；高维窗口需另行选择或重排）。浏览器校验形状与窗口范围，但未重新核验原文件哈希。

全目录审计支持 `python scripts/rhmath-lab.py --audit-catalog --workers 2`，可选1–4槽，默认1；CUDA或动态设备任务要求1槽。独立子进程及原超时限制保留，报告每任务耗时及总墙钟时间，重复操作拒绝，结果按目录顺序。CI用两槽审计，并新增不安装专业库的独立registry-static任务：Python AST语法解析、10个模块登记字段、网页与本机目录一致性。静态门禁不替代数值及运行验收。

本轮实际独立回归8项unittest通过（轨迹/音频2、HDF5/NetCDF2、并行审计2、静态门禁2），对应8个源码/测试Git blob与本机一致；HDF5算例实际创建10000×10000的分块逻辑数据集并读取2×2窗口。网页JSON导入直接执行远端JS正例及3个拒绝例通过。远端10模块95项登记与参数字段逐项核对一致。五项新方法的默认规模独立数值运行通过；小样本MFCC在当前容器首次运行1.543秒、预热后5次中位0.523毫秒；MDTraj RMSD首次0.121秒、预热中位0.131毫秒。不包含完整任务子进程启动、网络或浏览器渲染，不承诺整站时延。常驻科学引擎尚未实现，保留隔离进程，未将预热耗时冒充端到端速度。

当前容器仍无法解析github.com，不能直接克隆完整仓库；完整CI、真实浏览器、CUDA/Slurm及生产发布仍需通过，不能宣称全平台完工。


## 3.7.0 项目级预热、三维科学网格与自动微分

专业科研目录98项、21种登记引擎，保留90项本地浏览器计算。新增 VTK 9.6.2 FlyingEdges3D 三维标量场等值面（最多65536格点、10000顶点、20000三角面），报告面积、边界边、非流形边及退化面；原始场按[z][y][x]，坐标原点和间距按xyz。新增 JAX 0.9.0.1 的CPU float64 Logistic损失和加权指数衰减模型梯度/Hessian/预测，固定模型、指定参数处求导，不自动拟合或支持任意代码。PyMC在当前环境因ArviZ导入不兼容未登记。真实大型量子化学、多物理场、分布式求解仍不完整。

本机科研图表新增网格正交投影，固定视角最多1500抽样三角面，不是交互式3D渲染；完整OBJ保留所有顶点及三角面，CSV仅顶点。三维预览不保证隐藏面、拓扑或单位正确，仍须专业复核。

项目预热为显式可选CPU模式：`python scripts/rhmath-lab.py --serve 8765 --warm`，或 `python scripts/rhmath-lab.py --warm < project.json`；批次、断点恢复、重放可附加 `--warm`。默认仍逐任务启动隔离子进程。预热只在单项目内复用一个子进程，最多8个步骤，每次请求90秒，输入及输出沿用既有上限；超时、非法结果、进程退出即终止，不自动回退或重试。禁止CUDA任务，项目结束即销毁进程；不跨独立项目共享，单任务项目不承诺提速。预热可能保留第三方库进程内状态，模式纳入执行环境指纹，恢复要求一致；全部算法的跨模式等价性尚待验收。该机制不是操作系统沙箱。

独立实际验收：预热执行器3组单元测试通过（真实SciPy FFT、进程复用与隔离、超时、异常退出、输出上限），VTK/JAX两组单元测试通过（3个数值基准、3个非法输入、额外字段拒绝）；4个源码/测试Git blob与本机一致。真实librosa MFCC计算，4次独立冷子进程8.1456秒，同一子进程4次2.0755秒，约3.92倍，全部结果完全一致；该试验使用独立固定科学算法调度测试脚本，包含启动、IPC和结果转换，不含完整仓库工作流、网页或网络。此结果不外推到所有任务。直接执行远端JS网格预览正例、20000面完整OBJ导出与2个异常输入通过；102个页面ID与静态引用匹配，内嵌JS语法通过。完整仓库数值端到端回归已加入CI，尚未通过；不强行合并或生产部署。


## 3.8.0 耦合科学模型与限额三维交互

专业科研目录102项、21种登记引擎，保留90项本地浏览器计算入口，不增加Office功能。新增四种SciPy模型：

- 有限开放自旋1/2各向同性Heisenberg链（2–8格点、最多32个低能本征值），输出本征残差；不是第一性原理量子化学。
- 非负初始浓度、整数反应级数的均匀质量作用反应网络（最多16组分、32反应），BDF求解和化学计量线性守恒漂移；不自动推断反应路径、速率或热力学一致性。
- 对称正定质量与刚度、半正定阻尼的线性耦合结构瞬态（最多16自由度、256采样时刻），常力矩阵指数、位移、速度、能量和固有角频率；不含非线性接触或有限元自动建模。
- 稀疏Tikhonov反演（最多4096观测、2048未知量、32768非零条目），LSQR与正规方程残差；前向算子由用户提供，不自动生成断层扫描几何。

本机服务在网格正交图基础上提供Canvas 2D交互预览：偏航、俯仰、拖拽、0.25–4倍缩放、视角复位，按需requestAnimationFrame合并输入事件，清除旧结果时取消帧、观察器与事件监听。输入最多10000顶点及20000三角面，交互绘制最多2000抽样面，Canvas后备尺寸不超过1600×1200；原SVG预览及完整OBJ导出保留。该抽样预览使用深度排序近似，不是GPU/WebGL真实隐藏面渲染、网格简化或精确测量工具。

独立实测：两组Python unittest覆盖4种解析/独立矩阵基准、4种非法输入及额外字段拒绝；两项Node回归覆盖旋转缩放、20000面抽样上限、非法索引与非有限坐标；四个源码和测试Git blob与本机一致。109个页面ID与静态引用匹配，内嵌JS语法检查通过。102项网页与Python任务目录逐项一致，新增模型与可视化源码纳入复现指纹、静态注册验收及CI。

单线程BLAS，预热1次后5次，独立数值内核实测（毫秒）：

| 工作负载 | 中位 | 最大 |
|---|---:|---:|
| 8自旋，16低能态 | 4.099 | 4.312 |
| 3组分两步刚性反应，128时间点 | 30.732 | 31.250 |
| 16自由度结构，128时间点 | 7.889 | 8.209 |
| 1024×512稀疏反演，1536条目 | 1.885 | 1.937 |

Node万顶点、20000输入面（2000抽样面）投影及深度排序，预热5次、30次测量，中位1.204 ms，最大3.690 ms；不含Canvas绘制、浏览器帧率或交互响应。科学内核测量不含独立子进程启动、IPC、JSON、网络和渲染。真实Chromium测试尝试file及127.0.0.1访问均被管理员策略拒绝（ERR_BLOCKED_BY_ADMINISTRATOR），未通过真实页面验收。整仓CI、设备兼容性、生产构建及发布仍需验收，不能宣称全部科研功能完成或全设备运行流畅。


## 跨学科科研方法扩展：108 项专业算法

新增精确二项置信区间、离线零相位信号滤波、电化学 Randles 阻抗、生态 Leslie 年龄结构投影、遥感光谱角分类和地球物理地震反射合成。均使用真实 SciPy/NumPy 数值实现，接入既有登记、参数表单、专业执行、项目记录及导入流程。算法均设置数据规模和输入边界，拒绝不可计算或无效输入。科研用途及模型假设见结果 scope；不等同于临床认证、完整遥感处理、电化学参数反演或工程地震解释。

参考数值与非法输入回归加入 `python scripts/test-rhmath-coupled.py`。全目录审计、浏览器回归、生产部署及实机性能仍必须独立通过；登记数量不表示所有专业环境已经验收。

结构动力学等间隔时间序列计算复用一次固定步长矩阵指数，每32步以直接指数重新定位以限制累积舍入误差；非均匀、短序列或高尺度任务保持原逐时间点算法。新增均匀256点、不均匀64点和短序列的直接矩阵指数对照回归。实际性能取决于自由度、采样规模和硬件，不承诺固定倍数。


## 跨学科综合科研扩展：120 项专业算法

新增贝叶斯计数率、遗传平衡筛查、天文光度、黑体辐射、光谱基线、地下水降深、三维体素距离、投入产出分析、材料 Hall–Petch、Kepler 轨道方程、概率校准及非负光谱解混。沿用已有专业执行、浏览器任务登记、项目溯源、批处理、导出和参数表单；未增加 Office 模块或额外第三方依赖。所有模型均限定适用范围，不替代专业医疗、工程或现场验证。

全目录性能审计增加 P50、P95、最大任务耗时及可配置单任务时间预算；`python scripts/rhmath-lab.py --audit-catalog --workers 2 --max-job-seconds 30` 超预算或算法失败均退出非零。CI 暂用30秒默认示例上限，含子进程启动与并发资源竞争，不是 UI 响应时间或任意规模任务的性能保证。无运行器或未生成报告时仍为未验收。
