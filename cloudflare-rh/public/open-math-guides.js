// 独立撰写的数学中文导读；非上游逐句译文，非最新解题状态认证。
export const guides={
  "ComplexityTheory.NP_ne_coNP": {
    "title": "NP 与 coNP 是否不同",
    "field": "计算复杂性",
    "summary": "判定问题若其肯定答案具有多项式长度的可验证证书，则属于 NP；coNP 由 NP 中问题的补语言组成。研究两类是否相等。",
    "caution": "不要把 NP≠coNP 与 P≠NP 当作等价命题。"
  },
  "ComplexityTheory.P_ne_NP": {
    "title": "P 与 NP 问题",
    "field": "计算复杂性",
    "summary": "研究每个具有多项式时间验证算法的判定问题，是否也具有确定性多项式时间求解算法。",
    "caution": "P 与 NP 的包含关系已知；需要确定包含是否严格。"
  },
  "ComplexityTheory.P_eq_BPP": {
    "title": "P 与 BPP 是否相等",
    "field": "计算复杂性",
    "summary": "研究允许有界错误概率的随机多项式时间算法能否普遍去随机化为确定性多项式时间算法。",
    "caution": "固定输入上的错误概率与平均输入错误概率不可混淆。"
  },
  "wpc-omega-equals-two": {
    "title": "矩阵乘法指数是否为 2",
    "field": "计算复杂性",
    "summary": "设矩阵乘法的算术复杂度指数为 \\(\\omega\\)。研究是否对每个 \\(\\varepsilon>0\\)，均可用 \\(O(n^{2+\\varepsilon})\\) 次算术运算完成两个 \\(n\\) 阶矩阵的乘法。",
    "caution": "指数等于 2 并不自动给出严格 O(n²) 算法。"
  },
  "wp-unique-games-conjecture": {
    "title": "唯一博弈猜想",
    "field": "计算复杂性",
    "summary": "考虑边上带有标签置换约束的图。研究在足够大的标签集合下，区分几乎全部约束可满足与仅很小比例可满足的实例是否为 NP 困难。",
    "caution": "须明确完备性、可靠性参数及归约类型。"
  },
  "wpc-3sum-conjecture": {
    "title": "3SUM 复杂性猜想",
    "field": "计算复杂性",
    "summary": "给定 n 个数，判断是否存在三个不同位置的元素之和为零。研究在指定计算模型中是否存在真正次二次时间算法。",
    "caution": "实数 RAM、整数模型及随机算法的复杂度结论需分别处理。"
  },
  "wpc-graph-isomorphism-in-p": {
    "title": "图同构问题是否属于 P",
    "field": "计算复杂性",
    "summary": "给定两个有限图，判断是否存在保持邻接关系的顶点双射；研究能否在输入长度的多项式时间内完成判定。",
    "caution": "区分图同构与子图同构。"
  },
  "wpc-entropy-influence-conjecture": {
    "title": "傅里叶熵—影响力猜想",
    "field": "计算复杂性",
    "summary": "研究布尔函数的傅里叶系数平方所形成的概率分布之熵，是否可由总影响力乘以一个普适常数控制。",
    "caution": "须固定傅里叶归一化及熵的对数底。"
  },
  "itp-gaussian-interference-channel": {
    "title": "高斯干扰信道容量区域",
    "field": "信息论",
    "summary": "多个发送者的信号在接收端相互干扰并叠加高斯噪声。研究给定信道参数和功率约束时所有可同时可靠实现的速率组合。",
    "caution": "具体用户数、信道状态信息及误差定义决定模型。"
  },
  "itp-broadcast-channel": {
    "title": "广播信道容量区域",
    "field": "信息论",
    "summary": "单个发送端向多个接收端传递信息。研究在一般广播信道中，各类消息可同时可靠传输的速率区域。",
    "caution": "公共消息、私有消息及反馈假设必须明确。"
  },
  "itp-relay-channel": {
    "title": "中继信道容量",
    "field": "信息论",
    "summary": "发送端经直接链路及协助转发的中继节点向接收端发送消息。研究一般中继信道的最大可靠传输速率。",
    "caution": "不要把特殊退化信道的容量推广到一般情形。"
  },
  "itp-deletion-channel": {
    "title": "删除信道容量",
    "field": "信息论",
    "summary": "传输序列中的符号以一定概率被删除，接收端通常不知道删除位置。研究这种失同步信道的最大可靠信息速率。",
    "caution": "删除与擦除信道不同：擦除的位置通常已知。"
  },
  "itp-entropy-region": {
    "title": "熵区域刻画",
    "field": "信息论",
    "summary": "研究有限多个离散随机变量的各子集联合熵可以构成怎样的向量，以及其闭包可由哪些信息不等式刻画。",
    "caution": "必须区分熵向量集合与几乎熵向量闭包。"
  },
  "itp-shannon-capacity-c7": {
    "title": "七边形图的 Shannon 容量",
    "field": "信息论",
    "summary": "以七个顶点组成的环图表示单次通信的混淆关系。研究其强积的独立数随积次数增长的指数速率。",
    "caution": "单次独立数不等于 Shannon 容量。"
  },
  "Hadamard.HadamardConjecture": {
    "title": "Hadamard 矩阵猜想",
    "field": "组合数学",
    "summary": "研究每个正整数 \\(m\\) 是否存在 \\(4m\\) 阶矩阵 \\(H\\)，其元素均为 \\(\\pm1\\)，且 \\(HH^{\\mathsf T}=4mI\\)。",
    "caution": "正交性必须精确成立，而非数值近似。"
  },
  "wp-sphere-packing": {
    "title": "球堆积问题",
    "field": "几何",
    "summary": "研究欧氏空间中互不重叠的等半径球所能达到的最大渐近空间占有密度。",
    "caution": "晶格堆积与任意堆积不可混淆；需指定维数。"
  },
  "wp-kissing-number-problem-for-dimensions-other-than-1-2-3-4-8-and-24": {
    "title": "高维接触数问题",
    "field": "几何",
    "summary": "固定一个单位球，研究至多可有多少个内部互不相交的同半径球同时与它相切。",
    "caution": "等价球面码表述需保持最小夹角约束。"
  },
  "OpenQuantumProblem13.mutuallyUnbiasedBases_dim6": {
    "title": "六维相互无偏基",
    "field": "量子数学",
    "summary": "在复六维 Hilbert 空间中，研究最多存在多少组两两相互无偏的标准正交基；任意来自不同基的单位向量内积模平方均为 \\(1/6\\)。",
    "caution": "数值优化结果不是排除更多基的严格证明。"
  },
  "OpenQuantumProblem23.sicPOVMs": {
    "title": "各维数 SIC-POVM 存在性",
    "field": "量子数学",
    "summary": "研究每个复维数 \\(d\\) 是否存在 \\(d^2\\) 条等角复直线，使不同归一化代表向量之间的内积模平方为 \\(1/(d+1)\\)。",
    "caution": "精确代数构造与数值近似解必须区分。"
  },
  "OpenQuantumProblem23.hasSICPOVM_64": {
    "title": "64 维 SIC-POVM",
    "field": "量子数学",
    "summary": "在复 \\(64\\) 维空间中寻找 \\(4096\\) 条满足等角条件的直线，要求不同代表单位向量的内积模平方为 \\(1/65\\)。",
    "caution": "本条仅阐述问题，不判定最新候选构造的有效性。"
  },
  "OpenQuantumProblem23.hasSICPOVM_56": {
    "title": "56 维 SIC-POVM",
    "field": "量子数学",
    "summary": "在复 \\(56\\) 维空间中研究是否存在 \\(3136\\) 条两两等角的复直线，不同代表单位向量的内积模平方为 \\(1/57\\)。",
    "caution": "需独立复核精确存在证书。"
  },
  "ButsonHadamardMatrix.butson_hadamard_fourth_roots_conjecture": {
    "title": "四次单位根 Butson–Hadamard 矩阵猜想",
    "field": "组合数学",
    "summary": "研究元素限制在四次单位根集合中的复 Hadamard 矩阵的存在性；行向量需两两正交且具有相同平方范数。",
    "caution": "具体允许的矩阵阶数以原始形式化陈述为准。"
  },
  "NavierStokes.navier_stokes_existence_and_smoothness_R3": {
    "title": "三维 Navier–Stokes 存在性与光滑性",
    "field": "偏微分方程",
    "summary": "对三维不可压缩黏性流体方程，研究给定适当光滑初始速度场后解能否在所有正时间保持光滑，或能否发生有限时间奇性。",
    "caution": "外力、空间区域、初始数据衰减与能量条件必须和原题匹配。"
  },
  "NavierStokes.navier_stokes_existence_and_smoothness_periodic": {
    "title": "周期区域 Navier–Stokes 光滑性",
    "field": "偏微分方程",
    "summary": "在三维周期空间中研究不可压缩黏性流体的光滑初值问题及全局正则性。",
    "caution": "周期版本与全空间版本需区分。"
  },
  "wp-regularity-of-solutions-of-euler-equations": {
    "title": "Euler 方程解的正则性",
    "field": "偏微分方程",
    "summary": "研究不可压缩无黏流体方程的光滑初值是否可能在有限时间形成奇性，以及解的正则性如何随时间演化。",
    "caution": "二维、三维及不同边界条件有不同数学结论。"
  },
  "wpc-yang-mills-existence-and-mass-gap": {
    "title": "杨–米尔斯理论存在性与质量间隙",
    "field": "数学物理",
    "summary": "要求严格构造符合规定量子场论公理的非平凡四维 Yang–Mills 理论，并建立正的质量间隙。",
    "caution": "格点近似、经典方程和严格连续量子理论不可等同。"
  },
  "CramerConjecture.cramer_conjecture": {
    "title": "Cramér 素数间隔猜想",
    "field": "数论",
    "summary": "设 \\(p_n\\) 为第 \\(n\\) 个素数，研究相邻素数间隔 \\(p_{n+1}-p_n\\) 是否具有 \\(O((\\log p_n)^2)\\) 的统一渐近上界。",
    "caution": "区分大 O 上界与更强的极限常数猜想。"
  },
  "BealConjecture.beal_conjecture": {
    "title": "比尔猜想",
    "field": "数论",
    "summary": "若正整数 \\(A,B,C\\) 与大于 \\(2\\) 的整数指数 \\(x,y,z\\) 满足 \\(A^x+B^y=C^z\\)，则猜想 \\(A,B,C\\) 具有共同素因子。",
    "caution": "一个互素的反例即可否定猜想。"
  },
  "CollatzConjecture.collatz_conjecture": {
    "title": "考拉兹猜想（3n+1 问题）",
    "field": "数论",
    "summary": "从任意正整数 \\(n\\) 出发，偶数变为 \\(n/2\\)，奇数变为 \\(3n+1\\)，研究反复迭代是否总会到达 \\(1\\)。",
    "caution": "有限范围验证不能证明全体正整数的结论。"
  },
  "ERH.extended_riemann_hypothesis": {
    "title": "扩展黎曼猜想（戴德金 ζ 函数）",
    "field": "数论",
    "summary": "研究每个数域 \\(K\\) 的戴德金 \\(\\zeta_K(s)\\) 函数的非平凡零点是否都位于 \\(\\operatorname{Re}(s)=1/2\\) 的直线上。",
    "caution": "不要未经论证地将狄利克雷 L 函数版本推广到任意数域。"
  },
  "wp-hodge-conjecture": {
    "title": "霍奇猜想",
    "field": "代数几何",
    "summary": "对光滑复射影代数簇，研究有理霍奇类是否均为代数循环上同调类的有理线性组合。",
    "caution": "有理版本与整系数版本必须区分。"
  },
  "wpc-langlands-functoriality": {
    "title": "朗兰兹函子性猜想",
    "field": "数论",
    "summary": "研究适当的 L 群同态是否诱导自守表示间的对应，并满足相应局部参数及 L 函数兼容关系。",
    "caution": "应先固定群、L 群同态和所需的局部—整体兼容条件。"
  },
  "GracefulLabeling.graceful_tree_conjecture": {
    "title": "树的优美标号猜想",
    "field": "图论",
    "summary": "对于具有 \\(m\\) 条边的树，研究是否可用 \\(0,1,\\ldots,m\\) 的不同整数标记各顶点，使所有边端点标号的绝对差恰为 \\(1,2,\\ldots,m\\)。",
    "caution": "顶点标号必须互异，边差也必须互异。"
  },
  "PoincareConjecture.poincare_conjecture": {
    "title": "庞加莱猜想（已知定理）",
    "field": "拓扑学",
    "summary": "每个闭、单连通的三维拓扑流形都同胚于三维球面。",
    "caution": "这是已知定理；形式化研究与原创证明须分别记载。"
  },
  "Erdos508.HadwigerNelsonProblem": {
    "title": "Hadwiger–Nelson 平面染色问题",
    "field": "图论",
    "summary": "对平面各点染色，要求距离恰为 1 的两点颜色不同；研究实现此条件所需的最少颜色数。",
    "caution": "不将尚待核验的改进或计算结果自动视为最终答案。"
  },
  "wp-gaussian-moat-problem": {
    "title": "高斯素数护城河问题",
    "field": "数论",
    "summary": "把高斯素数看作复平面上的格点，研究能否以某个统一有界的步长在相邻所选高斯素数间行走至任意远处。",
    "caution": "起点及步长的原始定义需核对；此处为独立概述。"
  },
  "opg-the-crossing-number-of-the-complete-bipartite-graph": {
    "title": "完全二部图交叉数问题",
    "field": "图论",
    "summary": "研究完全二部图 \\(K_{m,n}\\) 在平面上绘制时边的交叉次数最小值；经典 Zarankiewicz 候选为 \\(\\lfloor m/2\\rfloor\\lfloor(m-1)/2\\rfloor\\lfloor n/2\\rfloor\\lfloor(n-1)/2\\rfloor\\)。",
    "caution": "需规定合法绘制与交叉计数约定。"
  },
  "wp-nearby-lagrangian-conjecture": {
    "title": "邻近 Lagrangian 猜想",
    "field": "辛几何",
    "summary": "研究余切丛中闭的恰当 Lagrangian 子流形与零截面的关系，典型形式要求它可经 Hamilton 同位变形为零截面。",
    "caution": "精确性、闭性、底流形及同位类型均不可省略。"
  },
  "GoldbachConjecture.goldbach": {
    "title": "哥德巴赫猜想",
    "field": "数论",
    "summary": "对于任意自然数 \\(n>2\\)，若 \\(n\\) 为偶数，则存在素数 \\(p,q\\)，使 \\(n=p+q\\)。",
    "caution": "允许两个素数相同；不能将三素数定理当作二素数猜想的证明。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/GoldbachConjecture.lean"
  },
  "TernaryGoldbachConjecture.ternaryGoldbach": {
    "title": "三元哥德巴赫定理",
    "field": "数论",
    "summary": "对于任意大于 \\(5\\) 的奇自然数 \\(n\\)，存在素数 \\(p,q,r\\)，使 \\(n=p+q+r\\)。",
    "caution": "该问题为已知定理，重复使用同一素数是允许的。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/GoldbachConjecture.lean"
  },
  "LegendreConjecture.legendre_conjecture": {
    "title": "勒让德猜想",
    "field": "数论",
    "summary": "对于每个自然数 \\(n\\geq1\\)，存在素数 \\(p\\)，满足 \\(n^2<p<(n+1)^2\\)。",
    "caution": "严格不等式限定相邻平方数之间；有限验证或渐近结论不自动覆盖全部自然数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/LegendreConjecture.lean"
  },
  "BusyBeaver.BB_6": {
    "title": "六状态忙碌海狸数",
    "field": "可计算性",
    "summary": "考虑从空白纸带启动的二符号、六状态图灵机。研究所有最终停机的此类机器的最大停机步数 \\(\\operatorname{BB}(6)\\)。",
    "caution": "必须使用与形式化一致的状态数、停机约定及步数定义；此处不是最大输出 1 的数目。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/BusyBeaver.lean"
  },
  "DedekindNumber.Dedekind_10": {
    "title": "第十个戴德金数",
    "field": "组合数学",
    "summary": "令 \\(M(n)\\) 为 \\(n\\) 个布尔变量的单调布尔函数数目，等价于 \\(n\\) 元集合幂集的反链数。研究 \\(M(10)\\) 的精确值。",
    "caution": "包含空反链；必须保证精确计数和无重复。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/DedekindNumber.lean"
  },
  "DedekindNumber.M_eq": {
    "title": "单调布尔函数与反链的计数对应",
    "field": "组合数学",
    "summary": "研究布尔立方体上的单调布尔函数与布尔格反链之间的对应。单调函数可由使其取真值的极小集合族唯一确定。",
    "caution": "此处只说明标准对应，具体 Lean 定理的参数及结论以原文件为准。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/main/FormalConjectures/Wikipedia/DedekindNumber.lean"
  },
  "Hilbert5.hilbert_smith_conjecture": {
    "title": "希尔伯特–史密斯猜想",
    "field": "拓扑学",
    "summary": "若局部紧拓扑群忠实且连续地作用于连通拓扑流形，则研究该群是否必为李群。",
    "caution": "忠实作用、流形维数、拓扑群假设及作用的正则性均须核对。"
  },
  "Hilbert5.hilbert_smith_padic_formulation": {
    "title": "希尔伯特–史密斯猜想的 p 进形式",
    "field": "拓扑学",
    "summary": "研究 \\(p\\) 进整数的加法群 \\(\\mathbb Z_p\\) 是否不可能在连通拓扑流形上具有忠实连续作用。",
    "caution": "这里的群是 p 进整数群，不是离散整数群，也不是 p 进数域。"
  },
  "wpc-vp-vs-vnp": {
    "title": "VP 与 VNP 问题",
    "field": "计算复杂性",
    "summary": "在 Valiant 的代数复杂性框架下，研究具有多项式规模算术电路的多项式族与具有多项式规模代数验证表示的多项式族是否相同。",
    "caution": "底域、变量数、次数界及电路模型必须固定。不要与布尔 P/NP 问题直接等同。"
  },
  "tarski-finite-basis-semigroups": {
    "title": "有限半群的有限恒等式基问题",
    "field": "代数",
    "summary": "给定一个有限半群，考虑它满足的全部半群恒等式。研究是否存在有限恒等式集合，可通过等式推理导出它满足的所有恒等式，以及这一性质的可判定性。",
    "caution": "区分单个半群的有限基性质与判定所有输入半群是否具有该性质的算法问题。"
  },
  "OpenQuantumProblem35.oqp_35": {
    "title": "绝对最大纠缠态问题",
    "field": "量子数学",
    "summary": "研究多体纯态能否满足：任取不超过半数的子系统，其约化密度矩阵均为相应空间上的最大混合态。",
    "caution": "存在性依赖子系统个数和局域维数；必须核对原题指定参数。"
  },
  "opg-continous-analogue-of-hirsch-conjecture": {
    "title": "Hirsch 猜想的连续类比",
    "field": "几何",
    "summary": "研究线性规划相关多面体的中心路径等连续对象是否具有由组合或维数参数控制的复杂度界。",
    "caution": "具体路径、曲率或长度度量须参照原问题；不得将离散多面体直径猜想直接等同于连续版本。"
  },
  "wp-riemann-hypothesis": {
    "title": "黎曼猜想",
    "field": "数论",
    "summary": "设 \\(\\zeta(s)\\) 为黎曼 ζ 函数。其非平凡零点应满足 \\(\\operatorname{Re}(s)=1/2\\)。",
    "caution": "本条仅解释经典命题；关于证明进展，须单独核实来源、形式化陈述及独立审查，不从题名推断当前状态。"
  },
  "wp-generalized-riemann-hypothesis": {
    "title": "广义黎曼猜想（狄利克雷 L 函数）",
    "field": "数论",
    "summary": "对原始狄利克雷特征 \\(\\chi\\)，研究 \\(L(s,\\chi)\\) 的非平凡零点是否均位于 \\(\\operatorname{Re}(s)=1/2\\)。",
    "caution": "区分狄利克雷 L 函数、戴德金 ζ 函数及更一般的自守 L 函数。仅介绍经典陈述，不认定证明状态。"
  },
  "wp-do-siegel-zeros-exist": {
    "title": "Siegel 零点存在性问题",
    "field": "解析数论",
    "summary": "对实狄利克雷特征 \\(\\chi\\)，研究 \\(L(s,\\chi)\\) 是否可能具有非常接近 \\(1\\) 的例外实零点。",
    "caution": "必须指定零点区域及导子依赖的常数；不可将任何实零点直接称作 Siegel 零点。"
  },
  "wp-erdos-conjecture-on-arithmetic-progressions": {
    "title": "埃尔德什等差数列猜想",
    "field": "组合数论",
    "summary": "设 \\(A\\subseteq\\mathbb N_{>0}\\)，且 \\(\\sum_{a\\in A}1/a=\\infty\\)。研究 \\(A\\) 是否包含任意长度的非平凡等差数列。",
    "caution": "发散条件强于无限性，弱于正上密度；等差数列的公差必须非零。"
  },
  "Equidistribution.isAccumulationPoint_three_halves_pow": {
    "title": "(3/2) 的幂的小数部分聚点问题",
    "field": "数论",
    "summary": "考虑 \\((3/2)^n\\) 的小数部分，研究其在单位区间内的聚点性质。",
    "caution": "具体目标聚点及量词须以原形式化陈述为准；聚点存在与均匀分布不同。"
  }
};
export function guideFor(id){return Object.hasOwn(guides,id)?guides[id]:null}
