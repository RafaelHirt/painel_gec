// Exclusivo do Vite local em uma instalação sem planilha.
import type { Snapshot, Entry } from '../src/model.ts'

export function sample(): Snapshot {
  const rows: Entry[] = []
  for (let i = 0; i < 24; i++) {
    for (const [index, unit] of ['CEAP SOL', 'CORA', 'CRER'].entries()) {
      const period = new Date(Date.UTC(2024, i, 1)).toISOString().slice(0, 7)
      const funding = 145000000 + index * 13000000 + i * 1700000
      const nursing = 3000000 + (i % 4) * 100000
      const returns = 12500000 + Math.round(Math.cos(i) * 6000000)
      const donation = i % 8 === 0 ? 27000000 : 0
      const revenue = funding + nursing + returns + donation
      const cost = funding + 18000000 + Math.round(Math.sin(i * 1.5) * 13500000)
      const denied = i % 3 === 0 ? 8600000 : 0
      rows.push({
        unit,
        period,
        funding,
        nursing,
        returns,
        donation,
        revenue,
        cost,
        denied,
        discount: 0,
        reimbursement: 0,
        balance: revenue - cost - denied,
        proposed: 175000000,
        term: 'Exemplo',
        from: '2024-01-01',
        to: '2025-12-31',
      })
    }
  }
  return { rows, updatedAt: '', demo: true }
}
