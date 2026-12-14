import read, { type CellValue as ExcelValue } from 'read-excel-file/node'
import { months, type Entry, type Snapshot } from '../src/model.ts'

type CellValue = ExcelValue | Date | null
type Row = CellValue[]
const clean = (v: unknown) =>
  String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ')
const normalize = (v: unknown) => clean(v).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
function iso(value: CellValue) {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (!value) return ''
  const match = clean(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) throw new Error('Data inválida')
  return [match[3], match[2], match[1]].join('-')
}
function cents(value: CellValue, required = false) {
  if (value === null && !required) return 0
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Valor inválido')
  return Math.round(value * 100)
}
export function parseSheet([header, ...lines]: Row[]): Entry[] {
  const names = [
    'Unidade',
    'Mês/Ano',
    'Ano',
    'Mês',
    'Custeio',
    'Piso de enfermagem',
    'Rendimentos',
    'Total Custeio',
    'Custo realizado',
    'Glosas',
    'Outros Descontos',
    'Saldo',
    'Aditivo',
    'Vigência Inicial',
    'Vigência Final',
    'Doação',
    'Ressarcimento',
    'Termo Aditivo em andamento',
  ]
  const idx = names.map((n) => header.map(normalize).indexOf(normalize(n)))
  if (idx.includes(-1)) throw new Error('Colunas ausentes')
  const rows: Entry[] = []
  const seen = new Set<string>()
  for (const line of lines) {
    const [
      name,
      monthDate,
      year,
      month,
      funding,
      nursing,
      returns,
      revenue,
      cost,
      denied,
      discount,
      balance,
      term,
      from,
      to,
      donation,
      reimbursement,
      proposed,
    ] = idx.map((i) => line[i] ?? null)
    if (!name && !monthDate && !revenue && !cost) continue
    if (!clean(name)) throw new Error('Unidade ausente')
    const unit = normalize(name) === 'p. goianesia' ? 'P. GOIANÉSIA' : clean(name)
    // A coluna de data prevalece sobre erros de digitação em Ano e Mês.
    const period =
      monthDate instanceof Date
        ? iso(monthDate).slice(0, 7)
        : String(year) +
          '-' +
          String(months.map(normalize).indexOf(normalize(month)) + 1).padStart(2, '0')
    if (!/^20\d\d-(0[1-9]|1[012])$/.test(period)) throw new Error('Competência inválida')
    const key = unit + '|' + period
    if (seen.has(key)) throw new Error('Competência duplicada')
    seen.add(key)
    rows.push({
      unit,
      period,
      funding: cents(funding),
      nursing: cents(nursing),
      returns: cents(returns),
      revenue: cents(revenue, true),
      cost: cents(cost),
      denied: cents(denied),
      discount: cents(discount),
      balance: cents(balance, true),
      term: clean(term),
      from: iso(from),
      to: iso(to),
      donation: cents(donation),
      reimbursement: cents(reimbursement),
      proposed: typeof proposed === 'number' ? cents(proposed) : null,
    })
  }
  if (!rows.length) throw new Error('Planilha vazia')
  return rows.sort((a, b) => a.period.localeCompare(b.period))
}

export async function download(link: string) {
  const url = new URL(link)
  if (url.origin !== 'https://goiasgovbr-my.sharepoint.com' || url.username || url.password)
    throw new Error('Origem inválida')
  const cookies = new Map<string, string>()
  const signal = AbortSignal.timeout(22000)
  // O compartilhamento estabelece uma sessão antes de aceitar download=1.
  async function get(start: URL) {
    let current = start
    for (let i = 0; i < 6; i++) {
      if (current.origin !== url.origin) throw new Error('O compartilhamento exige autenticação')
      const response = await fetch(current, {
        signal,
        redirect: 'manual',
        headers: { cookie: [...cookies.values()].join('; ') },
      })
      for (const cookie of response.headers.getSetCookie()) {
        const part = cookie.split(';')[0]
        cookies.set(part.split('=')[0], part)
      }
      if (response.ok) return response
      await response.body?.cancel()
      const next = response.headers.get('location')
      if (!next || response.status < 300 || response.status >= 400)
        throw new Error('Falha no SharePoint')
      current = new URL(next, current)
    }
    throw new Error('Muitos redirecionamentos')
  }
  url.searchParams.delete('download')
  await (await get(url)).body?.cancel()
  url.searchParams.set('download', '1')
  const result = await get(url)
  const file = Buffer.from(await result.arrayBuffer())
  if (file.length > 10_000_000 || file.toString('ascii', 0, 2) !== 'PK')
    throw new Error('Arquivo inválido')
  return file
}

export async function fetchSnapshot(link: string): Promise<Snapshot> {
  const rows = parseSheet(await read(await download(link), { sheet: 'Planilha1' }))
  return { rows, updatedAt: new Date().toISOString() }
}
