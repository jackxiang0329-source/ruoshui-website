import { fetchUpstream } from './upstream-fetch.mjs'
// The same definitions drive routing and the private model settings page.
export const modelPresets = [
  {
    id: 'gpt-native',
    label: 'GPT · OpenAI',
    provider: 'gpt',
    protocol: 'responses',
    endpoint: 'https://api.openai.com/v1/responses',
    keyEnv: 'UPSTREAM_OPENAI',
    modelEnv: 'MODEL_GPT',
    model: 'gpt-5.4',
    thinking: 'effort',
    search: 'native',
    codeExecution: true,
    images: true,
    pdf: 'responses',
    maxTokens: 16384,
  },
  {
    id: 'claude-native',
    label: 'Claude · Anthropic',
    provider: 'claude',
    protocol: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    keyEnv: 'UPSTREAM_ANTHROPIC',
    modelEnv: 'MODEL_CLAUDE',
    model: 'claude-sonnet-4-6',
    thinking: 'adaptive',
    search: 'native',
    readLinks: true,
    codeExecution: true,
    images: true,
    pdf: 'anthropic',
    maxTokens: 16384,
  },
  {
    id: 'gemini-native',
    label: 'Gemini · Google',
    provider: 'gemini',
    protocol: 'gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/',
    keyEnv: 'UPSTREAM_GEMINI',
    modelEnv: 'MODEL_GEMINI',
    model: 'gemini-3.5-flash',
    thinking: 'gemini',
    search: 'native',
    readLinks: true,
    codeExecution: true,
    images: true,
    video: true,
    pdf: 'gemini',
    maxTokens: 16384,
  },
  {
    id: 'doubao-native',
    label: '豆包 · 火山方舟',
    provider: 'doubao',
    protocol: 'responses',
    endpoint: 'https://ark.cn-beijing.volces.com/api/v3/responses',
    keyEnv: 'UPSTREAM_DOUBAO',
    modelEnv: 'MODEL_DOUBAO',
    model: 'doubao-seed-2-1-pro-260915',
    thinking: 'doubao',
    search: 'native',
    images: true,
    maxTokens: 8192,
  },
  {
    id: 'qwen-native',
    label: '千问 · 通义',
    provider: 'qwen',
    protocol: 'openai',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    keyEnv: 'UPSTREAM_QWEN',
    modelEnv: 'MODEL_QWEN',
    model: 'qwen3.6-plus',
    thinking: 'qwen',
    search: 'native',
    images: true,
  },
  {
    id: 'qwen-ocr',
    label: '千问 · OCR',
    provider: 'qwen-ocr',
    protocol: 'openai',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    keyEnv: 'UPSTREAM_QWEN',
    modelEnv: 'MODEL_QWEN_OCR',
    model: 'qwen-vl-ocr',
    images: true,
  },
  {
    id: 'kimi-native',
    label: 'Kimi · 月之暗面',
    provider: 'kimi',
    protocol: 'openai',
    endpoint: 'https://api.moonshot.cn/v1/chat/completions',
    keyEnv: 'UPSTREAM_KIMI',
    modelEnv: 'MODEL_KIMI',
    model: 'kimi-k2.5',
    thinking: 'kimi',
    images: true,
    pdf: 'kimi',
  },
]

export function providerFor(entry, endpoint) {
  const { provider, protocol } = entry
  if (
    modelPresets.some(
      (item) =>
        item.provider === provider &&
        item.protocol === protocol &&
        new URL(item.endpoint).origin === endpoint.origin
    )
  )
    return provider
  if (provider === 'kimi' && protocol === 'openai' && endpoint.origin === 'https://api.moonshot.ai')
    return provider
  if (
    ['qwen', 'qwen-ocr'].includes(provider) &&
    protocol === 'openai' &&
    ['dashscope-intl.aliyuncs.com', 'dashscope-us.aliyuncs.com'].includes(endpoint.hostname)
  )
    return provider
  return null
}

