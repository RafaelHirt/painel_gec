export const months = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
export const fields = {
  funding: 'Custeio',
  nursing: 'Piso de enfermagem',
  returns: 'Rendimentos',
  donation: 'Doação',
  reimbursement: 'Ressarcimento',
  revenue: 'Receita total',
  cost: 'Custo realizado',
  denied: 'Glosas aplicadas',
  discount: 'Outros descontos',
  balance: 'Saldo financeiro',
}
export type Field = keyof typeof fields
export const keys = Object.keys(fields) as Field[]
export type Figures = Record<Field, number> // centavos
export type Entry = Figures & {
  unit: string
  period: string
  term: string
  from: string
  to: string
  proposed: number | null
}
export type Snapshot = { rows: Entry[]; updatedAt: string; demo?: boolean }
export type User = {
  id: string
  name: string
  email: string
  role: 'admin' | 'reader'
  active: boolean
  mustChangePassword?: boolean
}
export type Session = { user: User | null; local: boolean; setup: boolean }
export const unique = (values: string[]) =>
  [...new Set(values)].sort((a, b) => a.localeCompare(b, 'pt-BR'))
export function totals(rows: Entry[]) {
  const result = {} as Figures
  for (const key of keys) result[key] = rows.reduce((n, r) => n + r[key], 0)
  return result
}
// Diferença em centavos, antes de glosas e outros descontos.
export function compareCosts({ revenue, cost }: Pick<Figures, 'revenue' | 'cost'>) {
  const amount = revenue - cost
  const status = amount < 0 ? 'Déficit' : amount > 0 ? 'Superávit' : 'Equilíbrio'
  return { amount, status }
}
export const selectRows = (all: Entry[], unit: string, year: string, month: string) =>
  all.filter(
    (r) =>
      r.unit === unit &&
      (!year || r.period.startsWith(year)) &&
      (!month || r.period.endsWith('-' + month)),
  )
export function label(period: string, full = false) {
  const [year, m] = period.split('-')
  const month = months[Number(m) - 1]
  return full ? month + ' de ' + year : month.slice(0, 3) + '/' + year.slice(-2)
}
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const money = (v: number) => brl.format(v / 100)
export const date = (d: string) => (d ? d.split('-').reverse().join('/') : '—')
export const timestamp = (iso: string) =>
  new Date(iso)
    .toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    .replace(',', ' às')
