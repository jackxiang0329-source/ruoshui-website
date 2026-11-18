import { answerGuidance } from '../chat/answerGuidance.js'
import { appUrl, isLocalChat } from '../../app/basePath.js'
import {
  compatibleEndpoint,
  deviceEndpoint,
  deviceModelList,
  openCodeModelCatalog,
  readProbeMetadata,
  deviceRoutePrefix,
  type DeviceApi,
  type DeviceConnection,
} from '../deviceApi.js'
import { responseOutputText, responsesInput } from './responsesRequest.js'
import { useProviders } from '../providers.js'
import { needsCurrentSources } from '../searchIntent.js'
import { ApiError, request } from './client.js'
import { claudeExecutionResult, normalizeNativeStream } from './nativeGateway.js'
import { readMessageEvent } from './parseEvent.js'
import { readServerSentEvents } from './sse.js'
import type { MessageStreamEvent, MessageUsage, StopReason, TextCitation } from './types.js'

export type GatewayFile = { name: string; mime: string; data: string }
export type GatewayMessage = { role: 'user' | 'assistant'; text: string; files?: GatewayFile[] }

type CitationData = {
  type?: string
  title?: string | null
  url?: string
  cited_text?: string
  url_citation?: CitationData
}

const citation = (source: CitationData, text = ''): TextCitation | undefined => {
  const value = source.url_citation ?? source
  if (!value.url || !/^https?:\/\//i.test(value.url)) {
    return
  }
  return {
    type: 'web_search_result_location',
    url: value.url,
    title: value.title ?? null,
    cited_text: value.cited_text ?? text,
    encrypted_index: '',
  }
}

function sharedCitations(header: string | null): TextCitation[] {
  if (!header) {
    return []
  }
  try {
    const bytes = Uint8Array.from(atob(header), (char) => char.charCodeAt(0))
    const items: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (Array.isArray(items)) {
      return items.flatMap((entry) => {
        if (!entry || typeof entry.url !== 'string' || typeof entry.title !== 'string') {
          return []
        }
        const item = citation(entry)
        return item ? [item] : []
      })
    }
  } catch {
    // A malformed auxiliary header does not invalidate an otherwise readable reply.
  }
  return []
}

type OpenAiChunk = {
  model?: string
  search_results?: (CitationData & { link?: string })[]
  error?: { message?: string }
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number }
  }
  choices?: {
    delta?: {
      content?: string | null
      reasoning?: string | null
      reasoning_content?: string | null
      annotations?: CitationData[]
    }
    message?: { annotations?: CitationData[] }
    finish_reason?: string | null
  }[]
}

const stopReason = (value?: string | null): StopReason =>
  value === 'length' || value === 'max_tokens'
    ? 'max_tokens'
    : value === 'content_filter' || value === 'refusal'
      ? 'refusal'
      : value === 'tool_calls' || value === 'tool_use'
        ? 'tool_use'
        : 'end_turn'

async function* openAiChunks(
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal
): AsyncGenerator<OpenAiChunk | null> {
  for await (const { data } of readServerSentEvents(stream, signal)) {
    if (data === '[DONE]') {
      yield null
      return
    }
    try {
      yield JSON.parse(data) as OpenAiChunk
    } catch {
      /* ignore invalid SSE frames */
    }
  }
}

