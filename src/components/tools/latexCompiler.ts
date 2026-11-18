import { SiglumCompiler } from '@siglum/engine/compiler'
import type { LatexEngine } from '../../services/markdown/latexExport.js'
import { appUrl, isLocalChat } from '../../app/basePath.js'

import { latexRuntimeOrigin, latexRuntimeRoute } from '../../services/latexRuntime.js'

export function createCompiler(viaSite: boolean) {
  const runtime =
    __PRIVATE_CHAT__ && !isLocalChat && viaSite
      ? new URL(appUrl(latexRuntimeRoute), location.href).href
      : latexRuntimeOrigin
  return new SiglumCompiler({
    wasmUrl: `${runtime}/wasm/busytex.wasm`,
    bundlesUrl: `${runtime}/bundles`,
    ctanProxyUrl: runtime,
    workerUrl: appUrl('static/latex/worker.js'),
    jsUrl: appUrl('static/latex/busytex.js'),
    xzwasmUrl: appUrl('static/latex/xzwasm.js'),
    enableDocCache: false,
  })
}

export async function compileLatex(
  compiler: SiglumCompiler,
  source: string,
  engine: LatexEngine,
  mainFile: string,
  additionalFiles: Record<string, Uint8Array>,
  signal: AbortSignal
) {
  await compiler.init()
  signal.throwIfAborted()
  if (
    engine === 'pdflatex' &&
    /\\begin\{CJK\*?\}\{UTF8\}\{(?:gbsn|gkai|bsmi|bkai)\}/.test(source) &&
    !(await compiler.ctanFetcher.fetchTexLivePackage('arphic'))
  ) {
    throw new Error('中文字体未能下载，请检查网络后重试。')
  }
  signal.throwIfAborted()
  return await compiler.compile(source, { engine, mainFile, additionalFiles, useCache: false })
}
