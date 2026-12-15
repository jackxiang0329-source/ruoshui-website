"""Deterministic synthetic pagination stress, not a real mathematical textbook."""
def expand_book(source):
    end = b"\\end{document}"
    if source.count(end) != 1 or not source.rstrip().endswith(end):
        raise ValueError("Expected a single final document terminator")
    markers = tuple(f"RHMathStressPage{i:03d}End" for i in range(1, 101))
    pages = []
    for i, marker in enumerate(markers, 1):
        pages.append(
            r"\clearpage" + "\n" +
            r"\noindent\textbf{中文数学排版压力测试}" + "\n\n" +
            f"第 {i} 个分页样例。此处仅检验中文字体、数学公式与分页，不是正式讲义正文。\n\n" +
            r"\[ \sum_{k=1}^{n} k=\frac{n(n+1)}{2},\qquad \int_0^1 x^2\,dx=\frac13. \]" + "\n" +
            r"\noindent " + marker + "\n"
        )
    return source.replace(end, ("\n".join(pages)).encode("utf-8") + b"\n" + end), markers
