"""Reproducible synthetic book for the administrator-only warm-start experiment."""
import argparse
import io
import zipfile


def project(chapters, pages, edited):
    main = ("\\documentclass[openany]{book}\n\\begin{document}\n\\tableofcontents\n"
            + "".join("\\include{chapters/ch%03d}\n" % i for i in range(chapters))
            + "\\end{document}\n")
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("main.tex", main)
        for i in range(chapters):
            rows = [f"\\chapter{{Chapter {i:03d}}}\\label{{ch:{i:03d}}}",
                    f"Cross reference: Chapter \\ref{{ch:{(i+1)%chapters:03d}}}."]
            for j in range(pages):
                if j:
                    rows.append(r"\newpage")
                marker = ("RHMathEditedLastPage" if edited and (i,j)==(chapters-1,pages-1)
                          else f"RHMathChapter{i:03d}Page{j:02d}")
                rows.extend([marker + ".", r"\[\sum_{k=1}^{n} k = \frac{n(n+1)}2.\]"])
            z.writestr(f"chapters/ch{i:03d}.tex", "\n".join(rows))
    return out.getvalue()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output")
    p.add_argument("--chapters", type=int, default=100, choices=range(2,101), metavar="2..100")
    p.add_argument("--pages", type=int, default=10, choices=range(1,11), metavar="1..10")
    a = p.parse_args()
    with zipfile.ZipFile(a.output, "x", zipfile.ZIP_STORED) as z:
        z.writestr("baseline.zip", project(a.chapters, a.pages, False))
        z.writestr("edited.zip", project(a.chapters, a.pages, True))


if __name__ == "__main__":
    main()
