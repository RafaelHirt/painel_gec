import test from 'node:test'
import assert from 'node:assert/strict'
import { revenueTerms } from '../src/terms'

test('mantém as cores dos aditivos ao filtrar competências e mostra só os termos visíveis', () => {
  const history = ['T.A 13º', 'T.A 13º', 'T.A 14º ', 'T.A 14º'].map((term) => ({ term }))
  const { bars, legend } = revenueTerms(history, history)
  assert.deepEqual(
    legend.map((t) => t.label),
    ['T.A 13º', 'T.A 14º'],
  )
  assert.notEqual(bars[0].color, bars[2].color)
  assert.deepEqual(bars, [legend[0], legend[0], legend[1], legend[1]])
  const filtered = revenueTerms(history, history.slice(2))
  assert.deepEqual(filtered.legend, [legend[1]])
  assert.deepEqual(filtered.bars, bars.slice(2))
})

test('diferencia fases, normaliza grafias equivalentes e separa competências sem aditivo', () => {
  const history = [
    '',
    'T.A 7 - 1ª Fase',
    'T.A 7 - 1º fase',
    'T.A 7 - 2º Fase',
    'TC 12',
    'TC 13',
    'TC 14',
  ].map((term) => ({ term }))
  const { bars, legend } = revenueTerms(history, history)
  assert.equal(legend[0].label, 'Aditivo não informado')
  assert.equal(bars[1].color, bars[2].color)
  assert.equal(new Set(legend.map((t) => t.color)).size, 6)
})
