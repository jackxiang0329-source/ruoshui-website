export const CHAT_ORIGIN: string
export const RHMATH_ORIGIN: string
export const RHMATH_HANDOFF_LIMIT: number
export function validHandoffNonce(value: unknown): value is string
export function handoffUrl(nonce: string): string
export function handoffNonce(hash: string): string | null
export function validateHandoffText(value: unknown): string
export function handoffPacket(nonce: string, text: string): { kind: string; version: number; nonce: string; text: string }
export function readHandoffPacket(value: unknown, nonce: string): string
export function isHandoffSignal(value: unknown, kind: string, nonce: string): boolean
export function handoffTaskPacket(nonce: string, text: string): { kind: string; version: number; nonce: string; text: string }
export function readHandoffEnvelope(value: unknown, nonce: string): { intent: 'reference' | 'task'; text: string }
