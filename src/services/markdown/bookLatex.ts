export const bookPreamble = String.raw`\definecolor{SolutionRibbon}{HTML}{188981}
\definecolor{SolutionProblem}{HTML}{296A5A}
\definecolor{SolutionTheorem}{HTML}{96551D}
\definecolor{SolutionSolution}{HTML}{264F89}
\makeatletter
\def\ps@solutionbook{%
  \def\@oddhead{{\color{SolutionAccent!30}\rule{\textwidth}{0.35pt}}}%
  \def\@evenhead{\@oddhead}%
  \def\@oddfoot{\hfil{\color{SolutionAccent!55}\rule[0.35ex]{1.5em}{0.35pt}}\enspace
    {\small\color{SolutionAccent}\thepage}\enspace
    {\color{SolutionAccent!55}\rule[0.35ex]{1.5em}{0.35pt}}\hfil}%
  \def\@evenfoot{\@oddfoot}%
}
\makeatother
\newcommand{\SolutionBookTitle}[2]{%
  \thispagestyle{solutionbook}%
  \vspace*{0.4em}%
  \noindent{\color{SolutionRibbon}\rule{\linewidth}{3pt}}\par\nobreak
  \vspace{0.6em}%
  \begingroup\centering
    {\small\color{SolutionAccent}#1\par}%
    \vspace{0.55em}%
    {\LARGE\bfseries\color{SolutionAccent}#2\par}%
  \endgroup
  \vspace{0.75em}%
  \noindent{\color{SolutionAccent!30}\rule{\linewidth}{0.4pt}}\par\nobreak
  \vspace{0.8em}%
}
\newcommand{\SolutionBookHeading}[2]{%
  \par\addvspace{1.35em}\noindent{\color{SolutionAccent}#1\bfseries #2}\par\nobreak\vspace{0.16em}%
}
\newcommand{\SolutionBookLabel}[2]{%
  \par\addvspace{1.1em}\noindent
  \begingroup\setlength{\fboxsep}{5pt}%
    {\color{Solution#1}\rule[-0.5ex]{2pt}{2.7ex}}%
    \colorbox{Solution#1!8}{\strut\color{Solution#1}\bfseries #2}%
  \endgroup\par\nobreak\vspace{0.2em}%
}`
