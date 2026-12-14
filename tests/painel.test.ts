import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setEnvironmentContext } from '@netlify/blobs'
import { BlobsServer } from '@netlify/blobs/server'
import { api } from '../server/api'
import { cloudStore, sync, type Store } from '../server/store'
import { localStore } from '../server/local'
import { download, parseSheet } from '../server/sheet'
import { compareCosts, totals, selectRows, type Snapshot, type User } from '../src/model'
const header = [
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
const jan = [
  ' Unidade A ',
  new Date('2026-01-22'),
  20620,
  'Janeiro',
  100,
  1.2,
  0.1,
  106.3,
  98.1,
  4,
  2,
  2.2,
  'TA 1 ',
  '27/10/2023',
  new Date('2027-10-26'),
  2,
  3,
  102,
]
const feb = [
  'Unidade A',
  '.',
  2026,
  'Fevereiro',
  50,
  0,
  0,
  50,
  60,
  0,
  0,
  -10,
  null,
  null,
  null,
  0,
  0,
  'TA',
]
const snapshot = {
  updatedAt: new Date().toISOString(),
  rows: parseSheet([header, feb, jan, ['Unidade B', ...jan.slice(1)]]),
}

test('usa a data de competência, recorre a mês e ano, preserva os centavos e filtra a unidade', () => {
  const rows = selectRows(snapshot.rows, 'Unidade A', '2026', '')
  assert.deepEqual(
    rows.map((r) => r.period),
    ['2026-01', '2026-02'],
  )
  assert.deepEqual(totals(rows), {
    funding: 15000,
    nursing: 120,
    returns: 10,
    donation: 200,
    reimbursement: 300,
    revenue: 15630,
    cost: 15810,
    denied: 400,
    discount: 200,
    balance: -780,
  })
  assert.equal(rows[0].from, '2023-10-27')
  assert.equal(rows[0].proposed, 10200)
  assert.equal(rows[1].proposed, null)
  assert.equal(selectRows(rows, 'Unidade A', '', '02').length, 1)
  assert.equal(selectRows(rows, 'Unidade A', '2025', '02').length, 0)
})
test('compara receita e custo por competência e período sem deduzir glosas nem descontos', () => {
  const rows = selectRows(snapshot.rows, 'Unidade A', '2026', '')
  assert.deepEqual(compareCosts(rows[0]), { amount: 820, status: 'Superávit' })
  assert.deepEqual(compareCosts(rows[1]), { amount: -1000, status: 'Déficit' })
  assert.deepEqual(compareCosts(totals(rows)), { amount: -180, status: 'Déficit' })
  assert.deepEqual(compareCosts({ revenue: 12345, cost: 12345 }), { amount: 0, status: 'Equilíbrio' })
  assert.deepEqual(compareCosts({ revenue: 12345, cost: 12346 }), { amount: -1, status: 'Déficit' })
})
test('rejeita arquivos sem dados, cabeçalho inválido, valores ilegíveis e linhas duplicadas', () => {
  for (const sheet of [
    [header],
    [header.slice(1), jan],
    [header, jan, jan],
    [header, [...jan.slice(0, 7), '#REF!', ...jan.slice(8)]],
  ])
    assert.throws(() => parseSheet(sheet))
})
test('só faz o download a partir do SharePoint previsto', async () => {
  await assert.rejects(download('https://example.com/arquivo.xlsx'), /Origem inválida/)
})
test('mantém a última cópia válida após falha de sincronização', async () => {
  const store = localStore(mkdtempSync(join(tmpdir(), 'gec-test-')))
  await sync(store, '', async () => snapshot)
  await assert.rejects(
    sync(store, '', async () => {
      throw new Error('Falha de rede')
    }),
  )
  assert.deepEqual((await store.read<Snapshot>('snapshot'))?.data, snapshot)
})
async function setupAuth(store: Store) {
  const config = { GEC_ADMIN_EMAIL: 'admin@example.org', GEC_ADMIN_PASSWORD: randomUUID() }
  const call = (path: string, token = '', body?: object) =>
    api(
      new Request('https://painel.example/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { cookie: token, 'content-type': 'application/json', 'x-gec': '1' },
        body: JSON.stringify(body),
      }),
      store,
      config,
    )
  const sessionCookie = (response: Response) => {
    assert.equal(response.status, 200)
    assert.match(
      response.headers.get('set-cookie')!,
      /HttpOnly; SameSite=Strict; Path=\/; Max-Age=28800; Secure/,
    )
    return response.headers.get('set-cookie')!.split(';')[0]
  }

  const login = async (email: string, password: string) =>
    sessionCookie(await call('login', '', { email, password }))
  const admin = await login(config.GEC_ADMIN_EMAIL, config.GEC_ADMIN_PASSWORD)
  return { admin, config, call, login, sessionCookie }
}