async function* openAiEvents(
  chunks: AsyncIterable<OpenAiChunk | null>,
  model: string,
  showThinking: boolean,
  signal: AbortSignal
): AsyncGenerator<MessageStreamEvent> {
  let thinking = false
  let textStarted = false
  let text = ''
  let started = false
  let end: StopReason | undefined
  let usage: MessageUsage | undefined
  const citations = new Map<string, TextCitation>()

  for await (const value of chunks) {
    if (!value) {
      if (started) {
        end ??= 'end_turn'
      }
      break
    }
    if (value.error) {
      throw new ApiError('stream', value.error.message ?? 'Upstream stream error')
    }
    if (!started) {
      started = true
      yield { type: 'message_start', message: { id: crypto.randomUUID(), model } }
    }
    if (value.usage) {
      const cached = value.usage.prompt_tokens_details?.cached_tokens ?? 0
      usage = {
        input_tokens: Math.max(0, (value.usage.prompt_tokens ?? 0) - cached),
        cache_read_input_tokens: cached,
        cache_creation_input_tokens: 0,
        output_tokens: value.usage.completion_tokens ?? 0,
      }
    }
    for (const source of value.search_results ?? []) {
      const item = citation({ ...source, url: source.url ?? source.link })
      if (item) {
        citations.set(item.url, item)
      }
    }
    const choice = value.choices?.[0]
    if (!choice) {
      continue
    }
    if (choice.finish_reason) {
      end = stopReason(choice.finish_reason)
    }
    const delta = choice.delta
    const reasoning = delta?.reasoning ?? delta?.reasoning_content
    if (showThinking && typeof reasoning === 'string' && reasoning && !textStarted) {
      if (!thinking) {
        thinking = true
        yield {
          type: 'content_block_start',
          index: 0,
          content_block: { type: 'thinking', thinking: '', signature: '' },
        }
      }
      yield {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: reasoning },
      }
    }
    if (typeof delta?.content === 'string' && delta.content) {
      if (!textStarted) {
        textStarted = true
        if (thinking) {
          yield { type: 'content_block_stop', index: 0 }
        }
        yield { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }
      }
      text += delta.content
      yield {
        type: 'content_block_delta',
        index: 1,
        delta: { type: 'text_delta', text: delta.content },
      }
    }
    for (const source of delta?.annotations ?? choice.message?.annotations ?? []) {
      const item = citation(source.url_citation ?? source)
      if (item) {
        citations.set(item.url, item)
      }
    }
  }

  signal.throwIfAborted()
  if (!started || !end) {
    throw new ApiError('interrupted', '')
  }
  if (textStarted) {
    for (const item of citations.values()) {
      yield {
        type: 'content_block_delta',
        index: 1,
        delta: { type: 'citations_delta', citation: { ...item, cited_text: text.trim() } },
      }
    }
    yield { type: 'content_block_stop', index: 1 }
  } else if (thinking) {
    yield { type: 'content_block_stop', index: 0 }
  }
  yield { type: 'message_delta', delta: { stop_reason: end, stop_sequence: null }, usage }
  yield { type: 'message_stop' }
}

async function* anthropicEvents(
  stream: ReadableStream<Uint8Array>,
  model: string,
  signal: AbortSignal
): AsyncGenerator<MessageStreamEvent> {
  const textBlocks = new Map<number, string>()
  for await (const { data } of readServerSentEvents(stream, signal)) {
    let raw
    try {
      raw = JSON.parse(data)
    } catch {
      continue
    }
    if (!raw || typeof raw !== 'object') {
      continue
    }
    if (raw.type === 'error') {
      throw new ApiError('stream', raw.error?.message ?? 'Upstream stream error')
    }
    if (raw.type === 'message_start' && raw.message) {
      raw.message.model = model
    }
    if (raw.type === 'message_delta' && raw.delta) {
      raw.delta.stop_reason = stopReason(raw.delta.stop_reason)
    }
    if (
      raw.type === 'content_block_start' &&
      /code_execution_tool_result$/.test(raw.content_block?.type ?? '')
    ) {
      const output = claudeExecutionResult(raw.content_block)
      if (output) {
        raw.content_block = { type: 'text', text: output }
      }
    }
    if (raw.type === 'content_block_start' && raw.content_block?.type === 'text') {
      textBlocks.set(raw.index, raw.content_block.text)
    }
    if (raw.type === 'content_block_delta' && raw.delta?.type === 'text_delta') {
      textBlocks.set(raw.index, (textBlocks.get(raw.index) ?? '') + raw.delta.text)
    }
    if (raw.type === 'content_block_delta' && raw.delta?.type === 'citations_delta') {
      const item = citation(raw.delta.citation ?? {}, (textBlocks.get(raw.index) ?? '').trim())
      if (item) {
        raw.delta.citation = { ...item, cited_text: (textBlocks.get(raw.index) ?? '').trim() }
      }
    }
    const event = readMessageEvent(raw)
    if (event) {
      yield event
    }
    if (event?.type === 'message_stop') {
      return
    }
  }
  signal.throwIfAborted()
  throw new ApiError('interrupted', '')
}

const rejectedImageStatus = new Set([400, 415, 422])

