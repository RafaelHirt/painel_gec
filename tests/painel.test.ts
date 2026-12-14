import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setEnvironmentContext } from '@netlify/blobs'
import { BlobsServer } from '@netlify/blobs/server'
import { api } from '../server/api'
import { cloudStore, sync } from '../server/store'
import { localStore } from '../server/local'
import { download, parseSheet } from '../server/sheet'
import { totals, selectRows, type Snapshot, type User } from '../src/model'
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
  const login = async (email: string, password: string) => {
    const response = await call('login', '', { email, password })
    assert.equal(response.status, 200)
    assert.match(
      response.headers.get('set-cookie')!,
      /HttpOnly; SameSite=Strict; Path=\/; Max-Age=28800; Secure/,
    )
    return response.headers.get('set-cookie')!.split(';')[0]
  }
  await sync(store, '', async () => snapshot)
  assert.equal((await call('data')).status, 401)
  assert.equal((await call('local', '', {})).status, 401)
  assert.equal((await call('users', '__Host-gec=dev')).status, 401)
  assert.equal((await call('users')).status, 401)
  const admin = await login(config.GEC_ADMIN_EMAIL, config.GEC_ADMIN_PASSWORD)
  assert.deepEqual(await (await call('data', admin)).json(), snapshot)
  const user = { name: 'Leitor', email: 'teste@example.org', role: 'reader', password: randomUUID() }
  const accounts: User[] = await (await call('users', admin, user)).json()
  assert.equal(accounts.length, 2)
  assert.ok(!Object.hasOwn(accounts[0], 'password') && !Object.hasOwn(accounts[0], 'sessions'))
  assert.equal((await call('users', admin, user)).status, 409)
  const reader = await login(user.email, user.password)
  assert.equal((await call('users', reader, user)).status, 403)
  assert.equal((await call('users', reader)).status, 403)
  assert.equal((await call('sync', reader, {})).status, 403)
  assert.equal((await call('data', reader)).status, 200)
  const change = { id: accounts[1].id, active: false }
  assert.equal((await call('access', admin, change)).status, 200)
  assert.equal((await call('data', reader)).status, 401)
  assert.equal((await call('login', '', user)).status, 401)
  assert.equal((await call('access', admin, { ...change, active: true })).status, 200)
  assert.equal((await call('data', reader)).status, 401)
  const next = randomUUID()
  assert.equal(
    (await call('password', admin, { current: config.GEC_ADMIN_PASSWORD, password: next })).status,
    200,
  )
  assert.equal((await call('logout', admin, {})).status, 200)
  assert.equal((await call('data', admin)).status, 401)
  assert.equal(
    (await call('login', '', { email: config.GEC_ADMIN_EMAIL, password: config.GEC_ADMIN_PASSWORD }))
      .status,
    401,
  )
  await login(config.GEC_ADMIN_EMAIL, next)
})
