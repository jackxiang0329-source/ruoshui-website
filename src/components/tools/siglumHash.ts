import { blake3 } from '@noble/hashes/blake3.js'
import { bytesToHex } from '@noble/hashes/utils.js'

// The upstream browser binding references a module omitted from its npm release.
export function hash(value: string, { length }: { length: number }) {
  const digest = blake3(new TextEncoder().encode(value), { dkLen: length })
  return { toString: () => bytesToHex(digest) }
}
