import { createRoot } from 'react-dom/client'
import { useState, useEffect, useCallback } from 'react'
import {
  CalendarDays,
  CalendarRange,
  ChevronDown,
  LayoutDashboard,
  Table2,
  Settings2,
  LogOut,
  KeyRound,
  RefreshCw,
  Hospital,
  FileCheck2,
  ArrowRight,
  RotateCcw,
  Info,
  Settings as Gear,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { request } from './api'
import {
  type Entry,
  type Session,
  type Snapshot,
  type User,
  months,
  label,
  date,
  timestamp,
  totals,
  unique,
  selectRows,
} from './model'
import { Brand, Dropdown, Modal, useMenu } from './ui'
import { AccountForm, FirstAccess, Settings, Login } from './auth'
import { Cards, Chart, Composition } from './charts'
import { Breakdown, Detail, Export, Terms } from './detail'

const tabs = [
  { title: 'Visão geral', icon: LayoutDashboard },
  { title: 'Detalhamento', icon: Table2 },
  { title: 'Configurações', icon: Gear },
]
type Account = Session & { user: User }
function Dashboard({ session, change }: { session: Account; change: (s: Session) => void }) {
  const user = session.user
  const [page, go] = useState(0)
  const [data, save] = useState<Snapshot | null>(null)
  const [failure, error] = useState('')
  const [busy, loading] = useState(true)
  const [unit, setUnit] = useState('CEAP SOL')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [detail, select] = useState<Entry | null>(null)
  const [terms, showTerms] = useState(false)
  const [password, changePass] = useState(false)
  const [toast, notify] = useState('')
  const profile = useMenu()
  const admin = user.role === 'admin'
  const refresh = useCallback(async (manual = false) => {
    loading(true)
    try {
      const snapshot = await request<Snapshot>(manual ? 'sync' : 'data', manual ? {} : undefined)
      save(snapshot)
      error('')
      if (manual) notify('Dados atualizados com sucesso.')
    } catch (e) {
      error((e as Error).message)
    } finally {
      loading(false)
    }
  }, [])
  useEffect(() => {
    refresh()
    const timer = setInterval(() => refresh(), 15 * 60 * 1000)
    return () => clearInterval(timer)
  }, [refresh])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 3800)
    return () => clearTimeout(t)
  }, [toast])
  const all = data?.rows ?? []
  const units = unique(all.map((r) => r.unit))
  const current = units.includes(unit) ? unit : units[0] || unit
  const unitRows = selectRows(all, current, '', '')
  const years = unique(unitRows.map((r) => r.period.slice(0, 4))).reverse()
  const rows = selectRows(unitRows, current, year, month)
  const latest = unitRows.findLast((r) => !!r.term)
  const total = totals(rows)
  const reset = () => {
    setYear('')
    setMonth('')
    setUnit(units.includes('CEAP SOL') ? 'CEAP SOL' : units[0])
  }
  function changeUnit(name: string) {
    setUnit(name)
    if (year && !all.some((r) => r.unit === name && r.period.startsWith(year))) setYear('')
  }
  function navigate(i: number) {
    go(i)
    profile.set(false)
  }
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  const stale = data && Date.now() - Date.parse(data.updatedAt) > 36 * 3600000
  return (
    <>
      <header>
        <div className="wrap bar">
          <Brand />
          <nav>
            {tabs.map(
              ({ title, icon: Icon }, i) =>
                (admin || i !== 2) && (
                  <button
                    key={title}
                    onClick={() => navigate(i)}
                    aria-current={page === i ? 'page' : undefined}
                  >
                    <Icon />
                    {title}
                  </button>
                ),
            )}
          </nav>
          <div className="profile drop" ref={profile.ref}>
            <button
              onClick={() => profile.set(!profile.open)}
              aria-label="Menu da conta"
              aria-expanded={profile.open}
            >
              <span className="avatar">{user.id === 'dev' ? 'AD' : initials}</span>
              <span>{user.name}</span>
              <ChevronDown size={16} />
            </button>
            {profile.open && (
              <div className="menu right">
                <p>
                  <b>{user.name}</b>
                  <br />
                  {user.email}
                </p>
                {admin && (
                  <button onClick={() => navigate(2)}>
                    <Settings2 />
                    Configurações
                  </button>
                )}
                {user.id !== 'dev' && (
                  <button
                    onClick={() => {
                      changePass(true)
                      profile.set(false)
                    }}
                  >
                    <KeyRound />
                    Alterar senha
                  </button>
                )}
                <button
                  onClick={async () => {
                    try {
                      change(await request('logout', {}))
                    } catch (e) {
                      error((e as Error).message)
                    }
                  }}
                >
                  <LogOut />
                  Sair
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <div>
            <h1>{page === 0 ? 'Análise de custos' : tabs[page].title}</h1>
            <p>
              {page === 2
                ? 'Gerencie os acessos e a atualização do painel.'
                : 'Unidades de saúde do Estado de Goiás'}
            </p>
          </div>
          {page !== 2 && (
            <div className="row actions">
              {data && !data.demo && (
                <div className="updated" title="Horário de Brasília">
                  <RefreshCw size={14} className={busy ? 'spin' : ''} />
                  Atualizado em {timestamp(data.updatedAt)}
                </div>
              )}
              <Export rows={rows} />
            </div>
          )}
        </div>
        {failure && (
          <div className="notice" role="alert">
            {failure}
            {data ? ' Exibindo a última importação válida.' : ''}
            <button className="text" onClick={() => refresh()}>
              Tentar novamente
            </button>
          </div>
        )}
        {data?.demo && (
          <div className="notice">
            Demonstração local com dados fictícios. Configure GEC_SHAREPOINT_URL para importar a
            planilha.
          </div>
        )}
        {stale && !failure && (
          <div className="notice">
            Os dados estão há mais de 36 horas sem atualização.{' '}
            {admin ? 'Confira a sincronização em Configurações.' : 'Avise o administrador.'}
          </div>
        )}
        {page === 2 && admin ? (
          <Settings user={user} data={data} update={() => refresh(true)} />
        ) : data ? (
          <>
            <div className="filterbar">
              <div className="filters">
                <Dropdown
                  name="Unidade"
                  icon={Hospital}
                  value={current}
                  options={units.map((n) => [n, n])}
                  onChange={changeUnit}
                  search
                />
                <Dropdown
                  name="Ano"
                  icon={CalendarDays}
                  value={year}
                  options={[['', 'Todos os anos'], ...years.map((y): [string, string] => [y, y])]}
                  onChange={setYear}
                />
                <Dropdown
                  name="Mês"
                  icon={CalendarRange}
                  value={month}
                  options={[
                    ['', 'Todos os meses'],
                    ...months.map((m, i): [string, string] => [String(i + 1).padStart(2, '0'), m]),
                  ]}
                  onChange={setMonth}
                />
                {(year || month || unit !== 'CEAP SOL') && (
                  <button
                    className="icon clear"
                    aria-label="Limpar filtros"
                    title="Limpar filtros"
                    onClick={reset}
                  >
                    <RotateCcw size={17} />
                  </button>
                )}
              </div>
              {latest && (
                <button
                  className="term"
                  onClick={() => showTerms(true)}
                  aria-label="Ver vigência do termo aditivo"
                >
                  <FileCheck2 size={18} />
                  <strong>{latest.term}</strong>
                  <span>
                    {date(latest.from)}
                    <ArrowRight size={14} />
                    {date(latest.to)}
                  </span>
                  <Info size={15} />
                </button>
              )}
            </div>
            {rows.length ? (
              <>
                <Cards rows={rows} total={total} />
                {page === 0 ? (
                  <>
                    <div className="graphs">
                      <Chart rows={rows} unitRows={unitRows} select={select} />
                      <Composition total={total} />
                    </div>
                    <Chart rows={rows} select={select} balance />
                  </>
                ) : (
                  <Breakdown {...{ rows, total, select }} />
                )}
                <footer>
                  <span>
                    SUPECC · SES Goiás &nbsp; / &nbsp;{' '}
                    {data.demo ? 'Demonstração' : 'Fonte: Sistema KPIH'}
                  </span>
                  <span>
                    {current} · {label(rows[0].period)}
                    {rows.length > 1 ? ' a ' + label(rows.at(-1)!.period) : ''}
                  </span>
                </footer>
              </>
            ) : (
              <div className="panel empty">
                Sem registros para este período.
                <button className="text" onClick={reset}>
                  Limpar filtros
                </button>
              </div>
            )}
          </>
        ) : busy ? (
          <div className="empty">
            <RefreshCw className="spin" />
            Carregando dados…
          </div>
        ) : null}
      </main>
      {terms && latest && (
        <Modal title={'Último termo · ' + current} close={() => showTerms(false)}>
          <Terms entry={latest} />
          <p>
            Vigência registrada na última competência disponível da unidade ({label(latest.period)}),
            independente do filtro de período.
          </p>
        </Modal>
      )}
      {detail && <Detail entry={detail} close={() => select(null)} />}
      {password && <AccountForm close={() => changePass(false)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
function App() {
  const [session, change] = useState<Session>()
  const [err, error] = useState('')
  useEffect(() => {
    request<Session>('session')
      .then(change)
      .catch((e) => error(e.message))
    const expired = () => change((s) => (s ? { ...s, user: null } : s))
    window.addEventListener('expired', expired)
    return () => window.removeEventListener('expired', expired)
  }, [])
  if (err)
    return (
      <div className="empty">
        {err}
        <button className="text" onClick={() => location.reload()}>
          Tentar novamente
        </button>
      </div>
    )
  if (!session)
    return (
      <div className="empty">
        <RefreshCw className="spin" />
        Carregando painel…
      </div>
    )
  if (session.user?.mustChangePassword) return <FirstAccess change={change} />
  return session.user ? (
    <Dashboard session={{ ...session, user: session.user }} change={change} />
  ) : (
    <Login session={session} change={change} />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
