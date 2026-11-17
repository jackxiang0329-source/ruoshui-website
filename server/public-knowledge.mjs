import { fetchUpstream } from './upstream-fetch.mjs'

const day = 86400000
const feedCache = new Map()
const tech =
  /\b(?:ai|openai|chatgpt|claude|anthropic|gemini|google|deepmind|github|cloudflare|software|nvidia|qwen|deepseek|release|programming)\b|人工智能|大模型|科技|软件|开源/i
const research =
  /\b(?:research|papers?|arxiv|doi|studies|journal|preprint)\b|论文|学术|预印本|研究进展/i
const catalogs = [
  [
    /\b(?:openai|chatgpt|codex|gpt[-\d])\b/i,
    'https://openai.com/news/rss.xml',
    /(^|\.)openai\.com$/,
  ],
  [
    /\b(?:gemini|deepmind|google ai)\b/i,
    'https://deepmind.google/blog/rss.xml',
    /(^|\.)deepmind\.google$/,
  ],
  [/\bcloudflare\b/i, 'https://blog.cloudflare.com/rss/', /(^|\.)cloudflare\.com$/],
  [/\b(?:github|copilot)\b/i, 'https://github.blog/changelog/feed/', /(^|\.)github\.blog$/],
  [
    /美联储|\bfederal reserve\b|\bfomc\b/i,
    'https://www.federalreserve.gov/feeds/press_all.xml',
    /(^|\.)federalreserve\.gov$/,
  ],
  [
    /美国证券交易委员会|\b(?:sec enforcement|sec rulemaking)\b/i,
    'https://www.sec.gov/news/pressreleases.rss',
    /(^|\.)sec\.gov$/,
  ],
  [
    /联合国|国际新闻|全球新闻|世界新闻|\b(?:united nations|world news|international news)\b/i,
    'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
    /(^|\.)un\.org$/,
  ],
]
const arxivCategories = [
  [/数学分析|调和分析|\b(?:mathematical|real|classical|harmonic) analysis\b/i, 'math.CA'],
  [/偏微分方程|\b(?:partial differential equations?|pde)\b/i, 'math.AP'],
  [/概率论|\bprobability theory\b/i, 'math.PR'],
  [/人工智能|大模型|\bartificial intelligence\b/i, 'cs.AI'],
]
const broadWorld = /^(?:国际新闻|全球新闻|世界新闻|world news|international news)$/i

const genericTech =
  /^(?:ai|人工智能(?:行业|新闻)?|大模型(?:行业|新闻)?|科技(?:行业|新闻)?|technology|artificial intelligence)(?:\s+(?:industry|news|updates?))*$/i
const aliases = [
  [/人工智能|大模型/g, ' artificial intelligence '],
  [/国际新闻|全球新闻/g, ' world news '],
  [/美联储/g, ' Federal Reserve '],
  [/气候变化/g, ' climate change '],
  [/英伟达/g, ' NVIDIA '],
]
const fillers =
  /^(?:the|a|an|is|in|has|of|what|and|about|by|at|was|new|latest|today|recent|current|news|updates?|releases?|industry|now|this|week|last|days?|only|official|summari[sz]e|check|published|past|month|find|list|already|are|were|please|research|papers?|publication|academic|studies|study|preprints?|journals?|about)$/i

function subject(query) {
  const translated = aliases.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    query
  )
  const ascii = (translated.match(/[a-z][\w.-]*/gi) ?? []).filter((term) => !fillers.test(term))
  if (ascii.length) return ascii.slice(0, 7).join(' ')
  return translated
    .replace(
      /请|帮我|查一下|只查|只看|官方公告|总结|最新|最近|今天|过去\s*\d+\s*(?:小时|天)|近一周|发布了什么|有何更新|新闻|报道|是什么|有哪些|如何|怎么样/gu,
      ' '
    )
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

function plain(html = '') {
  return String(html)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(x[\da-f]+|\d+)|([a-z]+));/gi, (entity, number, name) => {
      if (number) {
        const code =
          number[0].toLowerCase() === 'x' ? parseInt(number.slice(1), 16) : Number(number)
        return code > 0 && code < 1114112 ? String.fromCodePoint(code) : ' '
      }
      return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[name] ?? entity
    })
    .replace(/\s+/g, ' ')
    .trim()
}

async function responseAt(url, accept, signal) {
  const response = await fetchUpstream(url, {
    headers: { Accept: accept, 'User-Agent': 'SQRSChat/1.1 (https://sqrs.pages.dev)' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5200)]),
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Error('Public source returned HTTP ' + response.status)
  }
  return response
}

