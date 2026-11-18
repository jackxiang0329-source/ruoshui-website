import { spawnSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const projectName = 'sqrs'
const origin = 'https://sqrs.pages.dev'
const assets = resolve('dist-study')
const account = process.env.CLOUDFLARE_ACCOUNT_ID
const token = process.env.CLOUDFLARE_API_TOKEN
const commit = process.env.GITHUB_SHA
const wrangler = process.argv[2]

async function productionBranch() {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${projectName}`
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data?.success !== true) {
    throw new Error(
      `Cloudflare project lookup failed (HTTP ${response.status}). Check the Pages Edit permission and account.`
    )
  }
  const project = data.result
  if (project?.name !== projectName || project.subdomain !== new URL(origin).hostname) {
    throw new Error('Cloudflare project did not match sqrs.pages.dev.')
  }
  if (!project.deployment_configs?.production?.d1_databases?.STUDY_DB) {
    throw new Error('The production STUDY_DB binding is missing. Check the existing sqrs project.')
  }
  const branch = project.production_branch
  if (typeof branch !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(branch)) {
    throw new Error('Cloudflare did not return a valid production branch.')
  }
  return branch
}

async function verifyWebsite(entry) {
  const get = (path) =>
    fetch(origin + path, {
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    })
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const ready = await (async () => {
      const [login, guest, history, guestHistory] = await Promise.all([
        get('/chat/login'),
        get('/chat/local/'),
        get('/chat/api/history'),
        get('/chat/local/api/history'),
      ])
      const [loginPage, guestPage] = await Promise.all([login.text(), guest.text()])
      return (
        login.status === 200 &&
        loginPage.includes('href="/chat/local/"') &&
        guest.status === 200 &&
        guestPage.includes(entry) &&
        history.status === 401 &&
        history.headers.has('X-Chat-Session-Required') &&
        guestHistory.status === 403
      )
    })().catch(() => false)
    if (ready) return
    if (attempt < 9) await wait(3000)
  }
  throw new Error('Upload finished, but the new production site did not pass the smoke test.')
}

async function deploy() {
  if (
    !token ||
    !/^[a-f0-9]{32}$/i.test(account ?? '') ||
    !/^[a-f0-9]{40}$/i.test(commit ?? '') ||
    !wrangler
  ) {
    throw new Error(
      'CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GITHUB_SHA and the Wrangler CLI path are required.'
    )
  }
  const index = await readFile(join(assets, 'chat/index.html'), 'utf8')
  const entry = index.match(/<script[^>]*src="(static\/js\/main\.[a-f0-9]+\.js)"/)?.[1]
  if (!entry) throw new Error('The production build did not contain a chat entry script.')
  const branch = await productionBranch()
  const staging = await mkdtemp(join(tmpdir(), 'sqrs-pages-'))
  try {
    // Staging outside the checkout uses the project's existing Cloudflare bindings.
    await cp(assets, join(staging, 'site'), { recursive: true })
    const result = spawnSync(
      process.execPath,
      [
        resolve(wrangler),
        'pages',
        'deploy',
        'site',
        `--project-name=${projectName}`,
        `--branch=${branch}`,
        `--commit-hash=${commit}`,
        '--commit-dirty=false',
      ],
      { cwd: staging, stdio: 'inherit' }
    )
    if (result.error || result.status !== 0) {
      throw new Error('Wrangler could not publish the production deployment.')
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
  await verifyWebsite(entry)
  console.log(`Verified Cloudflare production deployment: ${origin}/chat/login`)
}

deploy().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
