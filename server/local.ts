import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Store } from './store.ts'

export function localStore(dir = '.gec'): Store {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  function read<T>(key: string): { data: T; etag: string } | null {
    try {
      return JSON.parse(readFileSync(join(dir, key), 'utf8'))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw err
    }
  }
  return {
    async read<T>(key: string) {
      return read<T>(key)
    },
    async write(key, data, etag) {
      if (read(key)?.etag !== etag) return false
      const temp = join(dir, randomUUID())
      writeFileSync(temp, JSON.stringify({ data, etag: randomUUID() }), { mode: 0o600 })
      renameSync(temp, join(dir, key))
      return true
    },
  }
}