async function json(url, signal) {
  return (await responseAt(url, 'application/json', signal)).json()
}

const field = (xml, name) =>
  plain(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i').exec(xml)?.[1])

async function fetchFeed(url, publisher, signal) {
  const existing = feedCache.get(url)
  if (existing && existing.expires > Date.now()) return existing.items
  const response = await responseAt(
    url,
    'application/rss+xml, application/xml, text/xml, */*;q=0.5',
    signal
  )
  const xml = (await response.text()).slice(0, 1_000_000)
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)]
    .slice(0, 35)
    .flatMap(([, part]) => {
      const link = field(part, 'link')
      const title = field(part, 'title')
      try {
        const target = new URL(link)
        if (target.protocol !== 'https:' || !publisher.test(target.hostname) || !title) return []
      } catch {
        return []
      }
      return [
        {
          url: link,
          title,
          content: field(part, 'description').slice(0, 600) || title,
          published_date: field(part, 'pubDate') || field(part, 'dc:date'),
          provider: 'publisher RSS',
          score: 0.86,
        },
      ]
    })
  if (items.length) feedCache.set(url, { expires: Date.now() + 180_000, items })
  return items
}

function since(plan) {
  return Date.now() - (plan.timeRange === 'day' ? 1 : plan.timeRange === 'week' ? 7 : 31) * day
}

async function hn(query, plan, signal) {
  const url = new URL('https://hn.algolia.com/api/v1/search_by_date')
  url.search = new URLSearchParams({
    query,
    tags: 'story',
    hitsPerPage: '12',
    numericFilters: 'created_at_i>' + Math.floor(since(plan) / 1000),
  }).toString()
  const data = await json(url.href, signal)
  return (data.hits ?? []).map((item) => ({
    url: item.url || 'https://news.ycombinator.com/item?id=' + item.objectID,
    title: plain(item.title),
    content:
      'Hacker News submission title: ' +
      plain(item.title) +
      '. Submission metadata; the article body was not retrieved.',
    observed_at: item.created_at,
    provider: 'Hacker News',
    score: 0.58,
  }))
}

async function gdelt(query, plan, signal) {
  const url = new URL('https://api.gdeltproject.org/api/v2/doc/doc')
  url.search = new URLSearchParams({
    query: query.replace(/[():"{}]/g, ' '),
    mode: 'artlist',
    format: 'json',
    maxrecords: '12',
    timespan: plan.timeRange === 'day' ? '24h' : plan.timeRange === 'week' ? '7d' : '1m',
    sort: 'datedesc',
  }).toString()
  const data = await json(url.href, signal)
  return (data.articles ?? []).map((item) => ({
    url: item.url,
    title: plain(item.title),
    content:
      'GDELT indexed headline: ' + plain(item.title) + '. The article body was not retrieved.',
    observed_at: item.seendate?.replace(
      /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,
      '$1-$2-$3T$4:$5:$6Z'
    ),
    provider: 'GDELT',
    score: 0.59,
  }))
}

function relevantTitle(value, query) {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 2)
  const text = value.toLowerCase()
  return (
    !terms.length || terms.filter((term) => text.includes(term)).length >= Math.min(2, terms.length)
  )
}

async function crossref(query, plan, signal) {
  const url = new URL('https://api.crossref.org/works')
  url.search = new URLSearchParams({
    query,
    rows: '6',
    filter: 'from-pub-date:' + new Date(since(plan)).toISOString().slice(0, 10),
    select: 'DOI,title,container-title,published,abstract',
    sort: 'score',
    order: 'desc',
  }).toString()
  const data = await json(url.href, signal)
  return (data.message?.items ?? []).flatMap((item) => {
    const [year, month, date] = item.published?.['date-parts']?.[0] ?? []
    const title = plain(item.title?.[0])
    const abstract = plain(item.abstract)
    if (
      !item.DOI ||
      !title ||
      !year ||
      !month ||
      !date ||
      !relevantTitle(title + ' ' + abstract, query)
    )
      return []
    return [
      {
        url: 'https://doi.org/' + item.DOI,
        title,
        content: [title, plain(item['container-title']?.[0]), abstract]
          .filter(Boolean)
          .join('. ')
          .slice(0, 850),
        published_date: new Date(Date.UTC(year, month - 1, date)).toISOString(),
        provider: 'Crossref',
        score: 0.76,
      },
    ]
  })
}

async function githubReleases(repository, signal) {
  const data = await json(
    'https://api.github.com/repos/' + repository + '/releases?per_page=8',
    signal
  )
  return (Array.isArray(data) ? data : []).flatMap((release) => {
    if (release.draft || typeof release.tag_name !== 'string' || !release.published_at) return []
    const title = plain(release.name || release.tag_name)
    return [
      {
        url:
          'https://github.com/' +
          repository +
          '/releases/tag/' +
          encodeURIComponent(release.tag_name),
        title,
        content:
          (release.prerelease ? 'Prerelease. ' : '') + (plain(release.body).slice(0, 850) || title),
        published_date: release.published_at,
        provider: 'GitHub repository releases',
        score: 0.97,
      },
    ]
  })
}

async function wikipedia(query, signal) {
  const lang = /\p{Script=Han}/u.test(query) ? 'zh' : 'en'
  const base = 'https://' + lang + '.wikipedia.org'
  const url = new URL(base + '/w/rest.php/v1/search/page')
  url.search = new URLSearchParams({ q: query, limit: '4' }).toString()
  const data = await json(url.href, signal)
  return (data.pages ?? []).map((item) => ({
    url: base + '/wiki/' + encodeURIComponent(item.key),
    title: plain(item.title),
    content: plain(item.excerpt || item.description),
    provider: 'Wikipedia background',
    score: 0.45,
  }))
}

async function searx(base, query, plan, signal) {
  const url = new URL(base)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return []
  url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/search$/, '') + '/search'
  url.search = new URLSearchParams({
    q: query,
    format: 'json',
    ...(plan.news ? { categories: 'news' } : {}),
    ...(plan.timeRange ? { time_range: plan.timeRange } : {}),
  }).toString()
  const data = await json(url.href, signal)
  return (data.results ?? []).slice(0, 8).map((item) => ({
    url: item.url,
    title: plain(item.title),
    content: plain(item.content),
    published_date: item.publishedDate,
    provider: 'SearXNG',
    score: 0.66,
  }))
}

