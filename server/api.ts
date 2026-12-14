import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import type { User, Snapshot } from '../src/model.ts'
import { sync, type Store } from './store.ts'

type Account = User & {
  password: string
  sessions: { hash: string; expires: number }[]
  failed: number
  retryAt: number
}
export type Config = {
  GEC_SHAREPOINT_URL?: string
  GEC_ADMIN_EMAIL?: string
  GEC_ADMIN_PASSWORD?: string
}
const lifetime = 8 * 3600
const hash = (text: string) => createHash('sha256').update(text).digest('hex')
const publicUser = ({ id, name, email, active, role, mustChangePassword = false }: User): User => ({
  id,
  name,
  email,
  active,
  role,
  mustChangePassword,
})
const localUser: User = {
  id: 'dev',
  name: 'Administrador',
  email: 'admin@localhost',
  role: 'admin',
  active: true,
}
const json = (body: unknown, status = 200, cookie?: string) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(cookie ? { 'Set-Cookie': cookie } : {}),
    },
  })
const fail = (message: string, status = 400) => json({ message }, status)
const validPassword = (s: string) => s.trim().length >= 12 && s.length <= 256
const validEmail = (s: string) => s.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)
const conflict = () => fail('Os dados mudaram. Atualize a página e tente novamente.', 409)
async function passwordHash(value: string, salt = randomBytes(16).toString('hex')) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(value, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e ? reject(e) : resolve(k),
    ),
  )
  return salt + ':' + key.toString('hex')
}
async function createAccount(
  name: string,
  email: string,
  role: User['role'],
  password: string,
): Promise<Account> {
  return {
    id: randomUUID(),
    name,
    email,
    role,
    active: true,
    password: await passwordHash(password),
    sessions: [],
    failed: 0,
    retryAt: 0,
  }
}
function issueSession(account: Account) {
  const value = randomBytes(32).toString('hex')
  account.sessions = account.sessions.filter((s) => s.expires > Date.now()).slice(-4)
  account.sessions.push({ hash: hash(value), expires: Date.now() + lifetime * 1000 })
  return value
}
type Development = { sample: () => Snapshot }
export async function api(request: Request, store: Store, config: Config, dev?: Development) {
  try {
    return await handle(request, store, config, dev)
  } catch {
    return fail('O serviço está indisponível. Tente novamente em instantes.', 500)
  }
}
async function handle(request: Request, store: Store, config: Config, dev?: Development) {
  const url = new URL(request.url)
  const route = request.method + ' ' + url.pathname
  const local = !!dev && !config.GEC_ADMIN_PASSWORD && !config.GEC_ADMIN_EMAIL
  const cookieName = dev ? 'gec' : '__Host-gec'
  const cookie = (token: string) =>
    cookieName +
    '=' +
    token +
    '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
    lifetime +
    (dev ? '' : '; Secure')
  const token = request.headers
    .get('cookie')
    ?.split(/; */)
    .find((p) => p.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
  let body: Record<string, unknown> = {}
  if (request.method !== 'GET') {
    if (
      request.method !== 'POST' ||
      request.headers.get('content-type') !== 'application/json' ||
      request.headers.get('x-gec') !== '1'
    )
      return fail('Requisição inválida.', 403)
    const origin = request.headers.get('origin')
    if (origin && origin !== url.origin) return fail('Origem inválida.', 403)
    const raw = await request.text()
    if (raw.length > 4096) return fail('Requisição muito grande.', 413)
    try {
      body = JSON.parse(raw)
      if (!body || typeof body !== 'object') return fail('Dados inválidos.')
    } catch {
      return fail('Dados inválidos.')
    }
  }
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const record = await store.read<Account[]>('accounts')
  const accounts = record?.data ?? []
  const save = () => store.write('accounts', accounts, record?.etag)
  const adminEmail = config.GEC_ADMIN_EMAIL?.trim().toLowerCase() ?? ''
  const adminPass = config.GEC_ADMIN_PASSWORD ?? ''
  const setup = !local && !accounts.length && (!validEmail(adminEmail) || !validPassword(adminPass))
  const user =
    local && (!token || token === 'dev')
      ? localUser
      : accounts.find(
          (a) =>
            a.active && a.sessions.some((s) => s.hash === hash(token ?? '') && s.expires > Date.now()),
        )
  const session = { local, setup, user: user ? publicUser(user) : null }
  if (route === 'GET /api/session') return json(session)
  if (route === 'POST /api/local' && local && !user?.mustChangePassword)
    return json({ ...session, user: localUser }, 200, cookie('dev'))
  if (route === 'POST /api/login') {
    if (setup) return fail('Configure o administrador inicial no Netlify.', 503)
    if (!accounts.length && !local)
      accounts.push(await createAccount('Administrador', adminEmail, 'admin', adminPass))
    const account = accounts.find((a) => a.email === email)
    if (account && account.retryAt > Date.now())
      return fail('Muitas tentativas. Aguarde 15 minutos.', 429)
    const check = await passwordHash(password, account?.password.split(':')[0])
    if (!account?.active || !timingSafeEqual(Buffer.from(check), Buffer.from(account.password))) {
      if (account?.active) {
        if (++account.failed >= 5) {
          account.retryAt = Date.now() + 900000
          account.failed = 0
        }
        await save()
      }
      return fail('E-mail ou senha incorretos.', 401)
    }
    account.failed = 0
    account.retryAt = 0
    const value = issueSession(account)
    if (!(await save())) return conflict()
    return json({ ...session, user: publicUser(account) }, 200, cookie(value))
  }
  if (!user) return fail('Entre novamente para continuar.', 401)
  if (route === 'POST /api/logout') {
    const account = accounts.find((a) => a.id === user.id)
    if (account) {
      account.sessions = account.sessions.filter((s) => s.hash !== hash(token ?? ''))
      if (!(await save())) return conflict()
    }
    return json({ ...session, user: null }, 200, cookie('out'))
  }
  if (route === 'POST /api/password') {
    const account = accounts.find((a) => a.id === user.id)
    if (!account || !validPassword(password)) return fail('Use uma senha com pelo menos 12 caracteres.')
    if (
      typeof body.current !== 'string' ||
      (await passwordHash(body.current, account.password.split(':')[0])) !== account.password
    )
      return fail('Senha atual incorreta.')
    if (password === body.current) return fail('Escolha uma senha diferente da atual.')
    account.password = await passwordHash(password)
    account.mustChangePassword = false
    account.sessions = []
    const value = issueSession(account)
    if (!(await save())) return conflict()
    return json({ ...session, user: publicUser(account), ok: true }, 200, cookie(value))
  }
  if (user.mustChangePassword) return fail('Troque a senha temporária para acessar o painel.', 403)
  if (route === 'GET /api/data' || route === 'POST /api/sync') {
    if (request.method === 'POST' && user.role !== 'admin') return fail('Acesso restrito.', 403)
    if (request.method === 'GET') {
      const snapshot = await store.read<Snapshot>('snapshot')
      if (snapshot) return json(snapshot.data)
      if (local && !config.GEC_SHAREPOINT_URL) return json(dev.sample())
    }
    if (!config.GEC_SHAREPOINT_URL)
      return fail('Configure GEC_SHAREPOINT_URL no servidor para importar Dados GEC.xlsx.', 503)
    try {
      return json(await sync(store, config.GEC_SHAREPOINT_URL))
    } catch {
      return fail(
        'Não foi possível sincronizar. Verifique o acesso ao SharePoint e as colunas da planilha.',
        502,
      )
    }
  }
  if (user.role !== 'admin') return fail('Acesso restrito.', 403)
  const list = () => json([...(local ? [localUser] : []), ...accounts.map(publicUser)])
  if (route === 'GET /api/users') return list()
  if (route === 'POST /api/users') {
    const name = String(body.name ?? '').trim()
    if (
      !name ||
      name.length > 80 ||
      !validEmail(email) ||
      !validPassword(password) ||
      !['admin', 'reader'].includes(String(body.role))
    )
      return fail('Confira os campos e use uma senha com pelo menos 12 caracteres.')
    if (accounts.some((a) => a.email === email)) return fail('Já existe uma conta com este e-mail.', 409)
    const account = await createAccount(
      name,
      email,
      body.role === 'admin' ? 'admin' : 'reader',
      password,
    )
    account.mustChangePassword = true
    accounts.push(account)
  } else if (route === 'POST /api/access') {
    const target = accounts.find((a) => a.id === body.id)
    if (!target || target.id === user.id || typeof body.active !== 'boolean')
      return fail('Alteração inválida.')
    target.active = body.active
    target.sessions = []
  } else return fail('Recurso inexistente.', 404)
  return (await save()) ? list() : conflict()
}
