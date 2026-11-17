import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import katex from 'katex'
import { readLatexRuntime } from '../server/latex-runtime.mjs'
import { latexRuntimeOrigin, latexRuntimeRoute } from '../src/services/latexRuntime.ts'

const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  stdin: {
    contents: `
      export { latexFromReply, latexEngine, prepareLatexSource } from './src/services/markdown/latexExport.ts'
      export { latexTemplates } from './src/services/markdown/latexTemplates.ts'
      export { formatDisplayMath } from './src/services/markdown/mathSource.ts'
      export { toMdAst } from './src/services/markdown/parse.ts'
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
  formatDisplayMath,
  isTemporaryLatexFailure,
  latexEngine,
  latexFromReply,
  latexProblem,
  latexTemplates,
  prepareLatexSource,
  toMdAst,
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
const extensive =
  'a_n = ' + Array.from({ length: 18 }, (_, n) => String.raw`x_{${n}}^2`).join(' + ')
const numbered = extensive + String.raw` \tag{7}`
const aligned = formatDisplayMath(numbered, 'web')
assert.match(aligned, /\\begin\{aligned\}[\s\S]*&=[\s\S]*\\\\[\s\S]*\\end\{aligned\}\s*\\tag\{7\}$/)
assert.deepEqual(aligned.match(/x_\{\d+\}\^2/g), extensive.match(/x_\{\d+\}\^2/g))
assert.match(katex.renderToString(aligned, { displayMode: true }), /class="tag"/)
assert.equal(formatDisplayMath(String.raw`a=b=c`, 'web'), 'a=b=c')
const matrix = String.raw`\begin{pmatrix}a&b\\c&d\end{pmatrix}`
assert.equal(formatDisplayMath(matrix, 'web'), matrix)
assert.match(formatDisplayMath(String.raw`a=b\\c=d`, 'latex'), /a&=b\s*\\\\\s*c&=d/)
const multline = String.raw`\begin{multline} a+b+c+d \\ +e+f+g+h \tag{8}\end{multline}`
assert.match(
  katex.renderToString(formatDisplayMath(multline, 'web'), { displayMode: true }),
  /class="tag"/
)
assert.equal(formatDisplayMath(multline, 'latex'), multline)
assert.match(latexFromReply('$$\n' + numbered + '\n$$', 'book'), /\\end\{aligned\}\s*\\tag\{7\}/)
const formulaMarkdown =
  '令 $x=1$，则\n\n$' + extensive + '$\n\n' + matrix + '\n\n~~~latex\n' + matrix + '\n~~~'
const nodes = toMdAst(formulaMarkdown, { disableLink: false, sources: [] }).children
assert.deepEqual(
  nodes.map(({ type }) => type),
  ['paragraph', 'math', 'math', 'code']
)
assert.equal(nodes[0].children[1].type, 'inlineMath')
const references = [
  String.raw`由式 \eqref{eq:sum}，再参看 $ \eqref{eq:sum} $。`,
  String.raw`$$
\begin{aligned}
a&=b\\
&=c
\end{aligned}
\tag{2.3}\label{eq:sum}
$$。`,
  String.raw`结论已证。未知引用 \eqref{eq:missing}。`,
].join('\n\n')
const journal = toMdAst(references, { disableLink: false, sources: [] }).children
assert.deepEqual(
  journal.map(({ type }) => type),
  ['paragraph', 'math', 'paragraph']
)
assert.deepEqual(
  journal[0].children.map(({ type }) => type),
  ['text', 'equationReference', 'text', 'inlineMath', 'text']
)
assert.equal(journal[0].children[1].value, '(2.3)')
assert.equal(journal[0].children[3].value, '(2.3)')
assert.match(journal[1].value, /&=c\.\s*\\end\{aligned\}\s*\\tag\{2\.3\}/)
assert.match(journal[2].children[0].value, /\\eqref\{eq:missing\}/)
const journalHtml = katex.renderToString(formatDisplayMath(journal[1].value, 'web'), {
  displayMode: true,
  leqno: true,
})
assert.match(journalHtml, /^<span class="katex-display leqno">/)
assert.match(journalHtml, /class="tag"/)
const journalTex = latexFromReply(references.split('\n\n').slice(0, 2).join('\n\n'), 'book')
assert.match(journalTex, /\\documentclass\[11pt,a4paper,leqno\]/)
assert.match(journalTex, /由式 \\eqref\{eq:sum\}/)
assert.match(journalTex, /&=c\.\s*\\end\{aligned\}\s*\\tag\{2\.3\}/)
assert.match(journalTex, /\\tag\{2\.3\}\\label\{eq:sum\}/)
const inlinePunctuation = toMdAst(
  String.raw`$$ x=1 $$。

\[\begin{pmatrix}a&b\\c&d\end{pmatrix}\]，

~~~latex
$$
a=b
$$。
~~~`,
  { disableLink: false, sources: [] }
).children
assert.deepEqual(
  inlinePunctuation.map(({ type }) => type),
  ['math', 'math', 'code']
)
assert.equal(inlinePunctuation[0].value, 'x=1.')
assert.match(inlinePunctuation[1].value, /\\end\{pmatrix\},$/)
assert.match(inlinePunctuation[2].value, /\$\$。$/)
const repaired = toMdAst(references + '\n\n' + multline + '\n\n$$\na=b\n$$', {
  disableLink: false,
  sources: [],
}).children
assert.equal(repaired.filter(({ type }) => type === 'math').length, 3)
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

const originalFetch = globalThis.fetch
const range = 'bytes=0-2'
const path = `${latexRuntimeRoute}/bundles/core.raw`
const assetUrl = new URL(`https://example.test/chat/${path}`)
const assetRequest = new Request(assetUrl, { headers: { Range: range } })
try {
  let redirected = false
  globalThis.fetch = async (url, options) => {
    assert.equal(url, latexRuntimeOrigin + '/bundles/core.raw')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers.Range, range)
    return redirected
      ? new Response(null, { status: 302, headers: { Location: 'https://example.net/' } })
      : new Response('abc', { status: 206, headers: { 'Content-Range': 'bytes 0-2/9' } })
  }
  const result = await readLatexRuntime(assetRequest, assetUrl, path)
  assert.equal(result.status, 206)
  assert.equal(result.headers.get('Content-Range'), 'bytes 0-2/9')
  assert.equal(await result.text(), 'abc')
  redirected = true
  assert.equal((await readLatexRuntime(assetRequest, assetUrl, path)).status, 502)
} finally {
  globalThis.fetch = originalFetch
}

console.log('LaTeX export checks passed for all five templates.')
