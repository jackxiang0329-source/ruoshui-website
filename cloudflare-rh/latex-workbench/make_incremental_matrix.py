"""Synthetic trusted project pairs for native incremental regression."""
import argparse
import io
import zipfile
from pathlib import Path

CASES = ("chinese", "graphics", "bibliography")


def project(case, edited):
    if case == "chinese":
        main = r"""\documentclass[UTF8,fontset=fandol,openany]{ctexbook}
\usepackage{amsmath,amsthm,amssymb,hyperref}
\newtheorem{theorem}{定理}[chapter]
\begin{document}
\tableofcontents
\include{chapters/first}
\include{chapters/second}
\end{document}
"""
        first = r"""\chapter{基础理论}\label{ch:first}
参见定理\ref{thm:target}与公式\eqref{eq:target}。
\[\sum_{k=1}^{n} k=\frac{n(n+1)}{2}.\]
"""
        second = r"""\chapter{积分与证明}\label{ch:second}
""" + (r"""\begin{theorem}新增辅助结论：$x^2\geq 0$。\end{theorem}
\begin{equation}1+1=2\end{equation}
""" if edited else "") + r"""\begin{theorem}\label{thm:target}积分公式。\end{theorem}
\begin{equation}\label{eq:target}\int_0^1 x^2\,dx=\frac13.\end{equation}
\begin{proof}由微积分基本定理即得。\end{proof}
"""
        files = {"main.tex": main, "chapters/first.tex": first, "chapters/second.tex": second}
    elif case == "graphics":
        main = r"""\documentclass[openany]{book}
\usepackage{amsmath,tikz,hyperref}
\begin{document}\tableofcontents\listoffigures
\include{chapters/first}\include{chapters/second}
\end{document}
"""
        first = r"\chapter{Geometry}See Figure \ref{fig:target} on page \pageref{fig:target}."
        second = r"\chapter{Construction}" + (r"\null\newpage" if edited else "") + r"""
\begin{figure}[htbp]\centering
\begin{tikzpicture}
\draw[thick] (0,0) rectangle (""" + ("3" if edited else "2") + r""",1);
\draw (0,0)--(1,1);
\end{tikzpicture}
\caption{Reference rectangle}\label{fig:target}
\end{figure}
\[\left(\int_0^1 x\,dx\right)^2=\frac14.\]
"""
        files = {"main.tex": main, "chapters/first.tex": first, "chapters/second.tex": second}
    elif case == "bibliography":
        main = r"""\documentclass[openany]{book}
\usepackage{amsmath,hyperref}
\begin{document}\tableofcontents
\include{chapters/first}\include{chapters/second}
\bibliographystyle{plain}\bibliography{refs}
\end{document}
"""
        first = r"\chapter{Background}See \cite{knuth} and Chapter \ref{ch:target}."
        second = r"\chapter{Results}\label{ch:target} See \cite{" + ("lamport" if edited else "knuth") + r"}."
        refs = "@book{knuth,author={Donald E. Knuth},title={The TeXbook},year={1984},publisher={Addison-Wesley}}\n@book{lamport,author={Leslie Lamport},title={LaTeX},year={1994},publisher={Addison-Wesley}}\n"
        files = {"main.tex": main, "chapters/first.tex": first, "chapters/second.tex": second, "refs.bib": refs}
    else:
        raise ValueError("Unknown matrix case")
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, source in files.items():
            z.writestr(name, source.encode("utf-8"))
    return out.getvalue()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory", type=Path)
    a = p.parse_args()
    a.directory.mkdir(parents=True, exist_ok=True)
    for case in CASES:
        with zipfile.ZipFile(a.directory / (case + ".zip"), "x", zipfile.ZIP_STORED) as z:
            z.writestr("baseline.zip", project(case, False))
            z.writestr("edited.zip", project(case, True))


if __name__ == "__main__":
    main()
