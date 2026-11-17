import { loadSession } from './db.js'
import type { SessionSummary } from './types.js'

const normalized = (value: string) => value.normalize('NFKC').toLocaleLowerCase()

export async function searchHistory(
  sessions: SessionSummary[],
  query: string,
  signal: AbortSignal
): Promise<Set<string>> {
  const words = normalized(query).trim().split(/\s+/).filter(Boolean)
  const matched = new Set<string>()
  for (const summary of sessions) {
    signal.throwIfAborted()
    if (words.every((word) => normalized(summary.title).includes(word))) {
      matched.add(summary.id)
      continue
    }
    const session = await loadSession(summary.id)
    const text = normalized(
      [
        summary.title,
        ...(session?.messages.flatMap((message) =>
          message.role === 'user'
            ? [message.content, ...message.files.map((file) => file.name)]
            : message.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
        ) ?? []),
      ].join('\n')
    )
    if (words.every((word) => text.includes(word))) {
      matched.add(summary.id)
    }
  }
  return matched
}