test('Netlify Blobs: autenticação, perfis, desativação e sessões', async (t) => {
  const server = new BlobsServer({ directory: mkdtempSync(join(tmpdir(), 'gec-blobs-')) })
  const { port } = await server.start()
  t.after(() => server.stop())
  const endpoint = 'http://127.0.0.1:' + port
  setEnvironmentContext({
    siteID: randomUUID(),
    token: randomUUID(),
    edgeURL: endpoint,
    uncachedEdgeURL: endpoint,
  })
  const store = cloudStore()
  const { admin, config, call, login, sessionCookie } = await setupAuth(store)
  await sync(store, '', async () => snapshot)
  assert.equal((await call('data')).status, 401)
  assert.equal((await call('local', '', {})).status, 401)
  assert.equal((await call('users', '__Host-gec=dev')).status, 401)
  assert.equal((await call('users')).status, 401)
  assert.deepEqual(await (await call('data', admin)).json(), snapshot)
  const user = { name: 'Leitor', email: 'teste@example.org', role: 'reader', password: randomUUID() }
  const accounts: User[] = await (await call('users', admin, user)).json()
  assert.equal(accounts.length, 2)
  assert.ok(!Object.hasOwn(accounts[0], 'password') && !Object.hasOwn(accounts[0], 'sessions'))
  assert.equal((await call('users', admin, user)).status, 409)
  const temporary = await login(user.email, user.password)
  assert.equal((await call('data', temporary)).status, 403)
  const personalPassword = randomUUID()
  const reader = sessionCookie(
    await call('password', temporary, { current: user.password, password: personalPassword }),
  )
  assert.equal((await call('users', reader, user)).status, 403)
  assert.equal((await call('users', reader)).status, 403)
  assert.equal((await call('sync', reader, {})).status, 403)
  assert.equal((await call('data', reader)).status, 200)
  const change = { id: accounts[1].id, active: false }
  assert.equal((await call('access', admin, change)).status, 200)
  assert.equal((await call('data', reader)).status, 401)
  assert.equal((await call('login', '', { email: user.email, password: personalPassword })).status, 401)
  assert.equal((await call('access', admin, { ...change, active: true })).status, 200)
  assert.equal((await call('data', reader)).status, 401)
  const next = randomUUID()
  const updatedAdmin = sessionCookie(
    await call('password', admin, { current: config.GEC_ADMIN_PASSWORD, password: next }),
  )
  assert.equal((await call('logout', updatedAdmin, {})).status, 200)
  assert.equal((await call('data', updatedAdmin)).status, 401)
  assert.equal((await call('data', admin)).status, 401)
  assert.equal(
    (await call('login', '', { email: config.GEC_ADMIN_EMAIL, password: config.GEC_ADMIN_PASSWORD }))
      .status,
    401,
  )
  await login(config.GEC_ADMIN_EMAIL, next)
})

for (const role of ['reader', 'admin']) {
  test('primeiro acesso obrigatório para novo ' + role, async () => {
    const store = localStore(mkdtempSync(join(tmpdir(), 'gec-auth-')))
    const { admin, call, login, sessionCookie } = await setupAuth(store)
    await sync(store, '', async () => snapshot)
    const password = randomUUID()
    const email = 'novo-' + role + '@example.org'
    const user = { name: 'Teste', email, role, password, mustChangePassword: false }
    const created = await call('users', admin, user)
    assert.equal(created.status, 200)
    const list: User[] = await created.json()
    assert.equal(list[0].mustChangePassword, false)
    assert.equal(list[1].mustChangePassword, true)
    const first = await call('login', '', { email, password })
    const initial = sessionCookie(first)
    assert.equal((await first.json()).user.mustChangePassword, true)
    assert.equal((await call('logout', initial, {})).status, 200)
    assert.equal((await call('data', initial)).status, 401)
    const pending = await login(email, password)
    assert.equal((await (await call('session', pending)).json()).user.mustChangePassword, true)
    assert.equal((await call('data', pending)).status, 403)
    assert.equal((await call('users', pending)).status, 403)
    assert.equal((await call('users', pending, user)).status, 403)
    assert.equal((await call('sync', pending, {})).status, 403)
    assert.equal((await call('access', pending, { id: list[0].id, active: false })).status, 403)
    const next = randomUUID()
    for (const form of [
      { password: next },
      { current: randomUUID(), password: next },
      { current: password, password: 'curta' },
      { current: password, password },
    ]) {
      assert.equal((await call('password', pending, form)).status, 400)
      assert.equal((await call('data', pending)).status, 403)
    }
    const other = await login(email, password)
    const changed = await call('password', pending, { current: password, password: next })
    const current = sessionCookie(changed)
    assert.equal((await changed.json()).user.mustChangePassword, false)
    assert.equal((await call('data', pending)).status, 401)
    assert.equal((await call('data', other)).status, 401)
    assert.equal((await call('data', current)).status, 200)
    assert.equal((await call('users', current)).status, role === 'admin' ? 200 : 403)
    assert.equal((await call('login', '', { email, password })).status, 401)
    const again = await login(email, next)
    assert.equal((await (await call('session', again)).json()).user.mustChangePassword, false)
    assert.equal((await call('data', again)).status, 200)
  })
}
