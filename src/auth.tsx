import { useState, useEffect, type FormEvent } from 'react'
import {
  Eye,
  EyeOff,
  UserPlus,
  Users,
  Database,
  RefreshCw,
  UserRoundCheck,
  UserRoundX,
  ShieldCheck,
} from 'lucide-react'
import { type User, type Session, type Snapshot, timestamp } from './model'
import { request } from './api'
import { Brand, Modal } from './ui'

function Password({
  label = 'Senha',
  name = 'password',
  current = false,
}: {
  label?: string
  name?: 'current' | 'password' | 'confirmation'
  current?: boolean
}) {
  const [visible, toggle] = useState(false)
  return (
    <label>
      {label}
      <span className="pass">
        <input
          name={name}
          aria-label={label}
          type={visible ? 'text' : 'password'}
          required
          autoComplete={current ? 'current-password' : 'new-password'}
          maxLength={256}
          minLength={current ? 1 : 12}
          placeholder={current ? 'Digite sua senha' : 'Mínimo de 12 caracteres'}
        />
        <button
          type="button"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          className="icon"
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </label>
  )
}
export function Login({ session, change }: { session: Session; change: (s: Session) => void }) {
  const [err, error] = useState('')
  const [pending, set] = useState(false)
  async function login(route: string, fields: object) {
    set(true)
    error('')
    try {
      change(await request(route, fields))
    } catch (e) {
      error((e as Error).message)
    } finally {
      set(false)
    }
  }
  return (
    <div className="login">
      <Brand />
      <section className="panel">
        <h1>Entrar no painel</h1>
        <p>Análise de custos · SES Goiás</p>
        {session.setup ? (
          <p className="notice">
            Acesso ainda não configurado. Defina GEC_ADMIN_EMAIL e GEC_ADMIN_PASSWORD (mínimo de 12
            caracteres) nas variáveis do Netlify e faça um novo deploy.
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              login('login', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <label>
              E-mail
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="seu@email.com"
              />
            </label>
            <Password current />
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            <button className="primary" disabled={pending}>
              {pending ? 'Entrando…' : 'Entrar'}
            </button>
            {session.local && (
              <button type="button" className="secondary" onClick={() => login('local', {})}>
                Entrar como administrador local
              </button>
            )}
          </form>
        )}
      </section>
    </div>
  )
}
export function FirstAccess({ change }: { change: (s: Session) => void }) {
  const [err, error] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { current, password, confirmation } = Object.fromEntries(new FormData(e.currentTarget))
    if (password !== confirmation) return error('As senhas não coincidem. Confira a confirmação.')
    if (password === current) return error('A nova senha deve ser diferente da senha temporária.')
    await send('password', { current, password })
  }
  async function send(path: 'password' | 'logout', data: object) {
    setPending(true)
    error('')
    try {
      change(await request<Session>(path, data))
    } catch (e) {
      error((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="login">
      <Brand />
      <section className="panel">
        <h1>Crie sua senha</h1>
        <p>
          No primeiro acesso, substitua a senha temporária por uma senha pessoal de pelo menos 12
          caracteres.
        </p>
        <form onSubmit={submit}>
          <Password name="current" label="Senha temporária" current />
          <Password label="Nova senha" />
          <Password name="confirmation" label="Confirme a nova senha" />
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button className="primary" disabled={pending}>
            Salvar e acessar o painel
          </button>
          <button type="button" className="text" disabled={pending} onClick={() => send('logout', {})}>
            Sair
          </button>
        </form>
      </section>
    </div>
  )
}
export function AccountForm({
  close,
  created,
}: {
  close: () => void
  created?: (users: User[]) => void
}) {
  const [err, error] = useState('')
  const [pending, set] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    set(true)
    error('')
    const data = Object.fromEntries(new FormData(e.currentTarget))
    try {
      if (created) created(await request('users', data))
      else await request('password', data)
      close()
    } catch (e) {
      error((e as Error).message)
    } finally {
      set(false)
    }
  }
  return (
    <Modal title={created ? 'Criar usuário' : 'Alterar senha'} close={close}>
      <form onSubmit={submit}>
        {created ? (
          <>
            <label>
              Nome completo
              <input name="name" required maxLength={80} placeholder="Nome do usuário" />
            </label>
            <label>
              E-mail
              <input type="email" name="email" required maxLength={254} placeholder="nome@exemplo.com" />
            </label>
            <label>
              Perfil de acesso
              <select name="role">
                <option value="reader">Leitor</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <p>
              Leitores podem consultar e exportar dados de todas as unidades. Administradores também
              gerenciam usuários e atualizações.
            </p>
          </>
        ) : (
          <Password name="current" label="Senha atual" current />
        )}
        <Password label={created ? 'Senha temporária' : 'Nova senha'} />
        {created && <p>O usuário precisará trocar essa senha no primeiro acesso.</p>}
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <div className="row end">
          <button type="button" className="secondary" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={pending}>
            {created ? 'Criar usuário' : 'Salvar senha'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function Settings({
  user,
  data,
  update,
}: {
  user: User
  data: Snapshot | null
  update: () => Promise<void>
}) {
  const [people, setPeople] = useState<User[]>([])
  const [create, show] = useState(false)
  const [target, confirm] = useState<User | null>(null)
  const [err, error] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    request<User[]>('users')
      .then(setPeople)
      .catch((e) => error(e.message))
  }, [])
  async function changeAccess() {
    setBusy(true)
    error('')
    try {
      setPeople(await request('access', { id: target?.id, active: !target?.active }))
    } catch (e) {
      error((e as Error).message)
    } finally {
      setBusy(false)
      confirm(null)
    }
  }
  async function refresh() {
    setBusy(true)
    try {
      await update()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="settings">
      <section className="panel">
        <div className="panel-head">
          <h2>
            <Users />
            Usuários
          </h2>
          <button className="primary" onClick={() => show(true)}>
            <UserPlus />
            Novo usuário
          </button>
        </div>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Perfil</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {people.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.name}
                    {a.id === user.id ? ' (você)' : ''}
                  </td>
                  <td>{a.email}</td>
                  <td>{a.role === 'admin' ? 'Administrador' : 'Leitor'}</td>
                  <td>
                    <span
                      className={
                        'badge ' + (!a.active ? 'inactive' : a.mustChangePassword ? 'pending' : '')
                      }
                    >
                      {!a.active
                        ? 'Inativo'
                        : a.mustChangePassword
                          ? 'Troca de senha pendente'
                          : 'Ativo'}
                    </span>
                  </td>
                  <td>
                    {a.id !== user.id && a.id !== 'dev' && (
                      <button className="text" onClick={() => confirm(a)}>
                        {a.active ? <UserRoundX /> : <UserRoundCheck />}
                        {a.active ? 'Desativar' : 'Reativar'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {user.id === 'dev' && (
          <p className="hint">
            <ShieldCheck />
            Ambiente local. As contas criadas aqui são exclusivas deste ambiente.
          </p>
        )}
      </section>
      <section className="panel source">
        <div>
          <h2>
            <Database />
            Sincronização de dados
          </h2>
          <p>SharePoint · Dados GEC.xlsx · Atualização diária no Netlify às 06:00 (Brasília).</p>
          {data && !data.demo && (
            <p>
              Última importação em {timestamp(data.updatedAt)} ·{' '}
              {data.rows.length.toLocaleString('pt-BR')} registros
            </p>
          )}
        </div>
        <button className="secondary" disabled={busy} onClick={refresh}>
          <RefreshCw className={busy ? 'spin' : ''} />
          {busy ? 'Atualizando…' : 'Atualizar agora'}
        </button>
      </section>
      {create && <AccountForm close={() => show(false)} created={setPeople} />}
      {target && (
        <Modal
          title={target.active ? 'Desativar usuário' : 'Reativar usuário'}
          close={() => confirm(null)}
        >
          <p>
            {target.name}{' '}
            {target.active
              ? 'perderá o acesso ao painel e terá suas sessões encerradas.'
              : 'poderá voltar a acessar o painel.'}
          </p>
          <div className="row end">
            <button className="secondary" onClick={() => confirm(null)}>
              Cancelar
            </button>
            <button className="primary" disabled={busy} onClick={changeAccess}>
              Confirmar
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