export async function publicKnowledge(plan, env, signal) {
  const query = subject(plan.query).trim()
  const probes = []
  if (plan.repository) probes.push(githubReleases(plan.repository, signal))
  const named = catalogs.filter(
    ([pattern, , publisher]) =>
      pattern.test(plan.query) || plan.requested.some((host) => publisher.test(host))
  )
  const broadTech = genericTech.test(plan.query.trim())
  const feeds = named.length ? named : broadTech ? catalogs.slice(0, 4) : []
  for (const [pattern, url, publisher] of feeds.slice(0, 4)) {
    const terms = query.split(/\s+/).filter((term) => term.length >= 2 && !pattern.test(term))
    probes.push(
      fetchFeed(url, publisher, signal).then((items) =>
        items.filter((item) => {
          const text = (item.title + ' ' + item.content).toLowerCase()
          return (
            broadTech ||
            broadWorld.test(plan.query) ||
            !terms.length ||
            terms.some((term) => text.includes(term.toLowerCase()))
          )
        })
      )
    )
  }
  if (query && !plan.explicitOfficial && !plan.repository) {
    if (research.test(plan.query) && !plan.requested.length) {
      const category = arxivCategories.find(([pattern]) => pattern.test(plan.query))?.[1]
      if (category) {
        probes.push(
          fetchFeed('https://rss.arxiv.org/rss/' + category, /(^|\.)arxiv\.org$/, signal).then(
            (items) =>
              items.slice(0, 8).map((item) => ({
                ...item,
                provider: 'arXiv preprint',
                content: 'Preprint. ' + item.content,
                score: 0.9,
              }))
          )
        )
      }
      probes.push(crossref(query, plan, signal))
    } else if (plan.timeRange || plan.news) {
      if (tech.test(plan.query)) probes.push(hn(query, plan, signal))
      if (!plan.requested.length || !feeds.length) probes.push(gdelt(query, plan, signal))
    } else if (!plan.requested.length) {
      probes.push(wikipedia(query, signal))
    }
  }
  if (env.SEARCH_SEARXNG_URL && query) {
    const sites = plan.requested.length
      ? plan.requested
      : plan.explicitOfficial
        ? plan.official
        : []
    const scope = sites.length ? ' (' + sites.map((site) => 'site:' + site).join(' OR ') + ')' : ''
    probes.push(searx(env.SEARCH_SEARXNG_URL, query + scope, plan, signal))
  }
  const results = await Promise.allSettled(probes)
  signal.throwIfAborted()
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
}
