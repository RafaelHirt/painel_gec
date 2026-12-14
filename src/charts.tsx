import { useId, useRef, useState, useEffect } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  FileMinus2,
  Maximize2,
  TableProperties,
  ChartNoAxesColumn,
} from 'lucide-react'
import { fields, type Entry, type Field, type Figures, label, money, totals } from './model'
import { CostResult, Modal } from './ui'
import { revenueTerms } from './terms'

const indicators = [
  { key: 'revenue', icon: ArrowDownLeft, color: '#00996d' },
  { key: 'cost', icon: ArrowUpRight, color: '#3876e8' },
  { key: 'balance', icon: Wallet, color: '#8452df' },
  { key: 'denied', icon: FileMinus2, color: '#ea822b' },
] as const
function spark(values: number[]) {
  const min = Math.min(...values)
  const range = Math.max(1, Math.max(...values) - min)
  const points = values.map((v, i) => [(i * 300) / (values.length - 1), 35 - ((v - min) / range) * 30])
  return points.reduce((line, [x, y], i) => {
    if (i === 0) return 'M0 ' + y
    const [px, py] = points[i - 1],
      mid = (x + px) / 2
    return line + ' C' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
  }, '')
}
export function Cards({ rows, total }: { rows: Entry[]; total: Figures }) {
  const uid = useId()
  return (
    <div className="cards">
      {indicators.map(({ key, icon: Icon, color }) => {
        const id = uid + key
        const d = rows.length > 1 ? spark(rows.map((r) => r[key])) : 'M0 28 H300'
        return (
          <section key={key} className="panel card" style={{ color }}>
            <div>
              <span className="tile">
                <Icon size={19} />
              </span>
              <h3>{fields[key]}</h3>
            </div>
            <strong className={total[key] < 0 ? 'negative' : ''}>{money(total[key])}</strong>
            <svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden>
              <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor={color} stopOpacity=".21" />
                  <stop offset="1" stopColor={color} stopOpacity=".02" />
                </linearGradient>
              </defs>
              <path fill={'url(#' + id + ')'} d={d + ' V48 H0 Z'} />
              <path
                fill="none"
                stroke={color}
                strokeWidth="1.8"
                vectorEffect="non-scaling-stroke"
                d={d}
              />
            </svg>
          </section>
        )
      })}
    </div>
  )
}

const parts: [Field, string][] = [
  ['funding', '#079b78'],
  ['nursing', '#4779e6'],
  ['returns', '#f5a341'],
  ['donation', '#9568de'],
  ['reimbursement', '#5dc9d0'],
]
function short(n: number, precision = 1) {
  const [base, suffix] =
    Math.abs(n) >= 1e11
      ? ([1e11, 'bi'] as const)
      : Math.abs(n) >= 1e8
        ? ([1e8, 'mi'] as const)
        : Math.abs(n) >= 1e5
          ? ([1e5, 'mil'] as const)
          : ([100, ''] as const)
  return (
    (n < 0 ? '-' : '') +
    'R$ ' +
    (Math.abs(n) / base).toLocaleString('pt-BR', { maximumFractionDigits: precision }) +
    ' ' +
    suffix
  ).trim()
}
export function Composition({ total }: { total: Figures }) {
  const [hover, focus] = useState<Field | null>(null)
  const sum = parts.reduce((s, [key]) => s + Math.max(0, total[key]), 0)
  let offset = 0
  const slices = parts.map(([key, color]) => {
    const ratio = sum ? Math.max(0, total[key]) / sum : 0
    const start = offset
    offset += ratio
    return { key, color, ratio, start }
  })
  const percent = (n: number) =>
    n > 0 && n < 0.0001
      ? '< 0,01%'
      : n.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 2 })
  return (
    <section className="panel composition">
      <h2>Origem da receita</h2>
      <div className="ring">
        <svg viewBox="0 0 160 160" aria-hidden>
          <circle cx="80" cy="80" r="66" fill="none" stroke="#edf1f4" strokeWidth="20" />
          {slices.map(
            ({ key, color, ratio, start }) =>
              ratio > 0 && (
                <circle
                  key={key}
                  cx="80"
                  cy="80"
                  r="66"
                  transform="rotate(-90 80 80)"
                  pathLength="100"
                  fill="none"
                  stroke={color}
                  strokeWidth={hover === key ? 24 : 20}
                  strokeOpacity={!hover || hover === key ? 1 : 0.32}
                  strokeDasharray={Math.max(ratio * 95, ratio * 100 - 0.28) + ' 100'}
                  strokeDashoffset={-start * 100}
                  onMouseEnter={() => focus(key)}
                  onMouseLeave={() => focus(null)}
                />
              ),
          )}
        </svg>
        <div>
          <span>{hover ? fields[hover] : 'Receita total'}</span>
          <strong>
            {hover ? percent(slices.find((s) => s.key === hover)!.ratio) : short(total.revenue, 2)}
          </strong>
        </div>
      </div>
      <div className="parts">
        {slices.map(({ key, color, ratio }) => (
          <button
            key={key}
            onMouseEnter={() => focus(key)}
            onMouseLeave={() => focus(null)}
            onFocus={() => focus(key)}
            onBlur={() => focus(null)}
            onClick={() => focus(key)}
            aria-label={fields[key] + ': ' + money(total[key]) + ' (' + percent(ratio) + ')'}
          >
            <i style={{ background: color }} />
            {fields[key]}
            <b>{money(total[key])}</b>
          </button>
        ))}
      </div>
    </section>
  )
}

