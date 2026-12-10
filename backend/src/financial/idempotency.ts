import { createHash } from 'node:crypto'

export function idempotencyPayloadHash(payload: unknown) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}
