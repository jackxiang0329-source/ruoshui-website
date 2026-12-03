"""Original dual-edition Chinese mathematics exam acceptance fixture."""
import io
import re
import zipfile

COMMON = r"""\documentclass[UTF8,fontset=fandol,a4paper,12pt]{ctexart}
\usepackage{amsmath,amssymb,geometry,fancyhdr,tikz}
\geometry{margin=25mm,headheight=16pt}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{RHMath 数学模拟试卷}\fancyhead[R]{\editionname}
\fancyfoot[C]{\thepage}
\setlength{\parindent}{0pt}
\begin{document}
\begin{center}
{\LARGE\bfseries 数学模拟试卷}\par\medskip
{\large\editionname}\par
\rule{0.85\linewidth}{0.6pt}
\end{center}
\input{sections/one}
\ifdefined\withsolutions\input{answers/one}\fi
\clearpage
\input{sections/two}
\ifdefined\withsolutions\input{answers/two}\fi
\end{document}
"""
ONE = r"""\section*{第一部分 微积分}
\textbf{第1题（10分）} 求 $\displaystyle\int_0^1 x e^x\,dx$。
\par\medskip
\textbf{第2题（10分）} 设 $f(x)=x^3-3x$，求其在 $[-2,2]$ 上的最大值与最小值。
\par\medskip
\begin{center}
\begin{tikzpicture}[scale=0.8]
\draw[->] (-2.3,0)--(2.3,0) node[right]{$x$};
\draw[->] (0,-2.6)--(0,2.6) node[above]{$y$};
\draw[thick,domain=-2:2,samples=80] plot (\x,{\x^3-3*\x});
\end{tikzpicture}
\end{center}
"""
TWO = r"""\section*{第二部分 线性代数}
\textbf{第3题（10分）} 求矩阵
\[
 A=\begin{pmatrix}2&1\\1&2\end{pmatrix}
\]
的特征值，并给出各特征值对应的一个非零特征向量。
\par\medskip
试卷结束。
"""
ANSWER_ONE = r"""\subsection*{微积分参考解析}
第1题：分部积分得
\[
\int_0^1 xe^x\,dx=[(x-1)e^x]_0^1=1.
\]
第2题：$f'(x)=3(x^2-1)$，临界点为 $\pm1$。
比较端点与临界点：$f(-2)=-2,f(-1)=2,f(1)=-2,f(2)=2$。
故最大值为 $2$，最小值为 $-2$。
"""
ANSWER_TWO = r"""\subsection*{线性代数参考解析}
特征多项式为 $(2-\lambda)^2-1=(\lambda-1)(\lambda-3)$。
故特征值为 $1,3$，对应非零特征向量可分别取
$(1,-1)^{\mathsf T}$、$(1,1)^{\mathsf T}$。
"""


def exam_fixture(solutions):
    """Exam ZIP excludes answer files entirely; solution ZIP shares questions."""
    entry = (r"\def\withsolutions{}\def\editionname{解析版}" if solutions
             else r"\def\editionname{试题版}") + "\n" + r"\input{common.tex}" + "\n"
    files = {"exam/main.tex": entry, "exam/common.tex": COMMON,
             "exam/sections/one.tex": ONE, "exam/sections/two.tex": TWO}
    if solutions:
        files.update({"exam/answers/one.tex": ANSWER_ONE, "exam/answers/two.tex": ANSWER_TWO})
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as z:
        for name, source in files.items():
            z.writestr(name, source.encode("utf-8"))
    return output.getvalue()


def check_exam_text(text, solutions):
    pages = text.split("\f")
    if pages and not pages[-1].strip():
        pages.pop()
    if len(pages) != 2:
        raise AssertionError("Exam must contain exactly two extracted pages")
    pages = [re.sub(r"\s+", "", page) for page in pages]
    for page, markers in zip(pages, (("第一部分微积分", "第1题", "第2题"),
                                     ("第二部分线性代数", "第3题", "试卷结束"))):
        if any(marker not in page for marker in markers):
            raise AssertionError("Question or section missing from expected page")
    edition = "解析版" if solutions else "试题版"
    if any(edition not in page for page in pages):
        raise AssertionError("Wrong edition header")
    answers = ("微积分参考解析", "线性代数参考解析")
    if solutions:
        if any(marker not in page for marker, page in zip(answers, pages)):
            raise AssertionError("Solution missing from expected page")
    elif any(marker in "".join(pages) for marker in answers + ("特征多项式为", "分部积分得")):
        raise AssertionError("Answer text leaked into question edition")