async function directRelay(
  device: DeviceApi,
  messages: GatewayMessage[],
  signal: AbortSignal,
  probe = false
) {
  const endpoint = compatibleEndpoint(device.endpoint ?? '', device.mode)
  if (!endpoint) {
    throw new ApiError('protocol', '请在模型服务中填写有效的 HTTPS 中转地址。')
  }
  try {
    return await request(endpoint, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${device.key}`,
      },
      body: JSON.stringify(
        device.mode === 'responses'
          ? {
              model: device.model,
              stream: !probe,
              store: false,
              ...(probe ? { max_output_tokens: 64 } : { instructions: answerGuidance }),
              input: responsesInput(messages),
            }
          : {
              model: device.model,
              stream: !probe,
              ...(probe ? { max_tokens: 64 } : {}),
              messages: [
                ...(probe
                  ? []
                  : [
                      {
                        role: 'system',
                        content: answerGuidance,
                      },
                    ]),
                ...messages.map(({ role, text, files }) => ({
                  role,
                  content: files?.length
                    ? [
                        ...(text ? [{ type: 'text', text }] : []),
                        ...files.map(({ mime, data }) => ({
                          type: 'image_url',
                          image_url: { url: `data:${mime};base64,${data}` },
                        })),
                      ]
                    : text,
                })),
              ],
            }
      ),
      signal,
    })
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'network') {
      throw new ApiError('network', '无法直连中转接口，请检查地址、网络及服务端的跨域设置。')
    }
    throw error
  }
}

/** Supply image observations to a text-only direct API without sending prompts or credentials to OCR. */
async function recognizeDirectImages(messages: GatewayMessage[], signal: AbortSignal) {
  const images = messages.flatMap((message, index) => {
    const files = message.files?.filter(({ mime }) => mime.startsWith('image/'))
    return files?.length ? [{ index, files }] : []
  })
  if (!images.length) {
    return messages
  }
  const response = await request(appUrl('api/attachment-images'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batches: images.map(({ files }) => files) }),
    signal,
  })
  const { descriptions } = await response.json()
  if (
    !Array.isArray(descriptions) ||
    descriptions.length !== images.length ||
    descriptions.some((desc) => typeof desc !== 'string' || !desc.trim())
  ) {
    throw new ApiError('protocol', { key: 'attachmentRecognitionInvalid' })
  }
  const byIndex = new Map(images.map(({ index }, order) => [index, descriptions[order] as string]))
  return messages.map((message, index) => {
    const description = byIndex.get(index)
    return description
      ? {
          ...message,
          text: message.text.trim()
            ? description + '\n\nUser request:\n' + message.text
            : description,
          files: message.files?.filter(({ mime }) => !mime.startsWith('image/')),
        }
      : message
  })
}

async function directAnswer(device: DeviceApi, messages: GatewayMessage[], signal: AbortSignal) {
  try {
    return await directRelay(device, messages, signal)
  } catch (error) {
    if (
      !isLocalChat &&
      device.images &&
      error instanceof ApiError &&
      rejectedImageStatus.has(error.status ?? 0) &&
      messages.some(({ files }) => files?.some(({ mime }) => mime.startsWith('image/')))
    ) {
      return directRelay(device, await recognizeDirectImages(messages, signal), signal)
    }
    throw error
  }
}

export async function* streamGateway(
  token: string,
  body: {
    route: string
    messages: GatewayMessage[]
    search: boolean
    searchQuery?: string
    thinking: boolean
    fallback: boolean
    readLinks?: boolean
    codeExecution?: boolean
  },
  signal: AbortSignal
): AsyncGenerator<MessageStreamEvent> {
  if (
    __PRIVATE_CHAT__ &&
    !isLocalChat &&
    body.searchQuery &&
    needsCurrentSources(body.searchQuery)
  ) {
    body = { ...body, search: true }
  }
  const deviceRoute = __PRIVATE_CHAT__ && body.route.startsWith(deviceRoutePrefix)
  const device = deviceRoute
    ? useProviders.getState().deviceProfiles.find(({ id }) => id === body.route)
    : null
  if ((deviceRoute && !device) || (isLocalChat && !device?.key.trim())) {
    throw new ApiError('protocol', '请先在模型服务中设置本机 API。')
  }
  const direct = !!device && device.provider === 'custom' && (isLocalChat || !device.viaSite)
  let messages =
    direct && !isLocalChat && !device.images
      ? await recognizeDirectImages(body.messages, signal)
      : body.messages
  let searchLinks: string | null = null
  if (direct && !isLocalChat && body.search) {
    const current = messages.at(-1)
    if (!current) {
      throw new ApiError('protocol', '请先输入要联网检索的文字。')
    }
    const result = await request(appUrl('api/web-search'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: body.searchQuery ?? current.text.trim().slice(0, 760) }),
      signal,
    })
    const { context } = await result.json()
    if (typeof context !== 'string' || !context) {
      throw new ApiError('protocol', '没有收到可用于总结的网页资料。')
    }
    messages = [...messages.slice(0, -1), { ...current, text: current.text + '\n' + context }]
    searchLinks = result.headers.get('X-Chat-Search-Sources')
  }
  let response = direct
    ? await directAnswer(device, messages, signal)
    : await request(appUrl('api/chat'), {
        method: 'POST',
        headers: {
          ...(__PRIVATE_CHAT__ ? {} : { Authorization: `Bearer ${token}` }),
          'Content-Type': 'application/json',
          ...(device ? { 'X-SQRS-Device-Key': device.key } : {}),
        },
        body: JSON.stringify(
          device
            ? {
                ...body,
                route: 'device-api',
                fallback: false,
                device: {
                  provider: device.provider,
                  model: device.model,
                  images: device.images,
                  endpoint: device.endpoint,
                  mode: device.mode,
                },
              }
            : body
        ),
        signal,
      })
  let protocol = direct ? (device.mode ?? 'openai') : response.headers.get('X-Chat-Protocol')
  if (direct && response.headers.get('Content-Type')?.includes('application/json')) {
    const result = await response.json().catch(() => null)
    const choice = result?.choices?.[0]
    const text = protocol === 'responses' ? responseOutputText(result) : undefined
    const message = text === undefined ? choice?.message : { content: text }
    if (!message) {
      throw new ApiError('protocol', '中转接口未返回有效的对话结果。')
    }
    response = new Response(
      'data: ' +
        JSON.stringify({
          choices: [{ delta: message, finish_reason: choice?.finish_reason ?? 'stop' }],
        }) +
        '\n\ndata: [DONE]\n\n'
    )
    protocol = 'openai'
  }
  const model = direct
    ? device.model
    : decodeURIComponent(response.headers.get('X-Chat-Model') ?? '')
  if (!response.body || !model) {
    throw new ApiError('protocol', 'Invalid gateway response')
  }
  let events: AsyncGenerator<MessageStreamEvent>
  if (protocol === 'anthropic') {
    events = anthropicEvents(response.body, model, signal)
  } else {
    const chunks =
      protocol === 'responses' || protocol === 'gemini'
        ? normalizeNativeStream(response.body, protocol, signal)
        : openAiChunks(response.body, signal)
    events = openAiEvents(chunks, model, body.thinking, signal)
  }
  let links = sharedCitations(searchLinks ?? response.headers.get('X-Chat-Search-Sources'))
  for await (const event of events) {
    if (
      links.length &&
      event.type === 'content_block_start' &&
      event.content_block.type === 'text'
    ) {
      const block = event.content_block
      yield {
        ...event,
        content_block: { ...block, citations: [...(block.citations ?? []), ...links] },
      }
      links = []
    } else {
      yield event
    }
  }
}

/** Send a small explicit test to the same endpoint as normal requests. */
export async function testDeviceConnection(device: DeviceApi, signal: AbortSignal) {
  const messages = [{ role: 'user', text: 'Reply OK.' }] as const
  if (device.provider === 'custom' && (isLocalChat || !device.viaSite)) {
    const response = await directRelay(device, [...messages], signal, true)
    const result = await response.json().catch(() => null)
    const text =
      device.mode === 'responses'
        ? responseOutputText(result)
        : result?.choices?.[0]?.message?.content
    if (typeof text !== 'string') {
      throw new ApiError('protocol', 'Invalid model response')
    }
    return readProbeMetadata(result)
  }
  const response = await request(appUrl('api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-SQRS-Device-Key': device.key },
    body: JSON.stringify({
      route: 'device-api',
      messages,
      probe: true,
      device: {
        provider: device.provider,
        model: device.model,
        endpoint: device.endpoint,
        mode: device.mode,
      },
    }),
    signal,
  })
  return readProbeMetadata(await response.json().catch(() => null), true)
}

export async function loadDeviceModels(connection: DeviceConnection, signal: AbortSignal) {
  const endpoint =
    connection.provider === 'custom'
      ? deviceEndpoint(connection.endpoint ?? '', 'models')
      : undefined
  const direct = connection.provider === 'custom' && (isLocalChat || !connection.viaSite)
  if (direct && !endpoint) {
    throw new ApiError('protocol', '请填写有效的 HTTPS API 地址。')
  }
  const response =
    direct && endpoint
      ? await request(endpoint, {
          method: 'GET',
          headers: { Authorization: `Bearer ${connection.key}`, Accept: 'application/json' },
          redirect: 'error',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          signal,
        })
      : await request(appUrl('api/device-models'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-SQRS-Device-Key': connection.key },
          body: JSON.stringify({ provider: connection.provider, endpoint }),
          signal,
        })
  return deviceModelList(
    await response.json(),
    false,
    direct && endpoint?.split('?')[0] === openCodeModelCatalog && (connection.mode ?? 'openai')
  )
}
