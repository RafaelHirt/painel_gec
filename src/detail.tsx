import { Fragment, useState } from 'react'
import { ArrowDownUp, ChevronDown, ChevronRight, Download, FileSpreadsheet, Printer } from 'lucide-react'
import { type Entry, type Figures, compareCosts, date, fields, keys, label, money } from './model'
import { CostResult, Modal, useMenu } from './ui'

function exportCsv(rows: Entry[]) {
  const quote = (s: string) => '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
  const header = [
    'Unidade',
    'Competência',
    'Aditivo',
    'Início',
    'Fim',
    ...Object.values(fields),
    'T.A. em elaboração',
    'Receita total menos custo realizado',
    'Situação antes de glosas e outros descontos',
  ]
  const number = (n: number) => (n / 100).toFixed(2).replace('.', ',')
  const list = rows.map((r) => [
    ...[r.unit, r.period, r.term, date(r.from), date(r.to)].map(quote),
    ...keys.map((k) => number(r[k])),
    r.proposed !== null ? number(r.proposed) : '',
    number(compareCosts(r).amount),
    compareCosts(r).status,
  ])
  const file = new Blob(['\uFEFF' + [header, ...list].map((line) => line.join(';')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'GEC - ' + rows[0].unit + ' - ' + rows[0].period + ' a ' + rows.at(-1)!.period + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Export({ rows }: { rows: Entry[] }) {
  const { open, set, ref } = useMenu()
  return (
    <div className="drop" ref={ref}>
      <button
        className="primary"
        disabled={!rows.length}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <Download />
        Exportar
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="menu right">
          <button
            onClick={() => {
              exportCsv(rows)
              set(false)
            }}
          >
            <FileSpreadsheet />
            Baixar CSV
          </button>
          <button
            onClick={() => {
              set(false)
              window.print()
            }}
          >
            <Printer />
            Imprimir ou salvar PDF
          </button>
        </div>
      )}
    </div>
  )
}
export function Terms({ entry }: { entry: Entry }) {
  return (
    <div className="terms">
      <div>
        <span>Termo aditivo</span>
        <b>{entry.term || '—'}</b>
      </div>
      <div>
        <span>Início da vigência</span>
        <b>{date(entry.from)}</b>
      </div>
      <div>
        <span>Fim da vigência</span>
        <b>{date(entry.to)}</b>
      </div>
    </div>
  )
}
export function Detail({ entry, close }: { entry: Entry; close: () => void }) {
  return (
    <Modal title={entry.unit + ' · ' + label(entry.period, true)} close={close}>
      <Terms entry={entry} />
      <dl>
        {keys.map((k) => (
          <Fragment key={k}>
            <div className={k === 'balance' || k === 'revenue' ? 'subtotal' : ''}>
              <dt>{fields[k]}</dt>
              <dd className={entry[k] < 0 ? 'negative' : ''}>{money(entry[k])}</dd>
            </div>
            {k === 'cost' && (
              <div className="detail-result">
                <dt>Receita total − custo realizado</dt>
                <dd>
                  <CostResult figures={entry} />
                </dd>
              </div>
            )}
          </Fragment>
        ))}
      </dl>
      {entry.proposed !== null && <p>T.A. em elaboração · {money(entry.proposed)}</p>}
    </Modal>
  )
}
const columns = [
  'funding',
  'nursing',
  'returns',
  'revenue',
  'cost',
  'result',
  'denied',
  'balance',
] as const
export function Breakdown({
  rows,
  total,
  select,
}: {
  rows: Entry[]
  total: Figures
  select: (r: Entry) => void
}) {
  const [reverse, toggle] = useState(true)
  return (
    <section className="panel breakdown">
      <div className="panel-head">
        <h2>Receitas e custos por mês</h2>
        <span>
          {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
        </span>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>
                <button className="text" onClick={() => toggle(!reverse)}>
                  Competência
                  <ArrowDownUp />
                </button>
              </th>
              {columns.map((k) => (
                <th key={k}>{k === 'result' ? 'Receita − custo' : fields[k]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(reverse ? [...rows].reverse() : rows).map((r) => (
              <tr key={r.period} onClick={() => select(r)}>
                <td>
                  <button className="text">
                    {label(r.period)}
                    <ChevronRight size={14} />
                  </button>
                </td>
                {columns.map((k) =>
                  k === 'result' ? (
                    <td key={k}>
                      <CostResult figures={r} />
                    </td>
                  ) : (
                    <td key={k} className={k === 'balance' ? (r[k] < 0 ? 'negative' : 'positive') : ''}>
                      {money(r[k])}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              {columns.map((k) => (
                <th key={k}>{k === 'result' ? <CostResult figures={total} /> : money(total[k])}</th>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}
