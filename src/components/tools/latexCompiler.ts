import { SiglumCompiler } from '@siglum/engine/compiler'
import { appUrl } from '../../app/basePath.js'

const runtime = 'https://packages.siglum.org/releases/tl2026-0cc2592f50103429'

export function createCompiler() {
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
