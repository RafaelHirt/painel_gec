import { getStore } from '@netlify/blobs'
import type { Snapshot } from '../src/model.ts'
import { fetchSnapshot } from './sheet.ts'

export interface Store {
  read<T>(key: string): Promise<{ data: T; etag: string } | null>
  write(key: string, data: unknown, etag?: string): Promise<boolean>
}
export function cloudStore(): Store {
  const blobs = getStore({ name: 'gec', consistency: 'strong' })
  return {
    async read<T>(key: string) {
      const record = await blobs.getWithMetadata(key, { type: 'json' })
      if (record && !record.etag) throw new Error('Versão do registro ausente')
      return record ? { data: record.data as T, etag: record.etag! } : null
    },
    async write(key, data, etag) {
      const result = await blobs.setJSON(key, data, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })
      return result.modified
    },
  }
}

export async function sync(store: Store, link: string, load = fetchSnapshot) {
  const previous = await store.read<Snapshot>('snapshot')
  const snapshot = await load(link)
  if (await store.write('snapshot', snapshot, previous?.etag)) return snapshot
  return (await store.read<Snapshot>('snapshot'))!.data
}
