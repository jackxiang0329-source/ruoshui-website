type ResponsesMessage = {
  role: 'user' | 'assistant'
  text: string
  files?: { mime: string; name: string; data: string }[]
}

export function responsesInput(messages: ResponsesMessage[]) {
  return messages.map(({ role, text, files }) => ({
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
}

export function responseOutputText(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') {
    return
  }
  const result = value as { output_text?: unknown; output?: unknown }
  if (typeof result.output_text === 'string' && result.output_text) {
    return result.output_text
  }
  if (!Array.isArray(result.output)) {
    return
  }
  const text: string[] = []
  for (const item of result.output) {
    if (item?.type !== 'message' || !Array.isArray(item.content)) {
      continue
    }
    for (const part of item.content) {
      if (part?.type === 'output_text' && typeof part.text === 'string') {
        text.push(part.text)
      }
      if (part?.type === 'refusal' && typeof part.refusal === 'string') {
        text.push(part.refusal)
      }
    }
  }
  return text.length ? text.join('') : undefined
}
