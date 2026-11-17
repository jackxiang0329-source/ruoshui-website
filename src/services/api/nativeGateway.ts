import { ApiError } from './client.js'
import { readServerSentEvents } from './sse.js'

export type Source = { url?: string; title?: string | null; cited_text?: string }

type Completion = 'stop' | 'length' | 'content_filter'
export type NativeChunk = {
  choices?: {
    delta?: { content?: string; reasoning_content?: string; annotations?: Source[] }
    finish_reason?: Completion
  }[]
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number }
  }
}

type ResponsesEvent = {
  type: string
  delta?: string
  annotation?: Source & { type?: string }
  item?: {
    type?: string
    content?: { type?: string; annotations?: (Source & { type?: string })[] }[]
  }
  response?: {
    error?: { message?: string }
    incomplete_details?: { reason?: string }
    usage?: {
      input_tokens?: number
      output_tokens?: number
      input_tokens_details?: { cached_tokens?: number }
    }
  }
  message?: string
}

type GeminiEvent = {
  error?: { message?: string }
  promptFeedback?: { blockReason?: string }
  usageMetadata?: {
    promptTokenCount?: number
    candidatesTokenCount?: number
    cachedContentTokenCount?: number
    thoughtsTokenCount?: number
  }
  candidates?: {
    finishReason?: string
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] }
    content?: {
      parts?: {
        text?: string
        thought?: boolean
        executableCode?: { code?: string }
        codeExecutionResult?: { output?: string }
      }[]
    }
  }[]
}

const text = (content: string): NativeChunk => ({ choices: [{ delta: { content } }] })
const thought = (reasoning_content: string): NativeChunk => ({
  choices: [{ delta: { reasoning_content } }],
})
const annotated = (annotations: Source[]): NativeChunk => ({
  choices: [{ delta: { annotations } }],
})
const end = (finish_reason: Completion, usage?: NativeChunk['usage']): NativeChunk => ({
  choices: [{ finish_reason }],
  usage,
})

function* responseChunks(frame: ResponsesEvent): Generator<NativeChunk> {
  if (frame.type === 'error' || frame.type === 'response.failed') {
    throw new ApiError(
      'stream',
      frame.response?.error?.message ?? frame.message ?? 'Responses API error'
    )
  }
  if (typeof frame.delta === 'string') {
    if (['response.output_text.delta', 'response.refusal.delta'].includes(frame.type)) {
      yield text(frame.delta)
    }
    if (
      ['response.reasoning_summary_text.delta', 'response.reasoning_text.delta'].includes(
        frame.type
      )
    ) {
      yield thought(frame.delta)
    }
  }
  if (
    frame.type === 'response.output_text.annotation.added' &&
    frame.annotation?.type === 'url_citation'
  ) {
    yield annotated([frame.annotation])
  }
  if (frame.type === 'response.output_item.done' && frame.item?.type === 'message') {
    yield annotated(
      (frame.item.content ?? [])
        .flatMap((item) => item.annotations ?? [])
        .filter((source) => source.type === 'url_citation')
    )
  }
  if (frame.type === 'response.completed' || frame.type === 'response.incomplete') {
    const reason = frame.response?.incomplete_details?.reason
    const usage = frame.response?.usage
    yield end(
      frame.type === 'response.completed'
        ? 'stop'
        : reason === 'content_filter'
          ? 'content_filter'
          : 'length',
      usage && {
        prompt_tokens: usage.input_tokens,
        completion_tokens: usage.output_tokens,
        prompt_tokens_details: usage.input_tokens_details,
      }
    )
  }
}

function fenced(value: string, language = '') {
  let length = 3
  for (const [run] of value.matchAll(/`+/g)) {
    length = Math.max(length, run.length + 1)
  }
  const fence = '`'.repeat(length)
  return `\n\n${fence}${language}\n${value}\n${fence}\n\n`
}

function* geminiChunks(frame: GeminiEvent): Generator<NativeChunk> {
  if (frame.error) {
    throw new ApiError('stream', frame.error.message ?? 'Gemini API error')
  }
  if (frame.promptFeedback?.blockReason) {
    yield end('content_filter')
    return
  }
  const candidate = frame.candidates?.[0]
  for (const part of candidate?.content?.parts ?? []) {
    if (part.text) {
      yield part.thought ? thought(part.text) : text(part.text)
    }
    if (part.executableCode?.code) {
      yield text(fenced(part.executableCode.code, 'python'))
    }
    if (part.codeExecutionResult?.output) {
      yield text(fenced(part.codeExecutionResult.output))
    }
  }
  const sources = candidate?.groundingMetadata?.groundingChunks ?? []
  if (sources.length) {
    yield annotated(
      sources.flatMap(({ web }) => (web?.uri ? [{ url: web.uri, title: web.title }] : []))
    )
  }
  const usage = frame.usageMetadata
  const totals = usage && {
    prompt_tokens: usage.promptTokenCount,
    completion_tokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    prompt_tokens_details: { cached_tokens: usage.cachedContentTokenCount },
  }
  if (candidate?.finishReason) {
    yield end(
      candidate.finishReason === 'MAX_TOKENS'
        ? 'length'
        : candidate.finishReason === 'STOP'
          ? 'stop'
          : 'content_filter',
      totals
    )
  } else if (totals) {
    yield { usage: totals }
  }
}

export async function* normalizeNativeStream(
  stream: ReadableStream<Uint8Array>,
  protocol: 'responses' | 'gemini',
  signal: AbortSignal
): AsyncGenerator<NativeChunk> {
  for await (const { event, data } of readServerSentEvents(stream, signal)) {
    if (data === '[DONE]') {
      return
    }
    let value: unknown
    try {
      value = JSON.parse(data)
    } catch {
      continue
    }
    if (!value || typeof value !== 'object') {
      continue
    }
    if (protocol === 'responses') {
      const frame = value as Partial<ResponsesEvent>
      yield* responseChunks({ ...frame, type: frame.type ?? event ?? '' })
    } else {
      yield* geminiChunks(value as GeminiEvent)
    }
  }
}

export function claudeExecutionResult(content: {
  stdout?: string
  stderr?: string
  content?: { type?: string; stdout?: string; stderr?: string }
}): string {
  const result = content.content ?? content
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n')
  return output ? fenced(output) : ''
}
