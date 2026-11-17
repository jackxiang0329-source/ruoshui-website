import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readLatexRuntime } from '../server/latex-runtime.mjs'
import { latexRuntimeOrigin, latexRuntimeRoute } from '../src/services/latexRuntime.ts'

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
