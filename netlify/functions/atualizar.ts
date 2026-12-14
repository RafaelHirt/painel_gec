import { cloudStore, sync } from '../../server/store.ts'

export default async function atualizar() {
  const url = process.env.GEC_SHAREPOINT_URL
  if (!url) throw new Error('Configure GEC_SHAREPOINT_URL.')
  try {
    const snapshot = await sync(cloudStore(), url)
    console.info('Importação concluída:', snapshot.rows.length, 'registros')
  } catch {
    throw new Error('Importação do SharePoint falhou. O histórico foi preservado.')
  }
}
// 09:00 UTC = 06:00 em Brasília
export const config = { schedule: '0 9 * * *' }
