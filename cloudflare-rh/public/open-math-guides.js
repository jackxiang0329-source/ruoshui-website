// 数学中文导读与正式陈述翻译草稿；翻译源为 Formal Conjectures Authors（Apache-2.0）。不代表解题状态认证。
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
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/GoldbachConjecture.lean"
  },
  "TernaryGoldbachConjecture.ternaryGoldbach": {
    "title": "三元哥德巴赫定理",
    "field": "数论",
    "summary": "对于任意大于 \\(5\\) 的奇自然数 \\(n\\)，存在素数 \\(p,q,r\\)，使 \\(n=p+q+r\\)。",
    "caution": "该问题为已知定理，重复使用同一素数是允许的。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/GoldbachConjecture.lean"
  },
  "LegendreConjecture.legendre_conjecture": {
    "title": "勒让德猜想",
    "field": "数论",
    "summary": "对于每个自然数 \\(n\\geq1\\)，存在素数 \\(p\\)，满足 \\(n^2<p<(n+1)^2\\)。",
    "caution": "严格不等式限定相邻平方数之间；有限验证或渐近结论不自动覆盖全部自然数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/LegendreConjecture.lean"
  },
  "BusyBeaver.BB_6": {
    "title": "六状态忙碌海狸数",
    "field": "可计算性",
    "summary": "考虑从空白纸带启动的二符号、六状态图灵机。研究所有最终停机的此类机器的最大停机步数 \\(\\operatorname{BB}(6)\\)。",
    "caution": "必须使用与形式化一致的状态数、停机约定及步数定义；此处不是最大输出 1 的数目。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/BusyBeaver.lean"
  },
  "DedekindNumber.Dedekind_10": {
    "title": "第十个戴德金数",
    "field": "组合数学",
    "summary": "令 \\(M(n)\\) 为 \\(n\\) 个布尔变量的单调布尔函数数目，等价于 \\(n\\) 元集合幂集的反链数。研究 \\(M(10)\\) 的精确值。",
    "caution": "包含空反链；必须保证精确计数和无重复。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/DedekindNumber.lean"
  },
  "DedekindNumber.M_eq": {
    "title": "戴德金数的高效闭式表达问题",
    "field": "组合数学",
    "summary": "令 \\(M(n)\\) 为 \\(n\\) 元单调布尔函数的数目。问题希望给出能够高效计算戴德金数的闭式表达；Lean 源文件以待确定函数 M_eq.answer 与 \\(M\\) 相等作为占位目标。",
    "caution": "函数相等的占位形式本身没有编码计算效率要求，不能把它当成精确复杂度命题。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/DedekindNumber.lean"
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
  },
  "Erdos1.erdos_1": {
    "title": "埃尔德什第1题：不同子集和的指数下界",
    "field": "组合数论",
    "summary": "令 \\(A\\subseteq\\{1,\\ldots,N\\}\\)，且不同子集的元素和互异。原猜想要求存在统一常数 \\(C>0\\)，使所有 \\(N>0\\) 及此类集合满足 \\(N>C2^{|A|}\\)。当前读取的形式化目标为该存在性陈述的否定。",
    "caution": "须区分原猜想与源文件中否定形式；本站未复验其反证。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/1.lean"
  },
  "Erdos1.erdos_1.variants.weaker": {
    "title": "埃尔德什第1题：初等子集和下界",
    "field": "组合数论",
    "summary": "对非空的不同子集和集合 \\(A\\subseteq\\{1,\\ldots,N\\}\\)，证明存在绝对常数 \\(C>0\\)，使 \\(N>C2^{|A|}/|A|\\)。",
    "caution": "由不同子集和落在 0 到 |A|N 的整数区间可得计数界；空集情形须依 Lean 的除零约定另行理解。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/1.lean"
  },
  "Erdos1.erdos_1.variants.lb": {
    "title": "埃尔德什第1题：平方根改进下界",
    "field": "组合数论",
    "summary": "若 \\(A\\subseteq\\{1,\\ldots,N\\}\\) 的所有子集和互异且 \\(|A|=n\\)，则研究下界 \\(N\\geq(1/4-o(1))2^n/\\sqrt n\\)。",
    "caution": "误差项随 n 趋于无穷而趋零，不能当作任意 n 的固定常数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/1.lean"
  },
  "Erdos1.erdos_1.variants.lb_strong": {
    "title": "埃尔德什第1题：加强的常数下界",
    "field": "组合数论",
    "summary": "对于不同子集和集合，考虑加强下界 \\(N\\geq(\\sqrt{2/\\pi}-o(1))2^n/\\sqrt n\\)。",
    "caution": "源文件将其列作已知结果；此处只对应数学陈述，不认证证明。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/1.lean"
  },
  "Erdos1.erdos_1.variants.real": {
    "title": "埃尔德什第1题：实数集推广",
    "field": "组合数论",
    "summary": "令有限实数集 \\(A\\subseteq(0,N]\\)，要求不同子集和之间的距离至少为 \\(1\\)。考虑是否存在统一的 \\(C>0\\)，使 \\(N>C2^{|A|}\\) 对所有此类集合成立；所读形式化目标为否定命题。",
    "caution": "不同实数子集和不仅要互异，还需有统一的距离下界。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/1.lean"
  },
  "Erdos2.erdos_2": {
    "title": "埃尔德什第2题：互异模数覆盖系统",
    "field": "数论",
    "summary": "在由互异模数的同余类覆盖全体整数的系统中，研究最小模数是否可以任意大。所读正式目标为否定：不存在对每个自然数界 \\(B\\) 都能使所有模数大于 \\(B\\) 的这类系统。",
    "caution": "严格覆盖系统的定义决定适用范围；不等于任意模数可重复的同余覆盖。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/2.lean"
  },
  "Erdos3.erdos_3": {
    "title": "埃尔德什第3题：倒数和发散与等差数列",
    "field": "组合数论",
    "summary": "若自然数集合 \\(A\\) 的倒数和不收敛，则研究它是否包含长度任意大的等差数列。经典陈述针对正整数，形式化中的零值按 Lean 定义处理。",
    "caution": "需核对非平凡等差数列定义以及证明依赖；本站不据源文件分类宣称独立验证。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos3.erdos_3.variants.kelley_meka": {
    "title": "三项等差数列自由集的 Kelley–Meka 型界",
    "field": "组合数论",
    "summary": "令 \\(r_k(N)\\) 为 \\(\\{1,\\ldots,N\\}\\) 中无非平凡 \\(k\\) 项等差数列的最大集合大小。存在 \\(\\beta,c>0\\)，使 \\(r_3(N)\\ll N\\exp(-c(\\log N)^\\beta)\\)。",
    "caution": "大 O 常数与指数参数均不能未经核对具体化。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos3.erdos_3.variants.three": {
    "title": "倒数和发散集合中的三项等差数列",
    "field": "组合数论",
    "summary": "若自然数集合 \\(A\\) 的倒数和发散，则 \\(A\\) 中存在一个非平凡三项等差数列。",
    "caution": "该结论只涉及长度三；不能单独推出任意长度。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos3.erdos_3.variants.green_tao": {
    "title": "四项等差数列自由集的对数界",
    "field": "组合数论",
    "summary": "存在 \\(c>0\\)，使 \\(r_4(N)\\ll N(\\log N)^{-c}\\)，其中 \\(r_4(N)\\) 为无非平凡四项等差数列的最大子集大小。",
    "caution": "这里的界是渐近估计，常数依赖须保留。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos3.erdos_3.variants.gowers": {
    "title": "一般等差数列自由集的迭代对数界",
    "field": "组合数论",
    "summary": "对于每个整数 \\(k\\geq3\\)，存在 \\(c>0\\)，使 \\(r_k(N)\\ll N(\\log\\log N)^{-c}\\)。",
    "caution": "常数可依赖 k；须在充分大的 N 下解释迭代对数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos3.erdos_3.variants.leng_sah_sawhney": {
    "title": "长等差数列自由集的指数衰减界",
    "field": "组合数论",
    "summary": "对每个 \\(k\\geq5\\)，存在 \\(c>0\\)，使 \\(r_k(N)\\ll N\\exp(-(\\log\\log N)^c)\\)。",
    "caution": "不能省略固定 k 的条件，亦不应擅自替换指数中的迭代对数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/3.lean"
  },
  "Erdos4.erdos_4": {
    "title": "埃尔德什第4题：大素数间隔",
    "field": "数论",
    "summary": "对任意 \\(C>0\\)，研究是否有无穷多个指标 \\(n\\) 使相邻素数间隔满足 \\(p_{n+1}-p_n>C\\log n\\,\\log\\log n\\,\\log\\log\\log\\log n/(\\log\\log\\log n)^2\\)。",
    "caution": "对数层数与素数指标 n 必须与源定义一致；有限的小指标不影响无限性。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/4.lean"
  },
  "Erdos4.erdos_4.variants.rankin": {
    "title": "Rankin 型大素数间隔下界",
    "field": "数论",
    "summary": "存在某个常数 \\(C>0\\)，使无穷多个 \\(n\\) 满足 \\(p_{n+1}-p_n>C\\log n\\,\\log\\log n\\,\\log\\log\\log\\log n/(\\log\\log\\log n)^2\\)。",
    "caution": "存在某个正 C 不等于对任意正 C 成立。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/4.lean"
  },
  "Erdos5.erdos_5": {
    "title": "埃尔德什第5题：归一化素数间隔的极限",
    "field": "数论",
    "summary": "对任意实数 \\(C\\geq0\\)，研究是否存在严格递增的自然数列 \\((n_i)\\)，使 \\((p_{n_i+1}-p_{n_i})/\\log n_i\\to C\\)。",
    "caution": "分子是指标 n_i 处的相邻素数间隔，不是 p_{n_{i+1}} 与 p_{n_i} 的差。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.limit_point_set": {
    "title": "归一化素数间隔的有限聚点集",
    "field": "数论",
    "summary": "记 \\(S\\) 为数列 \\((p_{n+1}-p_n)/\\log n\\) 的有限实数聚点集合。研究 \\(S=[0,\\infty)\\) 是否成立。",
    "caution": "正无穷是扩展实数意义下的聚点，不能作为有限实数集合的元素。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.westzynthius": {
    "title": "归一化素数间隔的无界子列",
    "field": "数论",
    "summary": "存在严格递增的指标列 \\((n_i)\\)，使 \\((p_{n_i+1}-p_{n_i})/\\log n_i\\to+\\infty\\)。",
    "caution": "该结论不意味着整个归一化间隔数列趋于无穷。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.goldston_pintz_yildirim": {
    "title": "归一化素数间隔的零聚点",
    "field": "数论",
    "summary": "对于归一化相邻素数间隔的有限聚点集 \\(S\\)，证明 \\(0\\in S\\)。",
    "caution": "零聚点仅要求存在趋于零的子列，不表示原始素数间隔趋于零。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.erdos_ricci": {
    "title": "素数间隔聚点集的正测度",
    "field": "数论",
    "summary": "归一化相邻素数间隔的有限聚点集合 \\(S\\) 具有正 Lebesgue 测度，即 \\(\\lambda(S)>0\\)。",
    "caution": "正测度与包含区间、包含全部非负实数是不同性质。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.hildebrand_maier": {
    "title": "素数间隔聚点集的无上界性",
    "field": "数论",
    "summary": "对任意实数 \\(C\\)，存在有限聚点 \\(x\\in S\\)，使 \\(x>C\\)。",
    "caution": "与无穷大本身作为扩展聚点的性质不同。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos5.erdos_5.variants.pintz": {
    "title": "素数间隔聚点集包含初始区间",
    "field": "数论",
    "summary": "存在 \\(c>0\\)，使 \\([0,c]\\subseteq S\\)，其中 S 是归一化素数间隔的有限聚点集。",
    "caution": "不能将局部区间的包含关系扩展到整个非负半轴。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/5.lean"
  },
  "Erdos6.erdos_6": {
    "title": "埃尔德什第6题：连续递增素数间隔",
    "field": "数论",
    "summary": "设 \\(d_n=p_{n+1}-p_n\\)。存在无穷多个自然数 \\(n\\)，使 \\(d_n<d_{n+1}<d_{n+2}\\)。",
    "caution": "要求三个连续间隔，非任意抽取的三个间隔。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/6.lean"
  },
  "Erdos6.erdos_6.variants.increasing": {
    "title": "任意长度连续递增的素数间隔",
    "field": "数论",
    "summary": "对每个自然数 \\(m\\)，存在无穷多个 \\(n\\)，使 \\(d_n<d_{n+1}<\\cdots<d_{n+m}\\)。",
    "caution": "m 是比较次数，涉及 m+1 个连续素数间隔。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/6.lean"
  },
  "Erdos6.erdos_6.variants.decreasing": {
    "title": "任意长度连续递减的素数间隔",
    "field": "数论",
    "summary": "对每个自然数 \\(m\\)，存在无穷多个 \\(n\\)，使 \\(d_n>d_{n+1}>\\cdots>d_{n+m}\\)。",
    "caution": "严格递减只要求任意有限长度，不存在无限严格递减的正整数列。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/6.lean"
  },
  "Erdos7.erdos_7": {
    "title": "埃尔德什第7题：奇模数覆盖系统",
    "field": "数论",
    "summary": "研究是否存在严格覆盖系统，使其每个同余类的模数均为大于 \\(1\\) 的奇数，并覆盖全体整数。",
    "caution": "严格覆盖系统要求模数互异；不得把模数为 1 的平凡覆盖作为解。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/7.lean"
  },
  "Erdos9.erdos_9": {
    "title": "埃尔德什第9题：素数与两个二次幂表示的例外密度",
    "field": "数论",
    "summary": "令 \\(A=\\{n\\in\\mathbb N:n\\text{ 为奇数},\\ n\\ne p+2^k+2^\\ell\\text{ 对任何素数 }p\\text{ 及 }k,\\ell\\in\\mathbb N\\}\\)。研究其上密度是否严格为正。",
    "caution": "上密度为正与无限性不同；允许两个指数相同或为零。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/9.lean"
  },
  "Erdos9.erdos_9.variants.infinite": {
    "title": "素数与两个二次幂表示的无限例外",
    "field": "数论",
    "summary": "证明不能表示成 \\(p+2^k+2^\\ell\\) 的奇自然数有无穷多个，其中 \\(p\\) 为素数，指数均为自然数。",
    "caution": "无限集合可能具有零上密度，因此此结论不能单独解决第9题。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/9.lean"
  },
  "Erdos10.erdos_10": {
    "title": "埃尔德什第10题：素数与有限个二次幂的加法表示",
    "field": "数论",
    "summary": "研究是否存在固定自然数 \\(k\\)，使每个充分大的自然数均可写成一个素数与至多 \\(k\\) 个形如 \\(2^j\\) 的数之和。",
    "caution": "允许指数重复；固定 k 必须独立于待表示整数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos10.erdos_10.variants.gallagher": {
    "title": "素数与二次幂表示的 Gallagher 密度界",
    "field": "数论",
    "summary": "对每个 \\(\\varepsilon>0\\)，存在自然数 \\(k\\)，使可表示为一个素数与至多 \\(k\\) 个二次幂之和的自然数集合的下密度至少为 \\(1-\\varepsilon\\)。",
    "caution": "k 可以依赖 ε；密度接近 1 不保证所有充分大整数都可表示。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos10.erdos_10.variants.granville_soundararajan_odd": {
    "title": "Granville–Soundararajan 加法表示猜想",
    "field": "数论",
    "summary": "研究每个大于 \\(1\\) 的奇自然数能否表示为一个素数与至多三个二次幂之和，以及每个非零偶自然数能否表示为一个素数与至多四个二次幂之和。",
    "caution": "准确区分奇数的三项上界和偶数的四项上界。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos10.erdos_10.variants.grechuk_example": {
    "title": "Grechuk 的有限加法表示反例",
    "field": "数论",
    "summary": "考察整数 \\(1117175146\\)。所读 Lean 目标断言它不能表示为一个素数与至多三个二次幂之和。",
    "caution": "一个反例只能否定覆盖全部整数的三项上界，不能推出无穷多个例外。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos10.erdos_10.variants.two_pows": {
    "title": "偶整数的两个二次幂表示障碍",
    "field": "数论",
    "summary": "所读形式化目标断言：有无穷多个偶自然数不能写成一个素数与至多两个二次幂之和。",
    "caution": "这里的二次幂指数可以重复；不能以恰好两个二次幂替代至多两个。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos10.erdos_10.variants.grechuk": {
    "title": "偶整数的三个二次幂表示障碍",
    "field": "数论",
    "summary": "所读形式化目标断言：有无穷多个偶自然数不能表示为一个素数与至多三个二次幂之和。",
    "caution": "无限例外否定相应的最终全覆盖，但不排斥使用四项或更多项。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/10.lean"
  },
  "Erdos11.erdos_11": {
    "title": "埃尔德什第11题：无平方因子数与二次幂",
    "field": "数论",
    "summary": "研究每个充分大的奇自然数 \\(n\\) 是否都能写成 \\(n=k+2^\\ell\\)，其中 \\(k\\) 无平方因子，\\(\\ell\\in\\mathbb N\\)。",
    "caution": "充分大与所有大于 1 的奇数是不同量词。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.all_odd": {
    "title": "所有奇整数的无平方因子加法表示",
    "field": "数论",
    "summary": "对任意奇自然数 \\(n>1\\)，研究是否存在无平方因子自然数 \\(k\\) 和自然数 \\(\\ell\\)，使 \\(n=k+2^\\ell\\)。",
    "caution": "此命题强于仅要求充分大奇整数；单个反例即可否定它。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.not_four_dvd": {
    "title": "不被4整除的无平方因子加法表示",
    "field": "数论",
    "summary": "对于自然数 \\(n>1\\) 且 \\(4\\nmid n\\)，研究是否存在无平方因子自然数 \\(k\\) 和自然数 \\(\\ell\\)，使 \\(n=k+2^\\ell\\)。",
    "caution": "条件还包含模 4 余 2 的偶数，不能缩减为仅奇数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.two_pow_two": {
    "title": "无平方因子数与两个二次幂表示",
    "field": "数论",
    "summary": "对任意奇自然数 \\(n>1\\)，研究是否存在无平方因子自然数 \\(k\\) 与自然数 \\(\\ell,m\\)，使 \\(n=k+2^\\ell+2^m\\)。",
    "caution": "这里要求恰好两个二次幂，不应改写成至多两个。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.finite_bound1": {
    "title": "无平方因子加法表示的有限范围一",
    "field": "数论",
    "summary": "所读形式化目标为：对每个奇数 \\(1<n<10^7\\)，存在无平方因子自然数 \\(k\\) 与自然数 \\(\\ell\\)，使 \\(n=k+2^\\ell\\)。",
    "caution": "严格上界为 10 的七次幂；本站未重跑有限验证。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.finite_bound2": {
    "title": "无平方因子加法表示的有限范围二",
    "field": "数论",
    "summary": "所读形式化目标为：对每个奇数 \\(1<n<2^{50}\\)，存在无平方因子自然数 \\(k\\) 与自然数 \\(\\ell\\)，使 \\(n=k+2^\\ell\\)。",
    "caution": "有限区间上的结果不能直接推出无穷区间上的结论。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos11.erdos_11.variants.granville_soundararajan": {
    "title": "无平方因子表示与非 Wieferich 素数",
    "field": "数论",
    "summary": "假设每个大于 \\(1\\) 的奇自然数均可写成一个无平方因子数与一个二次幂之和，则满足 \\(2^p\\not\\equiv2\\pmod{p^2}\\) 的素数 \\(p\\) 有无穷多个。",
    "caution": "这是条件蕴涵；不得省略表示猜想作为前提。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/11.lean"
  },
  "Erdos12.erdos_12.parts.i": {
    "title": "埃尔德什第12题（i）：整除规避集合的平方根增长",
    "field": "数论",
    "summary": "称无限自然数集 \\(A\\) 为良好集合，若不存在两两不同的 \\(a,b,c\\in A\\) 满足 \\(a<b,\\ a<c,\\ a\\mid b+c\\)。研究是否存在良好集合使 \\(\\liminf_{N\\to\\infty}|A\\cap[1,N]|/\\sqrt N>0\\)。",
    "caution": "要求下极限为正，强于仅存在一列 N 使比例较大。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.parts.ii": {
    "title": "埃尔德什第12题（ii）：统一幂次稀疏界",
    "field": "数论",
    "summary": "对良好集合 \\(A\\) 采用第12题的整除规避定义。原问是否存在绝对常数 \\(c>0\\)，使每个良好集合都有无穷多个 \\(N\\) 满足 \\(|A\\cap[1,N]|<N^{1-c}\\)。所读 Lean 目标为此断言的否定。",
    "caution": "须保持全称集合量词及统一常数；本站不据源文件直接宣布反证成立。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.parts.iii": {
    "title": "埃尔德什第12题（iii）：倒数和收敛",
    "field": "数论",
    "summary": "对每个良好集合 \\(A\\)，研究级数 \\(\\sum_{n\\in A}1/n\\) 是否收敛，其中良好集合须无限且规避三元整除关系 \\(a\\mid b+c\\)（\\(a<b,a<c,b\\ne c\\)）。",
    "caution": "零密度不保证倒数和收敛；自然数中的 0 须依正式定义处理。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.variants.erdos_sarkozy_density_0": {
    "title": "整除规避集合的零密度",
    "field": "数论",
    "summary": "所读正式目标断言：任何良好集合 \\(A\\) 的自然密度为零。",
    "caution": "良好集合的定义包括无限性以及严格的三元整除规避条件。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.variants.erdos_sarkozy": {
    "title": "整除规避集合的任意慢稀疏性",
    "field": "数论",
    "summary": "给定趋于无穷的自然数值函数 \\(f\\)，存在良好集合 \\(A\\)，使无穷多个 \\(N\\) 满足 \\(|A\\cap[1,N]|>N/f(N)\\)。",
    "caution": "集合 A 可依赖 f；只要求在无穷多个指标成立，不是对全部充分大 N 成立。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.variants.example": {
    "title": "模4余3素数平方构造",
    "field": "数论",
    "summary": "取 \\(A=\\{p^2:p\\text{ 为素数},\\ p\\equiv3\\pmod4\\}\\)。所读形式化目标断言 A 为良好集合，且 \\(\\liminf_{N\\to\\infty}|A\\cap[1,N]|\\log N/\\sqrt N>0\\)。",
    "caution": "该下界含对数因子，不能直接当作正的平方根归一化下极限。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.variants.schoen": {
    "title": "两两互素整除规避集合的幂次上界",
    "field": "数论",
    "summary": "若良好集合 \\(A\\) 的元素两两互素，则存在 \\(C>0\\)，使无穷多个 \\(N\\) 满足 \\(|A\\cap[1,N]|\\le C N^{2/3}\\)。",
    "caution": "两两互素为附加条件；常数可依赖集合。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "Erdos12.erdos_12.variants.baier": {
    "title": "两两互素整除规避集合的对数改进",
    "field": "数论",
    "summary": "若良好集合 \\(A\\) 的元素两两互素，则存在 \\(C>0\\)，使无穷多个 \\(N\\) 满足 \\(|A\\cap[1,N]|\\le C N^{2/3}/\\log N\\)。",
    "caution": "注意对数在分母，且上界只要求无穷多个指标。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/12.lean"
  },
  "DedekindNumber.M_eq_M'": {
    "title": "单调布尔函数与反链计数相等",
    "field": "组合数学",
    "summary": "设 \\(M(n)\\) 计数 \\(n\\) 元单调布尔函数，\\(M'(n)\\) 计数 \\(n\\) 元集合幂集中的反链，则 \\(M(n)=M'(n)\\)。",
    "caution": "二者通过极小真集及向上闭包建立双射；这不是高效计算戴德金数的公式。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/Wikipedia/DedekindNumber.lean"
  },
  "Erdos13.erdos_13": {
    "title": "埃尔德什第13题：有限整除规避集合的大小",
    "field": "组合数论",
    "summary": "若 \\(A\\subseteq\\{1,\\ldots,N\\}\\) 中不存在满足 \\(a<\\min(b,c)\\) 且 \\(a\\mid b+c\\) 的三元组，则存在绝对常数 \\(C\\)，使 \\(|A|\\le N/3+C\\)。",
    "caution": "允许 b=c；与第12题要求两两不同的条件有区别。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/13.lean"
  },
  "Erdos13.erdos_13.variants.general": {
    "title": "有限整除规避集合的多项和推广",
    "field": "组合数论",
    "summary": "对每个自然数 \\(r\\)，考虑集合 \\(A\\subseteq\\{1,\\ldots,N\\}\\)。若任取 \\(a,b_1,\\ldots,b_r\\in A\\) 且所有 \\(b_i>a\\)，均有 \\(a\\nmid\\sum_i b_i\\)，则研究是否存在只依赖 r 的常数 C 使 \\(|A|\\le N/(r+1)+C\\)。",
    "caution": "各个 b_i 无需互异；注意常数的量词在 N 和 A 之前。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/13.lean"
  },
  "Erdos14.erdos_14.parts.i": {
    "title": "埃尔德什第14题（i）：非唯一二元和的下界",
    "field": "组合数论",
    "summary": "对自然数集 \\(A\\)，令 \\(B\\) 为恰有一种二元和表示的整数集合。研究是否对所有 \\(A\\) 及 \\(\\varepsilon>0\\)，都有 \\(|[1,N]\\setminus B|\\gg N^{1/2-\\varepsilon}\\)。",
    "caution": "包括无法表示和存在多种表示两种情形；表示的计数约定以源文件定义为准。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/14.lean"
  },
  "Erdos14.erdos_14.parts.ii": {
    "title": "埃尔德什第14题（ii）：非唯一二元和的平方根界",
    "field": "组合数论",
    "summary": "研究是否存在自然数集 \\(A\\)，使不能唯一表示为 A 中两个元素之和的整数，在 \\([1,N]\\) 中的数目为 \\(o(\\sqrt N)\\)。",
    "caution": "小 o 表示归一化比值趋于零，不只是某个固定常数上界。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/14.lean"
  },
  "Erdos15.erdos_15": {
    "title": "埃尔德什第15题：交错素数级数",
    "field": "解析数论",
    "summary": "设 \\(p_n\\) 为第 n 个素数，\\(p_1=2\\)。研究级数 \\(\\sum_{n=1}^{\\infty}(-1)^n n/p_n\\) 的部分和是否收敛于有限实数。",
    "caution": "普通部分和收敛不同于绝对收敛；Lean 的无条件 Summable 不适合替代此目标。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/15.lean"
  },
  "Erdos16.erdos_16": {
    "title": "埃尔德什第16题：素数与二次幂例外集结构",
    "field": "数论",
    "summary": "令 \\(E\\) 为不能表示成 \\(p+2^k\\) 的奇自然数集合。原问 E 能否表示成一个无限等差数列与一个零自然密度集合的并；所读 Lean 目标为该断言的否定。",
    "caution": "一个等差数列与多个等差数列的并是不同命题；不独立认证反证。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/16.lean"
  },
  "Erdos16.erdos_16.variant.romanoff": {
    "title": "Romanoff 型正下密度结论",
    "field": "数论",
    "summary": "能表示成 \\(p+2^k\\) 的奇自然数集合具有严格正的下密度，其中 p 为素数，k 为自然数。",
    "caution": "正下密度不等同于所有充分大的奇数均能表示。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/16.lean"
  },
  "Erdos16.erdos_16.variant.erdos": {
    "title": "素数加二次幂例外集的无限等差数列",
    "field": "数论",
    "summary": "存在自然数 \\(a,d\\)，\\(d>0\\)，使所有 \\(a+md\\)（\\(m\\in\\mathbb N\\)）都是不能表示成一个素数加一个二次幂的奇数。",
    "caution": "整个等差数列都须落在例外集中；不能仅验证有限前缀。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/16.lean"
  },
  "Erdos17.erdos_17": {
    "title": "埃尔德什第17题：簇素数的无限性",
    "field": "数论",
    "summary": "若素数 \\(p\\) 满足每个非负偶整数 \\(n\\le p-3\\) 都能写成两个不超过 p 的素数之差，则称其为簇素数。研究是否有无穷多个簇素数。",
    "caution": "允许差为零；减法在整数中解释。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/17.lean"
  },
  "Erdos17.erdos_17.variants.upper_BES": {
    "title": "簇素数计数函数的任意对数幂上界",
    "field": "解析数论",
    "summary": "记 \\(\\pi^{\\mathcal C}(x)\\) 为不超过 x 的簇素数个数。对任意 \\(A>0\\)，有 \\(\\pi^{\\mathcal C}(x)\\ll_A x/(\\log x)^A\\)。",
    "caution": "常数允许依赖 A；估计为渐近上界而非有限精确计数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/17.lean"
  },
  "Erdos17.erdos_17.variants.upper_Elsholtz": {
    "title": "簇素数计数函数的迭代对数指数界",
    "field": "解析数论",
    "summary": "对于 \\(0<c<1/8\\)，簇素数计数函数满足 \\(\\pi^{\\mathcal C}(x)\\ll x\\exp(-c(\\log\\log x)^2)\\)。所读 Lean 目标还要求一个对这些 c 统一的正大 O 常数。",
    "caution": "不应将开区间端点 c=1/8 自动纳入。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/17.lean"
  },
  "Erdos17.isClusterPrime_97_isLeast_non_cluster": {
    "title": "最小非簇素数的有限判定",
    "field": "数论",
    "summary": "所读形式化目标断言：\\(97\\) 是最小的非簇素数。",
    "caution": "必须证明 97 不满足定义并核对所有更小素数；本站未执行该判定。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/17.lean"
  },
  "Erdos18.erdos_18a": {
    "title": "埃尔德什第18题（a）：实用数的双对数界",
    "field": "数论",
    "summary": "称实用数 \\(m\\) 的 \\(h(m)\\) 为表示任意 \\(1\\le t\\le m\\) 所需最少互异正因数个数的最大值。研究是否存在 \\(C>0\\)，使无穷多个实用数满足 \\(h(m)<(\\log\\log m)^C\\)。",
    "caution": "需使用互异因数；不是因数总数的估计。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/18.lean"
  },
  "Erdos18.erdos_18b": {
    "title": "阶乘实用数的次幂增长猜想",
    "field": "数论",
    "summary": "对每个 \\(\\varepsilon>0\\)，研究是否对充分大的 \\(n\\) 有 \\(h(n!)<n^\\varepsilon\\)，其中 \\(h\\) 为最坏情形下的最少互异因数表示数。",
    "caution": "充分大阈值可以依赖 ε。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/18.lean"
  },
  "Erdos18.erdos_18c": {
    "title": "阶乘实用数的多对数界",
    "field": "数论",
    "summary": "研究是否存在 \\(C>0\\)，使所有充分大的 \\(n\\) 满足 \\(h(n!)<(\\log n)^C\\)。",
    "caution": "强于对任意正幂的最终上界。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/18.lean"
  },
  "Erdos18.erdos_18_upper_bound": {
    "title": "阶乘实用数的线性上界",
    "field": "数论",
    "summary": "正式陈述要求对充分大的 \\(n\\) 有 \\(h(n!)<n\\)。",
    "caution": "以源定理的最终成立量词为准，不扩张为所有 n。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/18.lean"
  },
  "Erdos18.erdos_18_vose": {
    "title": "Vose 的实用数平方根对数界",
    "field": "数论",
    "summary": "存在 \\(C>0\\)，使无穷多个实用数 \\(m\\) 满足 \\(h(m)<C\\sqrt{\\log m}\\)。",
    "caution": "存在无穷多个例子不等于所有实用数都满足。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/18.lean"
  },
  "Erdos19.erdos_19": {
    "title": "埃尔德什–法伯–洛瓦兹染色问题",
    "field": "图论",
    "summary": "设图 \\(G\\) 是 \\(n\\) 个完全图 \\(K_n\\) 的并，任意两团至多共用一个顶点，且顶点均属于这些团。研究 \\(\\chi(G)=n\\)。",
    "caution": "不是任意 n 个团的并；已知至少需要 n 种颜色。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/19.lean"
  },
  "Erdos19.erdos_19.variants.lt_ten": {
    "title": "EFL 染色问题的小阶情形",
    "field": "图论",
    "summary": "在上述团配置中，若 \\(n<10\\)，目标为 \\(\\chi(G)=n\\)。",
    "caution": "有限阶结论不直接证明所有阶数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/19.lean"
  },
  "Erdos19.erdos_19.variants.kahn": {
    "title": "EFL 染色的渐近上界",
    "field": "图论",
    "summary": "对任意 \\(\\varepsilon>0\\)，充分大的 \\(n\\) 下任意上述配置均可用 \\(\\lfloor(1+\\varepsilon)n\\rfloor\\) 种颜色染色。",
    "caution": "渐近上界不是精确等式。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/19.lean"
  },
  "Erdos19.erdos_19.variants.large_n": {
    "title": "EFL 染色的充分大阶数结论",
    "field": "图论",
    "summary": "正式陈述为：对所有充分大的 \\(n\\)，每个上述团配置满足 \\(\\chi(G)=n\\)。",
    "caution": "仅记录该形式化目标，不据此消除所有有限小阶例外。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/19.lean"
  },
  "Erdos20.erdos_20": {
    "title": "埃尔德什第20题：向日葵猜想",
    "field": "组合数学",
    "summary": "记 \\(f(n,k)\\) 为保证 \\(n\\) 元集合族含有 \\(k\\) 个成员组成的向日葵所需的最小规模阈值。研究对每个 \\(k\\) 是否存在底数 \\(c_k\\)，使 \\(f(n,k)<c_k^n\\) 对所有 \\(n>0\\) 成立。",
    "caution": "向日葵要求任意两成员交集相同；底数不得依赖 n。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/20.lean"
  },
  "Erdos20.erdos_20.variants.erdos_rado_bound": {
    "title": "向日葵阈值的阶乘上界",
    "field": "组合数学",
    "summary": "对 \\(n>0,k\\ge2\\)，正式目标为 \\(f(n,k)\\le(k-1)^n n!+1\\)。",
    "caution": "严格超过阶乘项才由此阈值保证存在向日葵。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/20.lean"
  },
  "Erdos21.erdos_21": {
    "title": "埃尔德什–洛瓦兹相交族的线性规模",
    "field": "组合数学",
    "summary": "令 \\(f(n)\\) 为最小的两两相交 n 元集合族规模，且任意至多 \\(n-1\\) 元的集合均与某个成员不交。目标为 \\(f(n)=O(n)\\)。",
    "caution": "相交族的横截数条件不可省略；这是规模最小化。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/21.lean"
  },
  "Erdos21.erdos_21.variants.lower": {
    "title": "相交族规模的线性下界",
    "field": "组合数学",
    "summary": "上述 \\(f(n)\\) 满足 \\(f(n)\\ge 8n/3-3\\)。",
    "caution": "是下界而非精确规模公式。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/21.lean"
  },
  "Erdos21.erdos_21.variants.three_n": {
    "title": "相交族规模的三倍渐近猜想",
    "field": "组合数学",
    "summary": "研究 \\(f(n)=3n+O(1)\\) 是否成立，即充分大的 \\(n\\) 下 \\(|f(n)-3n|\\le C\\)。",
    "caution": "同一个常数要控制双向误差。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/21.lean"
  },
  "Erdos21.erdos_21.variants.small_values": {
    "title": "相交族规模的前五个精确值",
    "field": "组合数学",
    "summary": "所读目标列出 \\(f(1)=1,f(2)=3,f(3)=6,f(4)=9,f(5)=13\\)。",
    "caution": "每个等式均需要存在构造和最小性证明；本站未重验。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/21.lean"
  },
  "Erdos22.erdos_22": {
    "title": "埃尔德什第22题：Ramsey–Turán 稠密图构造",
    "field": "图论",
    "summary": "对每个 \\(\\varepsilon>0\\) 及充分大的 \\(n\\)，目标为存在无 \\(K_4\\) 的 n 顶点图 \\(G\\)，且 \\(\\alpha(G)\\le\\varepsilon n,\\ e(G)\\ge n^2/8\\)。",
    "caution": "独立数与边数必须在同一图上同时满足。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/22.lean"
  },
  "Erdos22.erdos_22.variants.szemeredi_upper": {
    "title": "无四团图的 Ramsey–Turán 上界",
    "field": "图论",
    "summary": "任意 \\(\\varepsilon>0\\)，存在 \\(\\delta>0\\)，使充分大的 n 下，若 n 顶点图无 \\(K_4\\) 且 \\(\\alpha(G)\\le\\delta n\\)，则 \\(e(G)\\le(1/8+\\varepsilon)n^2\\)。",
    "caution": "δ 可依赖 ε；不能对任意独立数直接应用。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/22.lean"
  },
  "Erdos22.erdos_22.variants.bollobas_erdos_lower": {
    "title": "无四团图的近极值构造",
    "field": "图论",
    "summary": "对任意 \\(\\varepsilon,\\delta>0\\)，充分大的 n 下存在无 \\(K_4\\) 的图，使 \\(\\alpha(G)\\le\\delta n,\\ e(G)\\ge(1/8-\\varepsilon)n^2\\)。",
    "caution": "下界构造与上界定理方向相反。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/22.lean"
  },
  "Erdos22.erdos_22.variants.fox_loh_zhao": {
    "title": "Ramsey–Turán 构造的独立数定量界",
    "field": "图论",
    "summary": "存在 \\(C>0\\)，充分大的 n 下有无 \\(K_4\\) 图，边数至少 \\(n^2/8\\)，独立数至多 \\(Cn(\\log\\log n)^{3/2}/\\sqrt{\\log n}\\)。",
    "caution": "分母为对数的平方根，不是迭代对数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/22.lean"
  },
  "Erdos23.erdos_23": {
    "title": "埃尔德什第23题：无三角形图的二部化",
    "field": "图论",
    "summary": "研究每个 \\(5n\\) 顶点的无三角形简单图是否均可通过删除至多 \\(n^2\\) 条边变成二部图。",
    "caution": "仅删边且保留顶点；不是删顶点或添加边。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/23.lean"
  },
  "Erdos23.erdos_23.variants.n5": {
    "title": "25顶点无三角形图的二部化上界",
    "field": "图论",
    "summary": "目标为任意 25 顶点无三角形图均存在二部子图，至多舍弃 25 条原边。",
    "caution": "是 n=5 的特例。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/23.lean"
  },
  "Erdos23.erdos_23.variants.n5_tight": {
    "title": "25顶点二部化界的最优性",
    "field": "图论",
    "summary": "目标为存在一个 25 顶点无三角形图，任何二部子图均至少舍弃 25 条边。平衡五边形扩张是相应构造。",
    "caution": "要证明所有二部子图的删边下界，而不只是某个划分。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/23.lean"
  },
  "Erdos23.blowupC5_tight": {
    "title": "五边形平衡扩张的删边下界",
    "field": "图论",
    "summary": "将五边形每个顶点替换为 n 个独立顶点，相邻部分完全连接。对 \\(n>0\\)，任何二部子图至少缺少 \\(n^2\\) 条边。",
    "caution": "该例证明候选通用上界不能改小，不证明其普遍成立。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/23.lean"
  },
  "Erdos24.erdos_24": {
    "title": "埃尔德什第24题：无三角形图中的五圈数",
    "field": "图论",
    "summary": "对于任意 \\(5n\\) 顶点无三角形简单图，目标为五边形 \\(C_5\\) 的副本数不超过 \\(n^5\\)。",
    "caution": "副本计数不等于带标号嵌入数；需保持源 copyCount 定义。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/24.lean"
  },
  "Erdos25.erdos_25": {
    "title": "埃尔德什第25题：同余规避集的对数密度",
    "field": "数论",
    "summary": "令 \\(0<n_1<n_2<\\cdots\\)，每个模数配有剩余类 \\(a_i\\bmod n_i\\)。令 \\(A\\) 包含满足对所有 i 均有 \\(x<n_i\\) 或 \\(x\\not\\equiv a_i\\pmod{n_i}\\) 的自然数。研究 A 的对数密度是否存在。",
    "caution": "保留 x 与模数的截断条件；对数密度不同于自然密度。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/25.lean"
  },
  "Erdos26.erdos_26": {
    "title": "埃尔德什第26题：倒数和发散序列的平移倍数集",
    "field": "数论",
    "summary": "称严格递增自然数列 \\(A\\) 为厚序列，若其倒数和发散。原问能否平移 A 使其倍数集自然密度为 1；所读 Lean 目标为该全称断言的否定，平移量取自然数。",
    "caution": "倍数集是所有成员倍数的并；不把原题 k≥1 与形式化允许零平移混为一谈。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/26.lean"
  },
  "Erdos26.erdos_26.variants.rusza": {
    "title": "倒数和收敛序列的平移反例",
    "field": "数论",
    "summary": "目标为存在严格递增、倒数和收敛的自然数列 A，使任意自然数平移 \\(k\\) 后，\\(A+k\\) 的倍数集都不具有自然密度 1。",
    "caution": "须排除全部平移，而非只排除原序列。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/26.lean"
  },
  "Erdos26.erdos_26.variants.tenenbaum": {
    "title": "Tenenbaum 近全密度平移问题",
    "field": "数论",
    "summary": "原问对每个厚的严格递增自然数列 A 及每个 \\(\\varepsilon>0\\)，是否存在平移使倍数集下密度至少 \\(1-\\varepsilon\\)。所读形式化目标是否定该全称命题。",
    "caution": "平移可依赖 ε；下密度与密度存在不可互换。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/26.lean"
  },
  "Erdos28.erdos_28": {
    "title": "埃尔德什–图兰加法基表示函数猜想",
    "field": "组合数论",
    "summary": "若 \\(A\\subseteq\\mathbb N\\) 且 \\(A+A\\) 的补集有限，研究其二元加法表示函数 \\(r_A(n)\\) 是否满足 \\(\\limsup_{n\\to\\infty}r_A(n)=+\\infty\\)。",
    "caution": "需按源 sumRep 计数约定；表示数无界不等于趋于无穷。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/28.lean"
  },
  "Erdos29.erdos_29": {
    "title": "表示数次幂增长的二阶加法基",
    "field": "组合数论",
    "summary": "目标为存在 \\(A\\subseteq\\mathbb N\\)，使 \\(A+A=\\mathbb N\\)，且对每个 \\(\\varepsilon>0\\)，\\(r_A(n)=o(n^\\varepsilon)\\)。",
    "caution": "原问题还强调显式构造；存在性形式本身没有编码构造算法。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/29.lean"
  },
  "Erdos30.erdos_30": {
    "title": "埃尔德什第30题：Sidon 集最大规模的误差项",
    "field": "组合数论",
    "summary": "记 \\(h(N)\\) 为 \\(\\{1,\\ldots,N\\}\\) 中 Sidon 集的最大基数。研究对任意 \\(\\varepsilon>0\\) 是否有 \\(h(N)=\\sqrt N+O_\\varepsilon(N^\\varepsilon)\\)。",
    "caution": "Sidon 条件保证无序二元和唯一；双向误差与单向上界不同。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.O_one": {
    "title": "Sidon 集规模的有界误差猜想",
    "field": "组合数论",
    "summary": "研究 \\(h(N)=\\sqrt N+O(1)\\) 是否成立。",
    "caution": "固定误差界强于任意小正幂误差界。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.erdos_turan": {
    "title": "Erdős–Turán 的 Sidon 集上界",
    "field": "组合数论",
    "summary": "存在常数 C，充分大的 N 下 \\(h(N)\\le\\sqrt N+CN^{1/4}\\)。",
    "caution": "不能由单侧上界写成等式加大 O。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.lindstrom": {
    "title": "Lindström 的显式 Sidon 集上界",
    "field": "组合数论",
    "summary": "对所有自然数 N，\\(h(N)\\le\\sqrt N+N^{1/4}+1\\)。",
    "caution": "保留末尾常数 1 及所有 N 的量词。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.balogh_furedi_roy": {
    "title": "Sidon 集上界的0.998系数改进",
    "field": "组合数论",
    "summary": "对充分大的 N，\\(h(N)\\le\\sqrt N+0.998N^{1/4}\\)。",
    "caution": "系数乘在四次根项上；不是主项系数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.obryant": {
    "title": "Sidon 集上界的0.99703系数改进",
    "field": "组合数论",
    "summary": "对充分大的 N，\\(h(N)\\le\\sqrt N+0.99703N^{1/4}\\)。",
    "caution": "原系数需精确保留。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.carter_hunter_obryant": {
    "title": "Sidon 集上界的0.98183系数改进",
    "field": "组合数论",
    "summary": "存在常数 C，充分大的 N 下 \\(h(N)\\le\\sqrt N+0.98183N^{1/4}+C\\)。",
    "caution": "加性常数不可直接删除。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.singer": {
    "title": "Singer 构造的 Sidon 集下界",
    "field": "组合数论",
    "summary": "对每个 \\(\\varepsilon>0\\)，充分大的 N 下 \\(h(N)\\ge(1-\\varepsilon)\\sqrt N\\)。",
    "caution": "这是下界；构造适用的参数需随原证明核对。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.isEquivalent_sqrt": {
    "title": "Sidon 集规模的渐近等价",
    "field": "组合数论",
    "summary": "正式目标为 \\(h(N)\\sim\\sqrt N\\)，即 \\(h(N)/\\sqrt N\\to1\\)。",
    "caution": "渐近等价并不提供有界的加性误差。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.elementary_difference_count": {
    "title": "Sidon 集的正差计数界",
    "field": "组合数论",
    "summary": "若 Sidon 集 \\(A\\subseteq\\{0,\\ldots,N\\}\\)，则 \\(|A|(|A|-1)\\le2N\\)。",
    "caution": "通过正差互异计数；包含零的区间与 h 的区间不同。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.distinct_sums_card": {
    "title": "Sidon 集的和集精确基数",
    "field": "组合数论",
    "summary": "对有限 Sidon 集 A，\\(|A+A|=|A|(|A|+1)/2\\)。",
    "caution": "计入相同元素的和；不重复计数交换次序。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos30.erdos_30.variants.erdos_turan_counting": {
    "title": "Sidon 集的二元和计数上界",
    "field": "组合数论",
    "summary": "若 Sidon 集 \\(A\\subseteq\\{0,\\ldots,N\\}\\)，则 \\(|A|(|A|+1)/2\\le2N+1\\)。",
    "caution": "和集包含于 0 至 2N，端点均计入。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/30.lean"
  },
  "Erdos31.erdos_31": {
    "title": "埃尔德什第31题：零密度加法补集",
    "field": "组合数论",
    "summary": "对每个无限自然数集 A，存在自然密度为零的自然数集 B，使 \\(A+B\\) 包含所有充分大的自然数。",
    "caution": "B 可依赖 A；零密度不意味着 B 有限。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/31.lean"
  },
  "Erdos32.erdos_32": {
    "title": "埃尔德什第32题：素数的稀疏加法补集",
    "field": "组合数论",
    "summary": "研究是否存在自然数集 A，使每个充分大的整数为 \\(p+a\\)（p 素数，a∈A），且 \\(|A\\cap[1,N]|=o((\\log N)^2)\\)。",
    "caution": "小 o 强于平方对数大 O。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/32.lean"
  },
  "Erdos32.erdos_32.variants.log_squared": {
    "title": "素数加法补集的平方对数上界",
    "field": "组合数论",
    "summary": "目标为存在素数加法补集 A，使 \\(|A\\cap[1,N]|=O((\\log N)^2)\\)。",
    "caution": "要求覆盖所有充分大整数，并控制同一个 A 的计数函数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/32.lean"
  },
  "Erdos32.erdos_32.variants.liminf_gt_one": {
    "title": "素数加法补集的对数下极限",
    "field": "组合数论",
    "summary": "每个素数加法补集 A 满足 \\(\\liminf_{N\\to\\infty}|A\\cap[1,N]|/\\log N>1\\)。",
    "caution": "严格大于 1；不等于给出明确统一的超出量。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/32.lean"
  },
  "Erdos32.erdos_32.variants.log_bound": {
    "title": "素数加法补集的对数级猜想",
    "field": "组合数论",
    "summary": "研究是否存在素数加法补集 A，使 \\(|A\\cap[1,N]|=O(\\log N)\\)。",
    "caution": "比平方对数界强；对数底改变只影响常数。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/32.lean"
  },
  "Erdos32.erdos_32.variants.ruzsa": {
    "title": "素数加法补集的 Ruzsa 下界",
    "field": "组合数论",
    "summary": "每个素数加法补集 A 满足 \\(\\liminf_{N\\to\\infty}|A\\cap[1,N]|/\\log N\\ge e^\\gamma\\)，其中 γ 为 Euler–Mascheroni 常数。",
    "caution": "指数常数 e^γ 不可替换为 γ 或 e。",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/32.lean"
  },
  "Erdos33.erdos_33": {
    "title": "平方数的加法补集：最小渐近常数",
    "field": "组合数论",
    "summary": "设 \\(A\\subseteq\\mathbb N\\)，使每个自然数均可写成 \\(n^2+a\\)，其中 \\(a\\in A,n\\ge0\\)。求 \\(\\limsup_{N\\to\\infty}|A\\cap\\{1,\\ldots,N\\}|/\\sqrt N\\) 在所有这类 A 上的下确界。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/33.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos33.erdos_33.variants.one_mem_lowerBounds": {
    "title": "平方数加法补集：严格下界",
    "field": "组合数论",
    "summary": "在满足第33题加法基条件的所有自然数集 A 中，\\(\\inf_A\\limsup_{N\\to\\infty}|A\\cap\\{1,\\ldots,N\\}|/\\sqrt N>1\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/33.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos33.erdos_33.variants.vanDoorn": {
    "title": "平方数加法补集：van Doorn 上界",
    "field": "组合数论",
    "summary": "在满足第33题加法基条件的所有自然数集 A 中，\\(\\inf_A\\limsup_{N\\to\\infty}|A\\cap\\{1,\\ldots,N\\}|/\\sqrt N\\le 2\\varphi^{5/2}\\)，其中 \\(\\varphi=(1+\\sqrt5)/2\\) 为黄金比例。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/33.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos34.erdos_34": {
    "title": "排列的不同连续和",
    "field": "组合数学",
    "summary": "对于 \\(\\{1,\\ldots,n\\}\\) 的任意排列 \\(\\pi\\in S_n\\)，令 \\(S(\\pi)\\) 表示形如 \\(\\sum_{u\\le i\\le v}\\pi(i)\\) 的不同连续和的个数。原问是否对所有排列有一致的 \\(S(\\pi)=o(n^2)\\)；形式化目标为否定：不存在对每个正数 \\(c\\) 都能找到 \\(N\\)，使全部 \\(n\\ge N\\) 及其排列满足 \\(S(\\pi)<cn^2\\) 的性质。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/34.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos35.erdos_35": {
    "title": "Schnirelmann 密度的加法基增长",
    "field": "组合数论",
    "summary": "设 \\(B\\subseteq\\mathbb N\\) 是阶数为 \\(k\\) 的加法基且 \\(0\\in B\\)。对于任意 \\(A\\subseteq\\mathbb N\\)，令 \\(\\alpha=d_s(A)\\)，其中 \\(d_s(A)=\\inf_{N\\ge1}|A\\cap\\{1,\\ldots,N\\}|/N\\) 是 Schnirelmann 密度。证明 \\(d_s(A+B)\\ge\\alpha+\\alpha(1-\\alpha)/k\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/35.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos35.erdos_35.variants.plunnecke": {
    "title": "Plünnecke 的密度增长不等式",
    "field": "组合数论",
    "summary": "若 \\(B\\subseteq\\mathbb N\\) 是阶数为 \\(k\\) 的加法基且 \\(0\\in B\\)，则对每个满足 \\(d_s(A)>0\\) 的 \\(A\\subseteq\\mathbb N\\)，有 \\(d_s(A+B)\\ge d_s(A)^{1-1/k}\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/35.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.M_one": {
    "title": "最小重叠问题：一阶值",
    "field": "组合数论",
    "summary": "将 \\(\\{1,\\ldots,2n\\}\\) 划分成各含 n 个元素的两个集合 A、B。令 \\(M(n)\\) 为所有此类划分中 \\(\\max_{k\\in\\mathbb Z}|\\{(a,b)\\in A\\times B:a-b=k\\}|\\) 的最小值。证明 \\(M(1)=1\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.M_two": {
    "title": "最小重叠问题：二阶值",
    "field": "组合数论",
    "summary": "按第36题的平衡划分最小重叠函数 \\(M\\) 的定义，证明 \\(M(2)=1\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.M_three": {
    "title": "最小重叠问题：三阶值",
    "field": "组合数论",
    "summary": "按第36题的平衡划分最小重叠函数 \\(M\\) 的定义，证明 \\(M(3)=2\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.M_four": {
    "title": "最小重叠问题：四阶值",
    "field": "组合数论",
    "summary": "按第36题的平衡划分最小重叠函数 \\(M\\) 的定义，证明 \\(M(4)=2\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.M_five": {
    "title": "最小重叠问题：五阶值",
    "field": "组合数论",
    "summary": "按第36题的平衡划分最小重叠函数 \\(M\\) 的定义，证明 \\(M(5)=3\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.lower.erdos_1955": {
    "title": "最小重叠常数的四分之一下界",
    "field": "组合数论",
    "summary": "证明 \\(\\frac14\\le\\liminf_{N\\to\\infty}M(N)/N\\)，其中 M 为第36题的最小重叠函数。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.lower.scherk_1955": {
    "title": "最小重叠常数的 Scherk 下界",
    "field": "组合数论",
    "summary": "证明 \\(1-1/\\sqrt2<\\liminf_{N\\to\\infty}M(N)/N\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.lower.swierczkowski_1958": {
    "title": "最小重叠常数的 Świerczkowski 下界",
    "field": "组合数论",
    "summary": "证明 \\((4-\\sqrt6)/5<\\liminf_{N\\to\\infty}M(N)/N\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.lower.haugland_1996": {
    "title": "最小重叠常数的 Haugland 下界",
    "field": "组合数论",
    "summary": "证明 \\(\\sqrt{4-\\sqrt{15}}<\\liminf_{N\\to\\infty}M(N)/N\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.lower.white_2022": {
    "title": "最小重叠常数的 White 下界",
    "field": "组合数论",
    "summary": "证明 \\(0.379005\\le\\liminf_{N\\to\\infty}M(N)/N\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.upper.erdos_1955": {
    "title": "最小重叠常数的二分之一上界",
    "field": "组合数论",
    "summary": "证明 \\(\\limsup_{N\\to\\infty}M(N)/N\\le1/2\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos36.minimum_overlap.variants.upper.MRS_1956": {
    "title": "最小重叠常数的五分之二上界",
    "field": "组合数论",
    "summary": "证明 \\(\\limsup_{N\\to\\infty}M(N)/N\\le2/5\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/36.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos38.erdos_38": {
    "title": "非加法基集合的单次平移密度增长",
    "field": "组合数论",
    "summary": "是否存在自然数集 B（不是弱加法基），以及实函数 f，使 \\(0<\\alpha<1\\) 时 \\(f(\\alpha)>0\\)，且对每个自然数集 A（Schnirelmann 密度为 \\(\\alpha\\)）及每个 N，存在 \\(b\\in B\\)，使 \\(|(A\\cup(A+b))\\cap\\{1,\\ldots,N\\}|\\ge(\\alpha+f(\\alpha))N\\)？此处弱加法基指每个自然数可表示为某个固定上界数量以内的集合元素之和。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/38.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos39.erdos_39": {
    "title": "无限 Sidon 集的计数增长",
    "field": "组合数论",
    "summary": "是否存在无限 Sidon 集 \\(A\\subseteq\\mathbb N\\)，使对每个 \\(\\varepsilon>0\\) 均有 \\(|A\\cap\\{1,\\ldots,N\\}|\\gg_\\varepsilon N^{1/2-\\varepsilon}\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/39.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos40.erdos_40": {
    "title": "加法表示函数无界的密度阈值",
    "field": "组合数论",
    "summary": "对于哪些趋于无穷的函数 \\(g:\\mathbb N\\to\\mathbb R\\)，下述蕴涵对每个自然数集 A 成立：若 \\(|A\\cap\\{1,\\ldots,N\\}|\\gg\\sqrt N/g(N)\\)，则 \\(\\limsup_{n\\to\\infty}(1_A*1_A)(n)=\\infty\\)？求这些函数所构成的集合。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/40.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos40.erdos_40.variants.weaker": {
    "title": "加法表示函数无界的弱阈值问题",
    "field": "组合数论",
    "summary": "是否存在至少一个满足 \\(g(N)\\to\\infty\\) 的函数，使得对任意自然数集 A，若 \\(|A\\cap\\{1,\\ldots,N\\}|\\gg\\sqrt N/g(N)\\)，则 \\(\\limsup_{n\\to\\infty}(1_A*1_A)(n)=\\infty\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/40.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos40.erdos_40.variants.implies_erdos_28": {
    "title": "密度阈值蕴涵二阶加法基猜想",
    "field": "组合数论",
    "summary": "设函数 g 趋于无穷，并具有第40题的蕴涵性质。证明第28题的结论：任何和集 \\(A+A\\) 余集有限的自然数集 A，其二元和表示函数的上极限为无穷。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/40.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos41.erdos_41": {
    "title": "三元和唯一集合的下极限",
    "field": "组合数论",
    "summary": "设无限自然数集 A 中的任意三元和 \\(a+b+c\\) 除交换次序造成的重合外均不同，允许重复取同一元素。是否有 \\(\\liminf_{N\\to\\infty}|A\\cap\\{1,\\ldots,N\\}|/N^{1/3}=0\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/41.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos41.erdos_41.variants.pairwise": {
    "title": "二元和唯一集合的下极限",
    "field": "组合数论",
    "summary": "若无限自然数集 A 中任意二元和 \\(a+b\\) 除交换次序造成的重合外均不同，则证明 \\(\\liminf_{N\\to\\infty}|A\\cap\\{1,\\ldots,N\\}|/\\sqrt N=0\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/41.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos42.erdos_42": {
    "title": "极大 Sidon 集的差集规避",
    "field": "组合数论",
    "summary": "设 \\(M\\ge1\\)，N 相对于 M 充分大。对于 \\(\\{1,\\ldots,N\\}\\) 中每个极大 Sidon 集 A，是否都存在另一个 Sidon 集 \\(B\\subseteq\\{1,\\ldots,N\\}\\)，满足 \\(|B|=M\\) 且 \\((A-A)\\cap(B-B)=\\{0\\}\\)？差集按照源 Lean 的自然数减法解释。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/42.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos42.erdos_42.variants.constructive": {
    "title": "极大 Sidon 集差集规避的统一阈值",
    "field": "组合数论",
    "summary": "是否存在函数 \\(f:\\mathbb N\\to\\mathbb N\\)，使对任意 \\(M\\ge1,N\\ge f(M)\\) 及区间 \\(\\{1,\\ldots,N\\}\\) 中的极大 Sidon 集 A，均存在该区间中的 Sidon 集 B，满足 \\(|B|=M\\) 且 \\((A-A)\\cap(B-B)=\\{0\\}\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/42.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos43.erdos_43.parts.i": {
    "title": "差集不交 Sidon 集的二元计数界",
    "field": "组合数论",
    "summary": "设 f(N) 为区间 \\(\\{1,\\ldots,N\\}\\) 中 Sidon 集的最大大小。若 A、B 是该区间内的 Sidon 集，且 \\((A-A)\\cap(B-B)=\\{0\\}\\)，原问是否对充分大的 N 一致有 \\(\\binom{|A|}{2}+\\binom{|B|}{2}\\le\\binom{f(N)}{2}+O(1)\\)。正式目标为此断言的否定。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/43.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos43.erdos_43.parts.ii": {
    "title": "等大小 Sidon 集的强化计数界",
    "field": "组合数论",
    "summary": "若 A、B 是 \\(\\{1,\\ldots,N\\}\\) 中大小相等的 Sidon 集，且 \\((A-A)\\cap(B-B)=\\{0\\}\\)，原问是否存在 \\(c>0\\) 与趋于零的误差项，使充分大的 N 下 \\(\\binom{|A|}{2}+\\binom{|B|}{2}\\le(1-c+o(1))\\binom{f(N)}{2}\\)。正式目标为此断言的否定。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/43.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.maxSidonSubsetCard_icc_bound": {
    "title": "有限 Sidon 集的平方根上界",
    "field": "组合数论",
    "summary": "对于 \\(N\\ge1\\)，证明区间 \\(\\{1,\\ldots,N\\}\\) 中 Sidon 集的最大大小不超过 \\(2\\sqrt N\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.erdos_44": {
    "title": "任意 Sidon 集的近最优扩张",
    "field": "组合数论",
    "summary": "设 \\(N\\ge1\\)，A 为 \\(\\{1,\\ldots,N\\}\\) 中任意 Sidon 集。对每个 \\(\\varepsilon>0\\)，是否存在 \\(M>N\\) 与 \\(B\\subseteq\\{N+1,\\ldots,M\\}\\)，使 \\(A\\cup B\\) 仍为 Sidon 集，且 \\(|A\\cup B|\\ge(1-\\varepsilon)\\sqrt M\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.erdos_44.variants.empty_start": {
    "title": "从空集出发的近最优 Sidon 构造",
    "field": "组合数论",
    "summary": "对任意 \\(\\varepsilon>0\\)，充分大的 M 下存在 \\(A\\subseteq\\{1,\\ldots,M\\}\\)，使 A 为 Sidon 集且 \\(|A|\\ge(1-\\varepsilon)\\sqrt M\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.example_sidon_set": {
    "title": "有限 Sidon 集的具体例子",
    "field": "组合数论",
    "summary": "证明 \\(\\{1,2,4,8,13\\}\\) 为 Sidon 集。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.sidon_set_lower_bound": {
    "title": "Sidon 集的平方根下界",
    "field": "组合数论",
    "summary": "对于 \\(N\\ge1\\)，证明存在 \\(A\\subseteq\\{1,\\ldots,N\\}\\)，使 A 为 Sidon 集且 \\(|A|\\ge\\sqrt N/2\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos44.greedy_sidon_construction": {
    "title": "贪心 Sidon 集的立方根下界",
    "field": "组合数论",
    "summary": "对于 \\(N\\ge1\\)，证明存在 \\(A\\subseteq\\{1,\\ldots,N\\}\\)，使 A 为 Sidon 集且 \\(N\\le |A|^3\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/44.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos45.erdos_45": {
    "title": "真因数染色中的单位分数和",
    "field": "数论",
    "summary": "设 \\(k\\ge2\\)。是否存在自然数 n，使其大于1且小于 n 的正因数所组成的集合 D 在任意 k 色染色下均包含单色子集 \\(D'\\)，满足 \\(\\sum_{d\\in D'}1/d=1\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/45.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos46.erdos_46": {
    "title": "有限染色中的单色单位分数表示",
    "field": "数论",
    "summary": "对于自然数的任意有限染色，是否存在有限集合 S，其中每个 \\(n\\in S\\) 满足 \\(n\\ge2\\)，所有元素同色，且 \\(\\sum_{n\\in S}1/n=1\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/46.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos46.erdos_46.variants.infinitely_many_disjoint": {
    "title": "无穷多个不交单色单位分数表示",
    "field": "数论",
    "summary": "对于自然数的任意有限染色，证明存在两两不交的有限集合序列 \\((S_i)_{i\\in\\mathbb N}\\)，使每个 \\(S_i\\) 的元素均至少为2、同色且 \\(\\sum_{n\\in S_i}1/n=1\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/46.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos46.erdos_46.variants.positive_rat": {
    "title": "任意正有理数的单色单位分数表示",
    "field": "数论",
    "summary": "对自然数的任意有限染色及任意正有理数 q，是否存在有限集合 S，其中所有元素至少为2且同色，并满足 \\(\\sum_{n\\in S}1/n=q\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/46.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos47.erdos_47": {
    "title": "倒数和具有对数下界的子集表示",
    "field": "数论",
    "summary": "设 \\(\\delta>0\\)，N 相对于 δ 充分大。若 \\(A\\subseteq\\{1,\\ldots,N\\}\\) 满足 \\(\\sum_{a\\in A}1/a>\\delta\\log N\\)，是否必有子集 \\(S\\subseteq A\\)，使 \\(\\sum_{n\\in S}1/n=1\\)？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/47.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos48.erdos_48": {
    "title": "Euler 函数与因数和相等",
    "field": "数论",
    "summary": "是否存在无穷多个自然数有序对 \\((n,m)\\)，使 \\(\\varphi(n)=\\sigma_1(m)\\)，其中 \\(\\varphi\\) 为 Euler 函数，\\(\\sigma_1\\) 为正因数之和？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/48.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos49.erdos_49": {
    "title": "Euler 函数严格递增子集的规模",
    "field": "数论",
    "summary": "令 f(N) 为 \\(\\{1,\\ldots,N\\}\\) 中按元素递增排列时 Euler 函数值严格递增的子集最大大小。对每个 \\(\\varepsilon>0\\)，证明充分大的 N 下 \\(f(N)\\le(1+\\varepsilon)\\pi(N)\\)，其中 \\(\\pi(N)\\) 为不超过 N 的素数个数。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/49.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos49.erdos_49.variants.little_o": {
    "title": "Euler 函数严格递增子集的零比例",
    "field": "数论",
    "summary": "证明第49题定义的最大大小满足 \\(f(N)=o(N)\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/49.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos49.erdos_49.variants.tao": {
    "title": "Euler 函数非递减子集的定量上界",
    "field": "数论",
    "summary": "令 g(N) 为区间 \\(\\{1,\\ldots,N\\}\\) 中按元素递增排列时 Euler 函数值非递减的子集最大大小。证明存在 \\(C\\ge0\\)，使所有 \\(N\\ge10\\) 满足 \\(g(N)\\le[1+C(\\log\\log N)^5/\\log N]\\pi(N)\\)。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/49.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos49.erdos_49.variants.primes_maximal": {
    "title": "素数集的 Euler 函数极值猜想",
    "field": "数论",
    "summary": "对于每个 \\(N\\ge2\\)，是否有 \\(f(N)=\\pi(N)\\)，即素数集在 Euler 函数严格递增子集的大小意义下达到最大？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/49.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos50.erdos_50_schoenberg": {
    "title": "Euler 函数比值的渐近分布",
    "field": "解析数论",
    "summary": "证明存在实函数 f，给出 \\(\\varphi(n)/n\\) 的渐近分布，即对每个 \\(c\\in[0,1]\\)，满足 \\(\\varphi(n)/n<c\\) 的自然数在截断区间内的比例趋于相应极限 f(c)。正式分布定义以源文件为准。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/50.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos50.erdos_50_singular": {
    "title": "Euler 函数比值分布的纯奇异性",
    "field": "解析数论",
    "summary": "设 f 是 \\(\\varphi(n)/n\\) 的渐近分布函数。证明 f 在 \\([0,1]\\) 上为纯奇异函数，即连续且导数几乎处处为零。",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/50.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos50.erdos_50": {
    "title": "Euler 函数比值分布的正导数问题",
    "field": "解析数论",
    "summary": "设 f 为 \\(\\varphi(n)/n\\) 的渐近分布函数。是否不存在 \\(x\\in[0,1]\\) 及 \\(y>0\\)，使 f 在 x 处相对于该区间的导数等于 y？",
    "caution": "按固定版本的正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/50.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos51.erdos_51": {
    "title": "Euler 函数的最小原像与比值",
    "field": "数论",
    "summary": "是否存在无限自然数集 A，使每个 \\(a\\in A\\) 均有 Euler 函数原像，且若 \\(n_a=\\min\\{n:\\varphi(n)=a\\}\\)，则当 \\(a\\in A\\) 趋于无穷时 \\(n_a/a\\to\\infty\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/51.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos52.erdos_52": {
    "title": "埃尔德什–塞迈雷迪和积猜想",
    "field": "组合数论",
    "summary": "对每个 \\(0<\\varepsilon<1\\)，是否存在常数 \\(C>0\\)，使每个有限整数集 A 满足 \\(\\max(|A+A|,|AA|)\\ge C|A|^{2-\\varepsilon}\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/52.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos53.erdos_53": {
    "title": "互异元素的子集和与子集积下界",
    "field": "组合数论",
    "summary": "对每个自然数 k，证明存在自然数 N，使任意大小至少 N 的有限整数集 A 中，能够表示为 A 内互异元素之和或积的整数至少有 \\(|A|^k\\) 个。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/53.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos53.erdos_53.variants.upper": {
    "title": "互异元素子集和积数目的上界",
    "field": "组合数论",
    "summary": "证明存在 \\(c>0\\)，使任意给定规模下界 N，均存在有限整数集 A，满足 \\(|A|\\ge N\\)，且 A 内互异元素的和或积形成的整数集合大小不超过 \\(\\exp(c(\\log|A|)^2/\\log\\log|A|)\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/53.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos56.erdos_56": {
    "title": "不含两两互素子集的极值问题",
    "field": "数论",
    "summary": "给定正整数 k，令 N 至少为第 k 个素数。考虑 \\(\\{1,\\ldots,N\\}\\) 中不含 \\(k+1\\) 个两两互素元素的集合。原问前 k 个素数的倍数所成集合是否总是最大；正式目标为该全称断言的否定。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/56.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos57.erdos_57": {
    "title": "无限色数图的奇圈长度倒数和",
    "field": "图论",
    "summary": "证明若简单图 G 的色数为无穷，则其不同奇圈长度组成集合的倒数和发散，即 \\(\\sum_{a\\in L_{\\mathrm{odd}}(G)}1/a\\) 不可求和。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/57.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos58.erdos_58": {
    "title": "有限种奇圈长度图的色数上界",
    "field": "图论",
    "summary": "设简单图 G 的奇圈长度集合有限且大小不超过 k。证明 \\(\\chi(G)\\le2k+2\\)，并且等号成立当且仅当 G 包含完全图 \\(K_{2k+2}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/58.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos59.erdos_59": {
    "title": "禁图计数的极值数指数猜想",
    "field": "图论",
    "summary": "对于每个含圈的有限简单图 H，原问 n 个带标号顶点上不含 H 的图数 \\(F_H(n)\\) 是否满足：每个 \\(\\varepsilon>0\\) 下，充分大的 n 均有 \\(F_H(n)\\le2^{(1+\\varepsilon)\\operatorname{ex}(n;H)}\\)。正式目标为这个全称命题的否定。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/59.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos59.erdos_59.variants.erdos_frankl_rodl": {
    "title": "非二部禁图的计数上界",
    "field": "图论",
    "summary": "设 H 为有限非二部简单图。对每个 \\(\\varepsilon>0\\)，证明充分大的 n 下，不含 H 的 n 顶点带标号图的数目满足 \\(F_H(n)\\le2^{(1+\\varepsilon)\\operatorname{ex}(n;H)}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/59.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos59.erdos_59.variants.morris_saxton": {
    "title": "六圈禁图计数的反例下界",
    "field": "图论",
    "summary": "证明存在 \\(c>0\\)，使无穷多个 n 满足 \\(F_{C_6}(n)\\ge2^{(1+c)\\operatorname{ex}(n;C_6)}\\)，其中 \\(F_{C_6}(n)\\) 为不含六圈的 n 顶点带标号图数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/59.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos59.erdos_59.variants.c4": {
    "title": "四圈禁图计数的精细指数界",
    "field": "图论",
    "summary": "对任意 \\(\\varepsilon>0\\)，是否对充分大的 n 均有 \\(F_{C_4}(n)\\le2^{(1+\\varepsilon)\\operatorname{ex}(n;C_4)}\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/59.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos59.erdos_59.variants.big_o": {
    "title": "含圈禁图计数的常数指数界",
    "field": "图论",
    "summary": "对于每个含圈有限简单图 H，是否存在 \\(C>0\\)，使充分大的 n 下 \\(F_H(n)\\le2^{C\\operatorname{ex}(n;H)}\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/59.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos60.erdos_60": {
    "title": "超过四圈极值数的超饱和问题",
    "field": "图论",
    "summary": "是否存在 \\(c>0\\)，使充分大的 n 下，任意 n 顶点简单图 G 若满足 \\(e(G)>\\operatorname{ex}(n;C_4)\\)，则 G 中与四圈同构的子图个数至少为 \\(c\\sqrt n\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/60.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos60.erdos_60.variants.he_ma_yang": {
    "title": "二次幂参数下四圈超饱和界",
    "field": "图论",
    "summary": "证明存在 \\(c>0\\)，使任意为 2 的幂的自然数 q 及任意 \\(n=q^2+q+1\\) 顶点图 G，若 \\(e(G)>\\operatorname{ex}(n;C_4)\\)，则 G 中四圈子图数至少为 \\(c\\sqrt n\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/60.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos60.erdos_60.variants.two_copies": {
    "title": "超过四圈极值数的双副本问题",
    "field": "图论",
    "summary": "是否对充分大的 n，任意 n 顶点图 G 满足 \\(e(G)>\\operatorname{ex}(n;C_4)\\) 时，均含至少两个不同的四圈子图？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/60.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos61.erdos_61": {
    "title": "埃尔德什–哈伊瑙尔猜想",
    "field": "图论",
    "summary": "对任意有限简单图 H，是否存在 \\(c>0\\)，使充分大的 n 下不含 H 作为诱导子图的 n 顶点图具有大小至少 \\(n^c\\) 的团或独立集？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/61.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos61.erdos_61.variants.erha89": {
    "title": "埃尔德什–哈伊瑙尔的指数根号对数界",
    "field": "图论",
    "summary": "对任意有限简单图 H，证明存在 \\(c>0\\)，使充分大的 n 下不含诱导 H 的 n 顶点图具有大小至少 \\(\\exp(c\\sqrt{\\log n})\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/61.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos61.erdos_61.variants.bnss23": {
    "title": "埃尔德什–哈伊瑙尔的迭代对数改进",
    "field": "图论",
    "summary": "对任意有限简单图 H，证明存在 \\(c>0\\)，使充分大的 n 下不含诱导 H 的 n 顶点图具有大小至少 \\(\\exp(c\\sqrt{\\log n\\log\\log n})\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/61.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos61.erdos_61.variants.p5": {
    "title": "禁诱导五顶点路的埃尔德什–哈伊瑙尔界",
    "field": "图论",
    "summary": "证明存在 \\(c>0\\)，使充分大的 n 下任何不含诱导五顶点路 \\(P_5\\) 的 n 顶点图具有大小至少 \\(n^c\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/61.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos61.erdos_61.variants.c5": {
    "title": "禁诱导五圈的埃尔德什–哈伊瑙尔界",
    "field": "图论",
    "summary": "证明存在 \\(c>0\\)，使充分大的 n 下任何不含诱导五圈 \\(C_5\\) 的 n 顶点图具有大小至少 \\(n^c\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/61.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos63.erdos_63": {
    "title": "无限色数图的二次幂圈长",
    "field": "图论",
    "summary": "证明任意色数为无穷的简单图 G，均对每个自然数 N 存在 \\(n\\ge N\\)，使 G 含长度为 \\(2^n\\) 的圈。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/63.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos64.erdos_64": {
    "title": "最小度至少三的图中的二次幂圈",
    "field": "图论",
    "summary": "任意最小度至少为 3 的有限简单图是否必含长度 \\(2^k\\) 的圈，其中 \\(k\\ge2\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/64.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos65.erdos_65.parts.i": {
    "title": "稠密图不同圈长的倒数和下界",
    "field": "图论",
    "summary": "证明存在 \\(c>0\\)，使充分大的实数 k 下，每个有 \\(n>0\\) 个顶点和 kn 条边的有限简单图 G，均满足 \\(\\sum_{a\\in L(G)}1/a\\ge c\\log k\\)，其中 \\(L(G)\\) 为不同圈长的集合。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/65.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos65.erdos_65.parts.ii": {
    "title": "完全二部图的圈长倒数和最小性",
    "field": "图论",
    "summary": "设 \\(k>0,n>0\\)，G 为有 n 个顶点和 kn 条边的简单图。若完全二部图 K 同样有 n 个顶点和 kn 条边，是否必有 \\(\\sum_{a\\in L(K)}1/a\\le\\sum_{a\\in L(G)}1/a\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/65.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos65.erdos_65.variants.liu_montgomery": {
    "title": "圈长倒数和的渐近锐下界",
    "field": "图论",
    "summary": "对每个 \\(\\varepsilon>0\\)，证明充分大的 k 下，任意有 \\(n>0\\) 个顶点和 kn 条边的有限简单图满足 \\(\\sum_{a\\in L(G)}1/a\\ge(1/2-\\varepsilon)\\log k\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/65.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos66.erdos_66": {
    "title": "加法表示函数的对数渐近增长",
    "field": "组合数论",
    "summary": "是否存在 \\(A\\subseteq\\mathbb N\\) 与非零实数 c，使二元和表示函数 \\(r_A(n)\\) 满足 \\(\\lim_{n\\to\\infty}r_A(n)/\\log n=c\\)？表示数按源 sumRep 定义。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/66.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos67.erdos_67": {
    "title": "埃尔德什差异问题",
    "field": "组合数论",
    "summary": "对任意函数 \\(f:\\mathbb N\\to\\{-1,1\\}\\) 及 \\(C>0\\)，证明存在整数 \\(d,m\\ge1\\)，使 \\(\\left|\\sum_{k=1}^m f(kd)\\right|>C\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/67.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos67.erdos_67.variants.complex": {
    "title": "埃尔德什差异问题的复数版本",
    "field": "组合数论",
    "summary": "对任意取值于复单位圆的函数 \\(f:\\mathbb N\\to S^1\\) 及 \\(C>0\\)，证明存在整数 \\(d,m\\ge1\\)，使 \\(\\left|\\sum_{k=1}^m f(kd)\\right|>C\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/67.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos68.erdos_68": {
    "title": "阶乘减一倒数级数的无理性",
    "field": "数论",
    "summary": "判断实数 \\(\\sum_{n=2}^{\\infty}\\frac1{n!-1}\\) 是否为无理数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/68.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos68.sum_factorial_inv_eq_geometric": {
    "title": "阶乘倒数级数的几何展开",
    "field": "数论",
    "summary": "证明 \\(\\sum_{n=2}^{\\infty}\\frac1{n!-1}=\\sum_{n=2}^{\\infty}\\sum_{k=1}^{\\infty}\\frac1{(n!)^k}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/68.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos69.erdos_69": {
    "title": "不同素因子个数的二进制级数",
    "field": "数论",
    "summary": "设 \\(\\omega(n)\\) 为 n 的不同素因子个数。判断 \\(\\sum_{n\\ge2}\\frac{\\omega(n)}{2^n}\\) 是否为无理数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/69.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.erdos_70": {
    "title": "连续统序型的三元 Ramsey 划分问题",
    "field": "集合论",
    "summary": "令 \\(\\mathfrak c\\) 表示实数的序型，\\(\\beta\\) 为可数序数，\\(n\\ge2\\) 为有限整数。是否成立 \\(\\mathfrak c\\to(\\beta,n)^3_2\\)？即对三元子集作二色染色，是否必有序型为 \\(\\beta\\) 的第一色齐性集或大小为 n 的第二色齐性集？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.erdos_rado": {
    "title": "三元划分关系的 Erdős–Rado 部分结果",
    "field": "集合论",
    "summary": "对于每个有限整数 \\(n\\ge2\\)，证明 \\(\\mathfrak c\\to(\\omega+n,4)^3_2\\)，其中左侧采用实数序型的源定义。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.omega_times_two_four": {
    "title": "三元划分关系的双倍可数序数情形",
    "field": "集合论",
    "summary": "判断 \\(\\mathfrak c\\to(\\omega\\cdot2,4)^3_2\\) 是否成立，其中左侧采用实数序型的源定义。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.omega_three": {
    "title": "连续统初始序数的三元边界划分",
    "field": "集合论",
    "summary": "证明连续统基数的初始序数 \\(\\operatorname{ord}(\\mathfrak c)\\) 满足 \\(\\operatorname{ord}(\\mathfrak c)\\to(\\omega,3)^3_2\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.omega_one": {
    "title": "连续统初始序数的不可数红色划分问题",
    "field": "集合论",
    "summary": "对每个有限整数 \\(n\\ge2\\)，研究 \\(\\operatorname{ord}(\\mathfrak c)\\to(\\omega_1,n)^3_2\\) 是否成立，其中 \\(\\omega_1\\) 为第一不可数序数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos70.ordinalCardinalRamsey3_mono": {
    "title": "序数–基数三元划分关系的单调性",
    "field": "集合论",
    "summary": "若 \\(\\alpha\\to(\\beta,c)^3_2\\) 成立，且 \\(\\beta'\\le\\beta,c'\\le c\\)，证明 \\(\\alpha\\to(\\beta',c')^3_2\\) 成立。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/70.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos71.erdos_71": {
    "title": "含偶数等差数列中的图圈长度",
    "field": "图论",
    "summary": "设 P 为包含至少一个偶数的无限自然数等差数列，公差为正。证明存在有理数 c，使任意平均度至少为 c 的有限简单图含有长度属于 P 的圈。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/71.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos72.erdos_72": {
    "title": "零密度圈长集合的普适性",
    "field": "图论",
    "summary": "证明存在自然密度为零的 \\(A\\subseteq\\mathbb N\\) 与正有理数 c，使充分大的 n 下，任意平均度至少为 c 的 n 顶点简单图均有长度属于 A 的圈。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/72.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos72.erdos_72.variants.powers_of_two": {
    "title": "平均度界保证二次幂圈长",
    "field": "图论",
    "summary": "证明存在正有理数 c，使充分大的 n 下，任意平均度至少为 c 的 n 顶点简单图含长度为 \\(2^k\\) 的圈，其中 k 为自然数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/72.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos73.erdos_73": {
    "title": "局部大独立集与删顶点二部化",
    "field": "图论",
    "summary": "对每个自然数 k，证明存在自然数 C，使任意有限简单图 G 若对每个顶点子集 S 均含独立子集 \\(I\\subseteq S\\)，满足 \\(|I|\\ge(|S|-k)/2\\)，则存在顶点集 D，满足 \\(|D|\\le C\\)，且删除 D 后的诱导子图可用两色染色。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/73.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos74.erdos_74": {
    "title": "无限色数图的局部删边二部化",
    "field": "图论",
    "summary": "原问对任意趋于无穷的函数 \\(f:\\mathbb N\\to\\mathbb N\\)，是否存在色数无穷的简单图 G，使每个 n 顶点有限子图均可通过删去至多 f(n) 条边变成二部图。正式目标为此全称命题的否定。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/74.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos74.erdos_74.variants.sqrt": {
    "title": "平方根局部删边界与无限色数",
    "field": "图论",
    "summary": "是否存在色数无穷的简单图 G，使每个 n 顶点有限子图均可通过删去至多 \\(\\sqrt n\\) 条边变成二部图？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/74.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos75.erdos_75": {
    "title": "第一不可数色数图的局部独立集",
    "field": "图论",
    "summary": "是否存在顶点基数和色基数均为 \\(\\aleph_1\\) 的简单图 G，使任意 \\(\\varepsilon>0\\) 下，充分大的 n 对应的每个 n 顶点子图 H 都有一个 G 中的独立集 \\(I\\subseteq V(H)\\)，且 \\(|I|>n^{1-\\varepsilon}\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/75.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos77.erdos_77": {
    "title": "对角 Ramsey 数的指数增长极限",
    "field": "图论",
    "summary": "令 R(k) 为最小整数 n，使完全图 \\(K_n\\) 的每种二色边染色均含单色 \\(K_k\\)。求 \\(\\lim_{k\\to\\infty}R(k)^{1/k}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/77.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78": {
    "title": "指数 Ramsey 下界的显式构造",
    "field": "图论",
    "summary": "是否存在 \\(c>0\\) 及单一多项式时间邻接判定算法，使其构造的充分大 n 顶点图不含大小至少 \\(\\lceil c\\log n\\rceil\\) 的团或独立集？这里运行时间按 n 的多项式计。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.nonconstructive": {
    "title": "Ramsey 数的非构造指数下界",
    "field": "图论",
    "summary": "证明存在 \\(C>1\\)，使充分大的 k 下 \\(R(k)>C^k\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.little_o_sqrt": {
    "title": "Ramsey 图的显式次平方根齐性界",
    "field": "图论",
    "summary": "证明存在 \\(f(n)=o(\\sqrt n)\\) 及多项式时间邻接算法，使充分大的 n 顶点构造图不含大小至少 \\(\\lceil f(n)\\rceil\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.cohen": {
    "title": "Cohen 显式 Ramsey 图界",
    "field": "图论",
    "summary": "证明存在 \\(C>0\\) 及多项式时间邻接算法，使充分大的 n 顶点构造图不含大小至少 \\(\\lceil2^{(\\log\\log n)^C}\\rceil\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.li": {
    "title": "Li 显式 Ramsey 图的多对数界",
    "field": "图论",
    "summary": "证明存在 \\(C>0\\) 及多项式时间邻接算法，使充分大的 n 顶点构造图不含大小至少 \\(\\lceil(\\log n)^C\\rceil\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.strongly_explicit": {
    "title": "Ramsey 图的强显式对数齐性界",
    "field": "图论",
    "summary": "是否存在 \\(c>0\\) 及每次邻接查询耗时为 \\(\\log n\\) 的多项式的算法，使充分大的 n 顶点构造图不含大小至少 \\(\\lceil c\\log n\\rceil\\) 的团或独立集？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos78.erdos_78.variants.li_strongly_explicit": {
    "title": "强显式 Ramsey 图的多对数界",
    "field": "图论",
    "summary": "证明存在 \\(C>0\\) 及每次邻接查询耗时为 \\(\\log n\\) 的多项式的算法，使充分大的 n 顶点构造图不含大小至少 \\(\\lceil(\\log n)^C\\rceil\\) 的团或独立集。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/78.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos79.erdos_79": {
    "title": "Ramsey 边数线性性质的极小反例",
    "field": "图论",
    "summary": "称 G 具有 Ramsey 边数线性性质，若对每个有 m 条边且无孤立点的图 H，均有 \\(R(G,H)=O_G(m)\\)。证明对每个自然数 N，存在 \\(n\\ge N\\) 及 n 顶点图 G，不具有此性质，但其每个真子图均具有此性质。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/79.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos80.erdos_80.parts.i": {
    "title": "三角形书册数的正幂下界问题",
    "field": "图论",
    "summary": "令 \\(f_c(n)\\) 为所有具有 n 个顶点、至少 \\(cn^2\\) 条边且每条边至少位于一个三角形中的图，其最大书册大小的最小保证值。书册大小指共享一条边的不同三角形数。正式目标为下述命题的否定：对每个 \\(0<c<1/2\\)，均存在 \\(\\varepsilon>0\\)，使充分大的 n 有 \\(n^\\varepsilon<f_c(n)\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/80.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos80.erdos_80.parts.ii": {
    "title": "三角形书册数的对数下界问题",
    "field": "图论",
    "summary": "对每个 \\(0<c<1/2\\)，研究第80题定义的保证书册大小是否满足 \\(f_c(n)\\gg\\log n\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/80.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos80.bookNumber_eq_zero_iff": {
    "title": "图的书册数为零的充要条件",
    "field": "图论",
    "summary": "证明图 G 的书册数等于 0 当且仅当 G 的每条边均不属于任何三角形。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/80.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos81.erdos_81": {
    "title": "弦图的团边划分",
    "field": "图论",
    "summary": "设 G 为 n 顶点弦图，即不含长度大于3的诱导圈。是否存在绝对常数 C，使任意此类 G 的边均可划分为至多 \\(n^2/6+Cn\\) 个团的边集？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/81.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos81.erdos_81.variants.split": {
    "title": "分裂图的团边划分上界",
    "field": "图论",
    "summary": "证明存在常数 C，使任意 n 顶点分裂图 G 的边均可划分为至多 \\(3n^2/16+Cn\\) 个团的边集。分裂图指顶点集可划分为一个团和一个独立集的图。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/81.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos82.erdos_82": {
    "title": "大正则诱导子图的规模",
    "field": "图论",
    "summary": "令 F(n) 为使每个 n 顶点简单图均含至少 F(n) 个顶点的正则诱导子图的最大保证整数。是否有 \\(\\lim_{n\\to\\infty}F(n)/\\log n=+\\infty\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/82.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos82.erdos_82.variants.F_upper_bound": {
    "title": "正则诱导子图保证规模的上界",
    "field": "图论",
    "summary": "对第82题定义的 F(n)，证明 \\(F(n)=O(\\sqrt n(\\log n)^{3/4})\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/82.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos83.erdos_83": {
    "title": "二交均匀集合族的极值界",
    "field": "组合数学",
    "summary": "设 \\(\\mathcal F\\) 为 \\([4n]\\) 的子集族，每个成员大小为 \\(2n\\)，且任意 \\(A,B\\in\\mathcal F\\) 满足 \\(|A\\cap B|\\ge2\\)。证明 \\(|\\mathcal F|\\le\\frac12\\left(\\binom{4n}{2n}-\\binom{2n}{n}^2\\right)\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/83.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos83.erdos_83.variants.extremal": {
    "title": "二交均匀集合族极值的可达性",
    "field": "组合数学",
    "summary": "证明存在 \\([4n]\\) 的 \\(2n\\) 元子集族 \\(\\mathcal F\\)，任意两成员交集大小至少为2，且 \\(|\\mathcal F|=\\frac12\\left(\\binom{4n}{2n}-\\binom{2n}{n}^2\\right)\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/83.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos83.erdos_83.variants.ahlswede_khachatrian": {
    "title": "完全相交定理",
    "field": "组合数学",
    "summary": "设 \\(2\\le t\\le k\\le m\\)，\\(\\mathcal F\\) 为 \\([m]\\) 的 k 元子集族，任意两成员交集大小至少 t。证明存在自然数 r，使 \\(|\\mathcal F|\\) 不超过所有至少含 \\(\\{1,\\ldots,t+2r\\}\\) 中 \\(t+r\\) 个元素的 k 元子集所组成的族的大小（当 \\(t+2r>m\\) 时取与 \\([m]\\) 的交）。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/83.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos85.erdos_85": {
    "title": "保证四圈存在的最小度阈值单调性",
    "field": "图论",
    "summary": "令 f(n) 为使任意最小度至少为 f(n) 的 n 顶点简单图均含 \\(C_4\\) 的最小自然数。是否对充分大的 n 有 \\(f(n+1)\\ge f(n)\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/85.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos86.erdos_86": {
    "title": "超立方体子图中的四圈",
    "field": "图论",
    "summary": "令 \\(Q_n\\) 为 n 维超立方体图，具有 \\(2^n\\) 个顶点和 \\(n2^{n-1}\\) 条边。是否对每个 \\(\\varepsilon>0\\)，充分大的 n 下，任意边数至少为 \\((1/2+\\varepsilon)n2^{n-1}\\) 的 \\(Q_n\\) 子图均含四圈 \\(C_4\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/86.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos87.erdos_87.parts.i": {
    "title": "给定色数图的 Ramsey 数指数比例下界",
    "field": "图论",
    "summary": "设 \\(0<\\varepsilon<1\\)。是否对充分大的 k，任意色数为 k 的有限简单图 G 都满足 \\(R(G)>(1-\\varepsilon)^kR(k)\\)，其中 R(G) 为对角图 Ramsey 数，R(k) 为完全图 \\(K_k\\) 的对角 Ramsey 数？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/87.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos87.erdos_87.parts.ii": {
    "title": "给定色数图的 Ramsey 数固定比例下界",
    "field": "图论",
    "summary": "是否存在 \\(c>0\\)，使充分大的 k 下，每个色数为 k 的有限简单图 G 都满足 \\(R(G)>cR(k)\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/87.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos88.erdos_88": {
    "title": "Ramsey 图诱导子图的全部小边数",
    "field": "图论",
    "summary": "对任意 \\(\\varepsilon>0\\)，证明存在 \\(\\delta>0\\)，使任意 n 顶点图 G 若团数与独立数均小于 \\(\\varepsilon\\log n\\)，则对每个满足 \\(0\\le m\\le\\delta n^2\\) 的整数 m，G 中存在恰有 m 条边的诱导子图。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/88.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos88.erdos_88.variants.erdos_mckay": {
    "title": "Ramsey 图诱导边数的平方对数界",
    "field": "图论",
    "summary": "对任意 \\(\\varepsilon>0\\)，证明存在 \\(\\delta>0\\)，使任意 n 顶点图 G 若团数与独立数均小于 \\(\\varepsilon\\log n\\)，则每个满足 \\(0\\le m\\le\\delta(\\log n)^2\\) 的整数 m 均为 G 某个诱导子图的边数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/88.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos88.erdos_88.variants.kwan_sah_sauermann_sawhney": {
    "title": "Ramsey 图诱导边数的近全区间覆盖",
    "field": "图论",
    "summary": "固定 \\(C,\\eta>0\\)。证明充分大的 n 下，若 n 顶点图 G 的团数与独立数均小于 \\(C\\log_2 n\\)，则对每个满足 \\(0\\le m\\le(1-\\eta)e(G)\\) 的整数 m，G 都有恰含 m 条边的诱导子图。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/88.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos89.erdos_89": {
    "title": "平面不同距离数猜想",
    "field": "离散几何",
    "summary": "设 D(n) 为平面 n 个互异点所确定的不同距离数的最小值。是否有 \\(D(n)\\gg n/\\sqrt{\\log n}\\)？",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/89.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos89.erdos_89.variants.n_dvd_log_n": {
    "title": "平面不同距离数的 Guth–Katz 下界",
    "field": "离散几何",
    "summary": "证明平面 n 个互异点确定的不同距离数至少为 \\(\\Omega(n/\\log n)\\)，亦即 \\(D(n)\\gg n/\\log n\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/89.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos89.erdos_89.variants.grid_upper_bound": {
    "title": "平面不同距离数的方格构造上界",
    "field": "离散几何",
    "summary": "证明 \\(D(n)=O(n/\\sqrt{\\log n})\\)，其中 D(n) 为平面 n 个互异点确定的不同距离数的最小值。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/89.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos89.erdos_89.variants.implies_n_dvd_log_n": {
    "title": "不同距离猜想蕴涵对数下界",
    "field": "离散几何",
    "summary": "若 \\(D(n)\\gg n/\\sqrt{\\log n}\\) 成立，则证明 \\(D(n)\\gg n/\\log n\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/89.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.erdos_90": {
    "title": "平面单位距离数的近线性上界问题",
    "field": "离散几何",
    "summary": "令 U(n) 为平面 n 个互异点中距离等于1的无序点对数的最大值。正式目标为否定下述断言：存在实函数 \\(a(n)=O(1/\\log\\log n)\\)，使充分大的 n 均有 \\(U(n)=n^{1+a(n)}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.erdos_90.variants.polynomial_lower_bound": {
    "title": "平面单位距离数的超线性幂次下界",
    "field": "离散几何",
    "summary": "证明存在 \\(c>0\\)，使无穷多个自然数 n 满足 \\(U(n)\\ge n^{1+c}\\)，其中 U(n) 为第90题定义的最大单位距离数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.erdos_90.variants.sawin_explicit": {
    "title": "单位距离数的显式指数下界",
    "field": "离散几何",
    "summary": "证明无穷多个自然数 n 满足 \\(U(n)\\ge n^{1.014114}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.erdos_90.variants.sawin_explicit_implies_polynomial_lower_bound": {
    "title": "显式单位距离界蕴涵幂次下界",
    "field": "离散几何",
    "summary": "若 \\(U(n)\\ge n^{1.014114}\\) 对无穷多个 n 成立，则证明存在 \\(c>0\\)，使 \\(U(n)\\ge n^{1+c}\\) 对无穷多个 n 成立。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.erdos_90.variants.polynomial_lower_bound_implies_erdos_90": {
    "title": "单位距离幂次下界否定近线性增长",
    "field": "离散几何",
    "summary": "若存在 \\(c>0\\)，使无穷多个 n 满足 \\(U(n)\\ge n^{1+c}\\)，则证明不存在 \\(a(n)=O(1/\\log\\log n)\\)，使充分大的 n 均有 \\(U(n)=n^{1+a(n)}\\)。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.sawin_lattice_reduction": {
    "title": "单位距离问题的格点归约",
    "field": "离散几何",
    "summary": "设 \\(d\\ge1,R>1,\\rho>0\\)，\\(\\Lambda\\subseteq\\mathbb R^{2d}\\) 为整数子模，其非零向量范数均至少为 \\(\\rho\\)。设 \\(\\pi:\\Lambda\\to\\mathbb R^2\\) 为单射加法同态，S 为 \\(\\Lambda\\) 的有限子集，且每个 \\(v\\in S\\) 满足 \\(\\|v\\|\\le1,\\|\\pi(v)\\|=1\\)。证明存在非空有限点集 \\(U\\subseteq\\mathbb R^2\\)，满足 \\(|U|\\le(2R/\\rho+1)^{2d}\\) 且 \\((1-1/R)^{2d}|S||U|\\le2u(U)\\)，其中 u(U) 为无序单位距离点对数。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  },
  "Erdos90.sawin_totally_real_tower": {
    "title": "有界根判别式的全实数域一致分裂",
    "field": "代数数论",
    "summary": "证明存在实数 B 及无限素数集 Q，所有 \\(q\\in Q\\) 均满足 \\(q\\equiv1\\pmod4\\)，使对任意自然数 N，存在全实数域 F，满足 \\([F:\\mathbb Q]\\ge N,\\ |\\operatorname{disc}(F)|^{1/[F:\\mathbb Q]}\\le B\\)，且每个 \\(q\\in Q\\) 在 F 中完全分裂。",
    "caution": "按固定版本正式陈述翻译；未独立审校或编译，不据此认定解题状态。",
    "mode": "statement-draft",
    "source": "https://github.com/google-deepmind/formal-conjectures/blob/f606af160664c5a10952e9a957b100a1cd45bbeb/FormalConjectures/ErdosProblems/90.lean",
    "license": "Apache-2.0（Formal Conjectures Authors）"
  }
};
export function guideFor(id){return Object.hasOwn(guides,id)?guides[id]:null}

/** 全角字符、空白和大小写统一；保留数学标识符，不模糊改写命题。 */
export function normalizeGuideQuery(value){return String(value??"").normalize("NFKC").toLowerCase().trim()}
export function searchGuides(query="",field="",sourceOnly=false,mode=""){
 const words=normalizeGuideQuery(query).split(/\s+/).filter(Boolean);
 return Object.entries(guides).filter(([id,g])=>{
  if((field&&g.field!==field)||(sourceOnly&&!g.source)||(mode&&(g.mode||"guide")!==mode))return false;
  const haystack=normalizeGuideQuery([id,g.title,g.field,g.summary,g.caution].join(" "));
  return words.every(w=>haystack.includes(w));
 });
}
