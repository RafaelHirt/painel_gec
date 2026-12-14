import type { Entry } from './model'

type Term = { label: string; color: string }
type Row = Pick<Entry, 'term'>
const palette = ['#185779', '#12a37e', '#df932d', '#8958c7', '#cb5276', '#529039', '#b36840']

function termKey(term: string) {
  return term
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(\d)[º°ª](?= fase\b)/g, '$1')
}

// A ordem vem do histórico completo da unidade, mesmo quando o filtro mostra um único mês.
export function revenueTerms(history: Row[], rows: Row[]) {
  const terms = new Map<string, Term>()
  const missing = { label: 'Aditivo não informado', color: '#a0abb5' }
  for (const { term } of history) {
    const key = termKey(term)
    if (!key || terms.has(key)) continue
    const i = terms.size
    const color = palette[i] ?? `hsl(${(i * 137.508) % 360} 56% 43%)`
    terms.set(key, { label: term.trim(), color })
  }
  const bars = rows.map(({ term }) => terms.get(termKey(term)) ?? missing)
  return { bars, legend: [...new Set(bars)] }
}