const green = '#12a37e',
  blue = '#3a71e5',
  coral = '#f07668',
  gray = '#8b96aa'
function scale(values: number[], count: number) {
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  const estimate = (max - min || 100) / count
  const base = 10 ** Math.floor(Math.log10(estimate))
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * base >= estimate) ?? 10) * base
  const from = Math.floor(min / step) * step,
    to = Math.ceil(max / step) * step || (min < 0 ? 0 : step)
  return {
    min: from,
    max: to,
    ticks: Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step),
  }
}
function Plot({
  rows,
  revenue,
  select,
  large,
}: {
  rows: Entry[]
  revenue: ReturnType<typeof revenueTerms> | null
  select: (r: Entry) => void
  large: boolean
}) {
  const balance = !revenue
  const box = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(700)
  const [at, set] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(Math.max(200, entry.contentRect.width)))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const height = large ? 415 : balance ? 230 : 277
  const left = width > 450 ? 86 : 75,
    top = 15,
    bottom = height - 34
  const span = width - left - 6
  const step = span / rows.length
  const { min, max, ticks } = scale(
    rows.flatMap((r) => (balance ? [r.balance] : [r.revenue, r.cost, r.proposed ?? 0])),
    5,
  )
  const y = (n: number) => bottom - ((n - min) * (bottom - top)) / (max - min)
  const x = (i: number) => left + (i + 0.5) * step
  const interval = Math.ceil(56 / step)
  const last = rows.length - 1
  const bw = Math.min(step * 0.66, 60)
  const current = at !== null ? rows[at] : null
  const showTerm = rows.some((r) => r.proposed !== null)
  const legend = balance
    ? [
        [green, 'Positivo'],
        [coral, 'Negativo'],
      ]
    : [
        ...revenue.legend.map(({ color, label }) => [color, 'Receita · ' + label]),
        [blue, 'Custo realizado'],
        ...(showTerm ? [[gray, 'T.A. em elaboração']] : []),
      ]
  const rowsWithTerm = rows
    .map((r, i) =>
      r.proposed === null
        ? ''
        : (i === 0 || rows[i - 1].proposed === null
            ? 'M' + (x(i) - step / 2) + ' ' + y(r.proposed)
            : 'L' + x(i) + ' ' + y(r.proposed)) +
          ' H' +
          (x(i) + step / 2),
    )
    .join(' ')
  return (
    <>
      <div className="legend">
        {legend.map(([color, name]) => (
          <span key={name}>
            <i className={color === blue ? 'line' : color === gray ? 'dashed' : ''} style={{ color }} />
            {name}
          </span>
        ))}
      </div>
      <div className="plot" ref={box} onMouseLeave={() => set(null)}>
        <svg
          width="100%"
          height={height}
          role="group"
          aria-label={balance ? 'Saldo mensal' : 'Comparativo mensal'}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={left}
                x2={width - 1}
                y1={y(t)}
                y2={y(t)}
                stroke={t ? '#dfe6eb' : '#ced9de'}
                strokeDasharray={t ? '4 4' : ''}
              />
              <text x={left - 10} y={y(t) + 4} textAnchor="end">
                {short(t, 2)}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const n = balance ? r.balance : r.revenue
            return (
              <g key={r.period}>
                <rect
                  x={x(i) - bw / 2}
                  y={Math.min(y(0), y(n))}
                  width={bw}
                  height={Math.abs(y(n) - y(0))}
                  rx={Math.min(bw / 4, 4)}
                  fill={revenue ? revenue.bars[i].color : n < 0 ? coral : green}
                  opacity={at === null || at === i ? 1 : 0.6}
                />
                {(i === last || (i % interval === 0 && Math.min(width - 20, x(last)) - x(i) > 44)) && (
                  <text x={Math.min(width - 20, x(i))} y={height - 7} textAnchor="middle">
                    {label(r.period)}
                  </text>
                )}
              </g>
            )
          })}
          {!balance && (
            <>
              <path d={rowsWithTerm} stroke={gray} strokeWidth="1.9" strokeDasharray="5 4" fill="none" />
              <polyline
                points={rows.map((r, i) => x(i) + ',' + y(r.cost)).join(' ')}
                fill="none"
                stroke={blue}
                strokeWidth="2.7"
                strokeLinejoin="round"
              />
              {rows.map((r, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(r.cost)}
                  r={at === i ? 4.5 : Math.min(3.4, step * 0.15)}
                  stroke="white"
                  strokeWidth={step > 10 ? 1.3 : 0.5}
                  fill={blue}
                />
              ))}
            </>
          )}
          {rows.map((r, i) => (
            <rect
              key={i}
              tabIndex={0}
              role="button"
              aria-label={'Detalhes de ' + label(r.period, true)}
              aria-description={revenue?.bars[i].label}
              x={x(i) - step / 2}
              width={step}
              height={height}
              fill="transparent"
              cursor="pointer"
              onMouseEnter={() => set(i)}
              onFocus={() => set(i)}
              onBlur={() => set(null)}
              onClick={() => {
                set(null)
                select(r)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') select(r)
              }}
            />
          ))}
        </svg>
        {current && (
          <div
            className="tooltip"
            style={{
              left: Math.max(0, Math.min(width - 230, x(at!) + (x(at!) > width / 2 ? -239 : 10))),
            }}
          >
            <b>{label(current.period, true)}</b>
            <small className="tooltip-term">
              {revenue && <i style={{ background: revenue.bars[at!].color }} />}
              {current.term || 'Aditivo não informado'}
            </small>
            {(balance ? (['balance'] as const) : (['revenue', 'cost'] as const)).map((k) => (
              <div key={k}>
                {fields[k]} <b>{money(current[k])}</b>
              </div>
            ))}
            {!balance && (
              <>
                <CostResult figures={current} />
                <small>Antes de glosas e outros descontos</small>
                <div>
                  Saldo financeiro{' '}
                  <b className={current.balance < 0 ? 'negative' : ''}>{money(current.balance)}</b>
                </div>
              </>
            )}
            {!balance && current.proposed !== null && (
              <div>
                Em elaboração <b>{money(current.proposed)}</b>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
export function Chart({
  rows,
  unitRows = rows,
  balance = false,
  select,
}: {
  rows: Entry[]
  unitRows?: Entry[]
  balance?: boolean
  select: (r: Entry) => void
}) {
  const [expanded, expand] = useState(false)
  const [table, view] = useState(false)
  const revenue = balance ? null : revenueTerms(unitRows, rows)
  const title = balance ? 'Saldo financeiro mensal' : 'Receita total x custo realizado'
  const plot = (large: boolean) => (
    <>
      {!balance && (
        <div className="period-result">
          <CostResult figures={totals(rows)} period />
          <span>Antes de glosas e outros descontos</span>
        </div>
      )}
      <Plot {...{ rows, revenue, select, large }} />
    </>
  )
  return (
    <section className={'panel chart ' + (balance ? 'saldo' : '')}>
      <div className="panel-head">
        <h2>{title}</h2>
        <div className="row">
          {balance && (
            <button className="text" onClick={() => view(!table)}>
              {table ? <ChartNoAxesColumn /> : <TableProperties />}
              {table ? 'Ver gráfico' : 'Ver tabela'}
            </button>
          )}
          <button className="icon" aria-label={'Ampliar ' + title} onClick={() => expand(true)}>
            <Maximize2 size={17} />
          </button>
        </div>
      </div>
      {table ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Competência</th>
                <th>Aditivo</th>
                <th>Saldo financeiro</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.period}>
                  <td>
                    <button className="text" onClick={() => select(r)}>
                      {label(r.period, true)}
                    </button>
                  </td>
                  <td>{r.term || '—'}</td>
                  <td className={r.balance < 0 ? 'negative' : 'positive'}>{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        plot(false)
      )}
      {expanded && (
        <Modal wide title={title + ' · ' + rows[0].unit} close={() => expand(false)}>
          {plot(true)}
        </Modal>
      )}
    </section>
  )
}
