# RHMath 综合科研计算工作台（research-1.2.0）

本工作台是浏览器本地、独立 Worker 的有界科研工具集，不是通用科研软件或任意代码执行环境。与现有117项数学入口并存，不依赖模型 API 或私有科研服务。下列31项默认科研任务由科研线程处理。

## 计算目录

- **数据分析**：描述统计（`describe`）
- **数据分析**：Pearson / Spearman 相关（`correlation`）
- **数据建模**：多元线性回归 OLS（`regression`）
- **实验统计**：Welch / 配对 t 检验（`ttest`）
- **实验统计**：单因素方差分析（`anova`）
- **实验统计**：卡方独立性检验（`chi_square`）
- **数据建模**：主成分分析 PCA（`pca`）
- **实验统计**：Bootstrap 均值置信区间（`bootstrap_mean`）
- **时间序列**：移动平均与自相关（`time_series`）
- **物理与工程**：测量不确定度传播（`measurement_uncertainty`）
- **生物信息**：DNA 序列、GC 与翻译（`dna_sequence`）
- **物理与工程**：科学单位换算（`unit_conversion`）
- **化学**：化学方程式精确配平（`balance_reaction`）
- **数据分析**：数据清洗与选列（`data_clean`）
- **科研图表**：散点图 / 直方图（`exploratory_plot`）
- **实验统计**：多重检验校正 BH / Holm（`multiple_testing`）
- **机器学习**：K-means 聚类（`kmeans`）
- **机器学习**：二元 Logistic 回归（`logistic_regression`）
- **生存分析**：Kaplan–Meier 生存曲线（`kaplan_meier`）
- **物理与工程**：实验信号单边频谱（`signal_spectrum`）
- **物理与工程**：实验曲线数值积分（`experimental_integral`）
- **化学**：溶液稀释守恒计算（`solution_dilution`）
- **生物信息**：DNA 全局序列比对（`sequence_alignment`）
- **实验设计**：双样本均值样本量与功效（`sample_size`）
- **实验设计**：平衡区组随机分配（`randomized_blocks`）
- **实验设计**：两水平全因子实验设计（`factorial_design`）
- **实验统计**：Cohen d / Hedges g 效应量（`effect_size`）
- **证据综合**：固定 / 随机效应 Meta 分析（`meta_analysis`）
- **物理与工程**：Monte Carlo 不确定度模拟（`monte_carlo`）
- **文献管理**：文献元数据与 DOI 去重审计（`bibliography_audit`）
- **证据综合**：系统综述筛选与排除原因台账（`systematic_screening`）

## 使用与可复现性

- CSV/TSV 支持引号、转义、表头、明确缺失值及最多10000行、64列。分析工具各自声明缺失值策略。
- 数据清洗保留记录；用户可显式载入清洗结果。所有运算在本地 Worker 执行，受消息、结果、算例和超时预算限制。
- 图表提供散点、直方图、回归残差、PCA得分、聚类、生存曲线、频谱、累计积分、模拟直方图及Meta森林图；SVG可导出。
- JSON研究记录包含输入、结果、版本、时间和SHA-256指纹。恢复时核对内部指纹并恢复参数，必须重新计算，不自动信任旧结果。指纹不提供签名或来源真实性。
- 用户输入和记录可能包含敏感科研资料，导出文件含完整数据。科研线程配置不连接网络；其他既有AI服务独立使用其授权和配置。

## 方法边界

统计方法是有限范围的双精度计算，不是严格误差证书；样本量是正态近似，Meta分析使用固定逆方差或DL随机效应，逻辑回归未收敛/分离时返回未解决。实验区组随机分配为可复现伪随机，不支持正式分配隐藏。化学配平只验证中性化学式元素守恒，生物序列工具只进行有限DNA序列分析与比对。文献审计不联网验证DOI或文章存在性，系统综述台账记录用户判断而不进行自动质量评级。未实现通用分子模拟、医学影像、通用机器学习训练、高维仿真或任意脚本运行。

## 验收

`node --test scripts/test-rh-latex-research.mjs` 为独立科研回归入口；原有数学专项回归也包含该文件。正式浏览器验收、GitHub Actions及Cloudflare部署须独立确认。

## research-1.3.0：扩展统计、数据质量与跨学科方法

新增16个科研任务：
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）
- **undefined**：undefined（`undefined`）

非参数检验提供并列秩修正与渐近 p 值；小样本需精确/置换检验。KNN 使用训练折内标准化，固定种子但不自动分层；Beta-Binomial 输出后验可信区间。ROC/AUC 需外部验证。qPCR ΔΔCt 假设扩增效率相当。摩尔质量工具只覆盖明示原子量表。缺失插补与异常值筛查不会覆盖原始数据。Log-rank 只支持两组，Cronbach α 不等于量表效度。
