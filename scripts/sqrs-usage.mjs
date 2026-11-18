const api = 'https://api.cloudflare.com/client/v4'
const project = 'sqrs'
const account = process.env.CLOUDFLARE_ACCOUNT_ID
const pagesToken = process.env.CLOUDFLARE_API_TOKEN
const analyticsToken = process.env.CLOUDFLARE_ANALYTICS_TOKEN || pagesToken

if (!/^[a-f0-9]{32}$/i.test(account ?? '') || !pagesToken) {
  console.error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN before running this report.')
  process.exit(1)
}

const end = new Date()
const start = new Date(end)
start.setUTCHours(0, 0, 0, 0)
const report = { windowStart: start.toISOString(), windowEnd: end.toISOString(), project }
const pagesProject = '/accounts/' + account + '/pages/projects/' + project

async function call(path, token, body) {
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data || data.success === false || data.errors?.length) {
    const reason = (data?.errors ?? []).map((error) => error?.message).join(' ')
    if (
      path === '/graphql' &&
      (response.status === 401 ||
        response.status === 403 ||
        /authoriz|authenticat|permission|access denied/i.test(reason))
    ) {
      throw new Error(
        'Analytics access denied. Use CLOUDFLARE_ANALYTICS_TOKEN with Account Analytics Read.'
      )
    }
    throw new Error(
      'Cloudflare ' +
        (path === '/graphql' ? 'Analytics' : 'Pages') +
        ' request failed (HTTP ' +
        response.status +
        ').'
    )
  }
  return data
}

async function deployments() {
  let count = 0
  for (let page = 1; ; page++) {
    const data = await call(
      pagesProject + '/deployments?env=production&per_page=10&page=' + page,
      pagesToken
    )
    const rows = data.result
    if (!Array.isArray(rows)) throw new Error('No Pages deployment records returned.')
    for (const deploy of rows) {
      const created = Date.parse(deploy.created_on)
      if (created >= start.getTime() && created <= end.getTime()) count++
    }
    if (
      rows.length < 10 ||
      rows.some((deploy) => Date.parse(deploy.created_on) < start.getTime()) ||
      page >= (data.result_info?.total_pages ?? Infinity)
    )
      return count
  }
}

async function metrics() {
  const { result } = await call(pagesProject, pagesToken)
  const script = result?.production_script_name
  if (typeof script !== 'string' || !script)
    throw new Error('The Pages project did not report a production script name.')
  const query = `
    query Usage($accountTag: string, $start: string, $end: string, $script: string) {
      viewer {
        accounts(filter: {accountTag: $accountTag}) {
          project: workersInvocationsAdaptive(limit: 1, filter: {
            scriptName: $script, datetime_geq: $start, datetime_leq: $end
          }) { sum { requests errors } }
          account: workersInvocationsAdaptive(limit: 1, filter: {
            datetime_geq: $start, datetime_leq: $end
          }) { sum { requests errors } }
        }
      }
    }`
  const data = await call('/graphql', analyticsToken, {
    query,
    variables: { accountTag: account, start: report.windowStart, end: report.windowEnd, script },
  })
  const values = data.data?.viewer?.accounts?.[0]
  if (!values) throw new Error('No Workers analytics dataset was returned for this account.')
  const resultFor = (rows) => {
    const sum = rows?.[0]?.sum
    if (!Number.isFinite(sum?.requests) || !Number.isFinite(sum?.errors)) return null
    return {
      requests: sum.requests,
      invocationErrors: sum.errors,
      invocationErrorRate: sum.requests ? sum.errors / sum.requests : null,
    }
  }
  return { production: resultFor(values.project), account: resultFor(values.account) }
}

const [deploymentResult, metricsResult] = await Promise.allSettled([deployments(), metrics()])
if (deploymentResult.status === 'fulfilled') {
  report.productionDeployments = deploymentResult.value
} else {
  report.deploymentsError = deploymentResult.reason.message
}
if (metricsResult.status === 'fulfilled') {
  report.functions = metricsResult.value
} else {
  report.functionsError = metricsResult.reason.message
}
console.log(JSON.stringify(report, null, 2))
if (deploymentResult.status === 'rejected' || metricsResult.status === 'rejected')
  process.exitCode = 1
