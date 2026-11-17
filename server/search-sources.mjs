const publishers = [
  [/\bcloudflare\b/i, ['developers.cloudflare.com', 'cloudflare.com', 'cloudflarestatus.com']],
  [/\b(?:openai|chatgpt|codex)\b/i, ['developers.openai.com', 'help.openai.com', 'openai.com']],
  [
    /\b(?:anthropic|claude)\b/i,
    ['docs.anthropic.com', 'platform.claude.com', 'anthropic.com', 'claude.com'],
  ],
  [
    /\b(?:gemini|google ai studio|gemma)\b/i,
    [
      'ai.google.dev',
      'blog.google',
      'deepmind.google',
      'cloud.google.com',
      'docs.cloud.google.com',
    ],
  ],
  [/\b(?:github|copilot)\b/i, ['docs.github.com', 'github.blog', 'githubstatus.com']],
  [/\bmineru\b/i, ['mineru.net', 'opendatalab.github.io']],
  [/\b(?:amd|token lab|token factory)\b/i, ['amd.com', 'amd.com.cn']],
  [/\b(?:nvidia|nim)\b|英伟达/i, ['nvidia.com']],
  [/\b(?:deepseek)\b|深度求索/i, ['deepseek.com']],
  [/\bqwen\b|通义千问/i, ['qwen.ai', 'qwenlm.github.io', 'help.aliyun.com', 'alibabacloud.com']],
  [/\b(?:tavily)\b/i, ['tavily.com']],
  [/\b(?:imo)\b|国际数学奥林匹克/i, ['imo-official.org']],
  [/教育部|教育考试院|中国教育考试网/i, ['moe.gov.cn', 'neea.edu.cn']],
  [/国家税务总局|个税|个人所得税/i, ['chinatax.gov.cn', 'gov.cn']],
  [/国家统计局/i, ['stats.gov.cn']],
  [/中国人民银行|央行/i, ['pbc.gov.cn']],
  [/\bwho\b(?=\s+guidelines?)|世界卫生组织/i, ['who.int']],
  [/\bfda\b/i, ['fda.gov']],
  [/\bcdc\b/i, ['cdc.gov']],
  [/\birs\b/i, ['irs.gov']],
  [/\bnist\b/i, ['nist.gov']],
]

const governmentHost = /(?:^|\.)(?:gov(?:\.[a-z]{2})?|gouv\.fr|europa\.eu)$/i
const domainMatch = (host, domain) => host === domain || host.endsWith(`.${domain}`)
const docsHost = (host) =>
  /^(?:docs?|developers?|help|support)\./i.test(host) ||
  ['ai.google.dev', 'platform.claude.com'].includes(host)

export function searchPlan(prompt) {
  const preset = /^新闻分析[：:]\s*过去\s*(24\s*小时|7\s*天)[，,]\s*([^\n]+)/u.exec(prompt.trim())
  const text = (preset?.[2] ?? prompt).replace(/\s+/g, ' ').trim()
  const today = /今天|今日|实时|过去\s*24\s*小时|\b(?:today|right now|last 24 hours)\b/i.test(text)
  const week = /过去\s*7\s*天|本周|近一周|\b(?:this week|last 7 days|past week)\b/i.test(text)
  const news =
    !!preset ||
    (/新闻|头条|快讯|时事|\b(?:news|headlines)\b/i.test(text) &&
      (today || week || /最新|近期|最近|\b(?:latest|recent|breaking)\b/i.test(text)))
  const newsWindow = /^7/u.test(preset?.[1] ?? '') || (!preset && week) ? 'week' : 'day'
  const matches = [...text.matchAll(/\bsite:((?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,})(?![a-z0-9.-])/gi)]
  const requested = [...new Set(matches.map((match) => match[1].toLowerCase()))].slice(0, 8)
  const official = [
    ...new Set(publishers.flatMap(([pattern, domains]) => (pattern.test(text) ? domains : []))),
  ].slice(0, 20)
  const explicitOfficial =
    /(?:只(?:看|查|用|参考|检索)|仅(?:看|查|用|参考|检索|限)?)[^，。？；?!]{0,24}(?:官方|官网)|official (?:sources?|sites?) only|only (?:cite |use )?official/i.test(
      text
    )
  const documentation =
    /文档|接口|规格|参数|上限|限额|限制|\b(?:docs|documentation|api|limits?|specifications?)\b/i.test(
      text
    )
  const docsDomains = documentation && !explicitOfficial ? official.filter(docsHost) : []
  const domains = requested.length
    ? requested
    : news && !explicitOfficial
      ? []
      : docsDomains.length
        ? docsDomains
        : official
  const queryText = text
    .replace(/\bsite:(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}(?![a-z0-9.-])/gi, '')
    .trim()
  const query = Array.from(queryText || requested.join(' '))
    .slice(0, 380)
    .join('')
  return {
    query,
    domains,
    official,
    requested,
    explicitOfficial,
    documentation,
    repository: /https:\/\/github\.com\/([a-z0-9-]{1,39}\/[-a-z0-9_.]{1,100})(?=[/\s?#]|$)/i.exec(
      text
    )?.[1],
    news,
    timeRange: news
      ? newsWindow
      : today
        ? 'day'
        : week
          ? 'week'
          : /最新|近期|最近|现行|目前|现任|本月|截至|\b(?:latest|recent|current|this month)\b/i.test(
                text
              )
            ? 'month'
            : null,
  }
}

export function isDocumentation(url) {
  return docsHost(url.hostname) || /\/(?:docs|documentation|references?)\//i.test(url.pathname)
}

export function sourceType(host, plan) {
  if (
    plan.official.some((domain) => domainMatch(host, domain)) ||
    (!plan.official.length && governmentHost.test(host))
  ) {
    return 'official'
  }
  if (plan.requested.some((domain) => domainMatch(host, domain))) return 'requested'
  return 'other'
}

export function respectsScope(host, plan, domains) {
  if (domains.length && !domains.some((domain) => domainMatch(host, domain))) return false
  if (plan.requested.length) return plan.requested.some((domain) => domainMatch(host, domain))
  if (plan.explicitOfficial && plan.official.length) {
    return plan.official.some((domain) => domainMatch(host, domain))
  }
  return !plan.explicitOfficial || sourceType(host, plan) === 'official'
}
