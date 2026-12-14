import { localStore } from '../server/local.ts'
import { sync } from '../server/store.ts'
const link = process.env.GEC_SHAREPOINT_URL
if (!link) throw new Error('Configure GEC_SHAREPOINT_URL.')
try {
  const snapshot = await sync(localStore(), link)
  console.log(
    snapshot.updatedAt,
    snapshot.rows.length,
    'registros,',
    new Set(snapshot.rows.map((r) => r.unit)).size,
    'unidades',
  )
} catch {
  console.error('Falha na sincronização. Verifique o link do SharePoint e a estrutura da planilha.')
  process.exitCode = 1
}