export function nativeRequest(route, body, system) {
  if (route.protocol === 'gemini') {
    const tools = []
    if (body.search) tools.push({ googleSearch: {} })
    if (body.readLinks) tools.push({ urlContext: {} })
    if (body.codeExecution) tools.push({ codeExecution: {} })
    return {
      systemInstruction: { parts: [{ text: system }] },
      contents: body.messages.map(({ role, text, files }) => ({
        role: role === 'assistant' ? 'model' : 'user',
        parts: [
          ...(text ? [{ text }] : []),
          ...(files ?? []).map(({ mime, data }) => ({ inlineData: { mimeType: mime, data } })),
        ],
      })),
      generationConfig: {
        maxOutputTokens: route.maxTokens,
        ...(route.thinking === 'gemini'
          ? {
              thinkingConfig: {
                thinkingLevel: body.thinking ? 'HIGH' : 'LOW',
                includeThoughts: Boolean(body.thinking),
              },
            }
          : {}),
      },
      ...(tools.length ? { tools } : {}),
    }
  }
  const tools = []
  if (body.search)
    tools.push(
      route.provider === 'doubao' ? { type: 'web_search', limit: 5 } : { type: 'web_search' }
    )
  if (body.codeExecution) tools.push({ type: 'code_interpreter', container: { type: 'auto' } })
  const input = body.messages.map(({ role, text, files }) => ({
    role,
    content:
      role === 'assistant'
        ? [{ type: 'output_text', text }]
        : [
            ...(text ? [{ type: 'input_text', text }] : []),
            ...(files ?? []).map(({ mime, name, data }) =>
              mime === 'application/pdf'
                ? { type: 'input_file', filename: name, file_data: `data:${mime};base64,${data}` }
                : { type: 'input_image', image_url: `data:${mime};base64,${data}`, detail: 'auto' }
            ),
          ],
  }))
  if (route.provider === 'doubao')
    input.unshift({ role: 'system', content: [{ type: 'input_text', text: system }] })
  return {
    model: route.model,
    stream: true,
    store: false,
    input,
    max_output_tokens: route.maxTokens,
    ...(route.provider === 'doubao'
      ? { thinking: { type: body.thinking ? 'enabled' : 'disabled' } }
      : {
          instructions: system,
          ...(route.thinking === 'effort'
            ? {
                reasoning: {
                  effort: body.thinking ? 'high' : body.search ? 'low' : 'none',
                  ...(body.thinking ? { summary: 'auto' } : {}),
                },
              }
            : {}),
        }),
    ...(tools.length ? { tools } : {}),
  }
}

export function claudeTools(body) {
  const tools = []
  if (body.search) tools.push({ type: 'web_search_20250305', name: 'web_search', max_uses: 5 })
  if (body.readLinks)
    tools.push({
      type: 'web_fetch_20250910',
      name: 'web_fetch',
      max_uses: 4,
      citations: { enabled: true },
    })
  if (body.codeExecution) tools.push({ type: 'code_execution_20250825', name: 'code_execution' })
  return tools
}

async function kimiDocument(route, file, signal) {
  const base = new URL('/v1/files', route.endpoint).href
  const headers = { Authorization: `Bearer ${route.key}` }
  const raw = atob(file.data)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const form = new FormData()
  form.set('purpose', 'file-extract')
  form.set('file', new Blob([bytes], { type: file.mime }), file.name)
  const uploaded = await fetchUpstream(base, {
    method: 'POST',
    headers,
    body: form,
    signal,
  })
  if (!uploaded.ok) throw new Error('Kimi PDF upload failed')
  const { id } = await uploaded.json()
  if (typeof id !== 'string' || !id) throw new Error('Kimi returned no file identifier')
  const url = `${base}/${encodeURIComponent(id)}`
  try {
    const content = await fetchUpstream(`${url}/content`, { headers, signal })
    if (!content.ok) throw new Error('Kimi PDF extraction failed')
    const text = content.headers.get('content-type')?.includes('application/json')
      ? (await content.json()).content
      : await content.text()
    if (typeof text !== 'string' || !text.trim()) throw new Error('The PDF has no extractable text')
    if (text.length > 400000) throw new Error('The extracted PDF exceeds the conversation limit')
    return `\n\n[PDF: ${file.name.replace(/[\r\n\[\]]/g, ' ')}]\n${text}\n[/PDF]`
  } finally {
    const deletion = await fetchUpstream(url, {
      method: 'DELETE',
      headers,
      signal: AbortSignal.timeout(10000),
    }).catch(() => null)
    if (!deletion?.ok && deletion?.status !== 404)
      console.warn('Kimi did not confirm deletion of a temporary PDF')
  }
}

export async function withKimiText(route, body, signal) {
  const documents = new Map()
  const messages = []
  for (const message of body.messages) {
    let text = message.text
    const files = []
    for (const file of message.files ?? []) {
      if (file.mime !== 'application/pdf') {
        files.push(file)
        continue
      }
      if (!documents.has(file.data)) {
        if (documents.size >= 4) throw new Error('Kimi accepts up to four PDFs in one request')
        documents.set(file.data, await kimiDocument(route, file, signal))
      }
      text += documents.get(file.data)
    }
    messages.push({ ...message, text, files })
  }
  return { ...body, messages }
}
