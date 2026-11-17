import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  stdin: {
    contents: `
      export { latexFromReply, latexEngine, prepareLatexSource } from './src/services/markdown/latexExport.ts'
      export { latexTemplates } from './src/services/markdown/latexTemplates.ts'
      export * from './src/services/markdown/latexPreflight.ts'
    `,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)),
  },
  platform: 'node',
  bundle: true,
  format: 'esm',
  write: false,
})
const {
  checkProjectPaths,
  checkReplyFormulas,
  isTemporaryLatexFailure,
  latexEngine,
  latexFromReply,
  latexProblem,
  latexTemplates,
  prepareLatexSource,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const good = String.raw`# 数列、矩阵与方程

当 xₙ ∈ ℝ，且 $xₙ≤1$ 时，保留参照 $\{a\}$。

$$
\begin{split}
x&=1+2\\
&=3.
\end{split}
$$

$$
\[
\begin{align*}
a&=b\\
b&=c
\end{align*}
\]
$$

| 命令 | 结果 |
| --- | --- |
| 消去 | $\cancel{x}$ |
| 花体 | $\mathscr{F}$ |
| 化学 | $\ce{H2O}$ |
`
assert.deepEqual(checkReplyFormulas(good), [])
for (const template of Object.keys(latexTemplates)) {
  const document = latexFromReply(good, template)
  assert.equal(latexEngine(document), 'pdflatex')
  assert.match(document, /x_\{n\}\\ensuremath\{\\leq\}/)
  assert.match(document, /\\begin\{equation\*\}\s*\\begin\{split\}/)
  assert.doesNotMatch(document, /\\\[\s*\\begin\{align\*\}/)
  for (const name of ['cancel', 'mathrsfs', 'mhchem']) {
    assert.ok(document.includes(`\\usepackage{${name}}`), name)
  }
}

assert.match(checkReplyFormulas('标题\n\n$\\frac{1}{2$')[0], /第 3 行.*右花括号/)
assert.match(
  checkReplyFormulas(String.raw`$\begin{pmatrix}1\end{bmatrix}$`)[0],
  /pmatrix.*bmatrix.*不匹配/
)
assert.deepEqual(checkReplyFormulas(String.raw`$x=50\%+\{a\}$`), [])
assert.deepEqual(
  checkReplyFormulas('```latex\n\\begin{custom}\\foo{\n```'),
  [],
  'Complete user code is diagnosed by TeX'
)
assert.deepEqual(checkProjectPaths('main.tex', ['figures/plot.pdf', './chapters/a.tex']), [
  'figures/plot.pdf',
  'chapters/a.tex',
])
assert.throws(() => checkProjectPaths('main.tex', ['./main.tex']), /同名/)
assert.throws(() => checkProjectPaths('main.tex', ['../away.tex']), /路径无效/)
assert.equal(isTemporaryLatexFailure('Worker init timeout'), true)
assert.equal(isTemporaryLatexFailure('Failed to fetch'), true)
assert.equal(isTemporaryLatexFailure('Undefined control sequence'), false)
assert.match(latexProblem("File `plot.pdf' not found", ''), /缺少文件「plot.pdf」/)
const custom = String.raw`\documentclass{myclass}\begin{document}A\end{document}`
assert.equal(prepareLatexSource(custom), custom)

console.log('LaTeX export checks passed for all five templates.')
