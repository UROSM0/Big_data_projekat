import assert from 'node:assert/strict'
import { createReadStream, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const sample = { buildingA: 'Zgrada_A', buildingB: 'Zgrada_B', start: '2016-01-30', end: '2016-02-02' }
const real = { buildingA: 'Bear_public_Orville', buildingB: 'Bear_education_Lidia', start: '2016-01-01', end: '2017-12-31' }

async function query(id, params, status = 200) {
  const url = new URL('http://127.0.0.1:8080/api/datasets/' + id + '/consumption')
  url.search = new URLSearchParams(params)
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
  const body = await response.json()
  assert.equal(response.status, status, body.message || url.href)
  return body
}

function check(row, period, expectedHours, params, values) {
  assert.equal(row.period, period)
  assert.equal(row.expectedHours, expectedHours)
  for (const [index, reading] of [row.first, row.second].entries()) {
    const [sum, count] = values[index]
    assert.equal(reading.building, index ? params.buildingB : params.buildingA)
    assert.equal(reading.validHours, count)
    assert.equal(reading.incomplete, count < expectedHours)
    if (!count) assert.equal(reading.kWh, null)
    else {
      assert.equal(typeof reading.kWh, 'number')
      assert.ok(Math.abs(reading.kWh - sum) < 1e-7, period + ' ' + reading.building)
    }
  }
}

const fixture = readFileSync(new URL('../data/sample/expected.csv', import.meta.url), 'utf8')
  .trim().split(/\r?\n/).slice(1).map(line => line.split(','))

for (const aggregation of ['daily', 'monthly']) {
  const actual = await query('test-energy.csv', { ...sample, aggregation })
  const expected = fixture.filter(row => row[0] === aggregation)
  assert.equal(actual.length, expected.length)
  expected.forEach(([, period, hours, a, ca, b, cb], i) =>
    check(actual[i], period, +hours, sample, [[+a, +ca], [+b, +cb]]))
  console.log('OK test-energy', aggregation, actual.length)
}

const empty = await query('test-energy.csv', { ...sample, start: '2016-01-01', end: '2016-01-01', aggregation: 'daily' })
assert.equal(empty.length, 1)
check(empty[0], '2016-01-01', 24, sample, [[0, 0], [0, 0]])
for (const bad of [{ buildingB: 'Zgrada_A' }, { buildingA: 'unknown' }, { start: '2016-02-30' },
  { end: '2015-01-01' }, { aggregation: 'weekly' }, { end: '2020-01-01' }]) {
  await query('test-energy.csv', { ...sample, aggregation: 'daily', ...bad }, 400)
}
console.log('OK empty period and 6 validation errors')

// Priprema BDG2 već proverava da za svaki sat postoji tačno jedan red.
const reference = { daily: new Map(), monthly: new Map() }
const lines = createInterface({ input: createReadStream(new URL('../data/processed/bdg2-bear-50.csv', import.meta.url)) })
let header = true
for await (const line of lines) {
  const [timestamp, a, b] = line.split(',', 3)
  if (header) {
    assert.deepEqual([a, b], [real.buildingA, real.buildingB])
    header = false
    continue
  }
  for (const [mode, periods] of Object.entries(reference)) {
    const key = timestamp.slice(0, mode === 'daily' ? 10 : 7)
    if (!periods.has(key)) periods.set(key, { hours: 0, values: [[0, 0], [0, 0]] })
    const entry = periods.get(key)
    entry.hours++
    for (const [i, value] of [a, b].entries()) {
      if (value !== '' && Number.isFinite(+value) && +value >= 0) {
        entry.values[i][0] += +value
        entry.values[i][1]++
      }
    }
  }
}
for (const [aggregation, periods] of Object.entries(reference)) {
  const rows = await query('bdg2-bear-50.csv', { ...real, aggregation })
  assert.equal(rows.length, aggregation === 'daily' ? 731 : 24)
  assert.equal(rows.length, periods.size)
  let i = 0
  for (const [period, entry] of periods) check(rows[i++], period, entry.hours, real, entry.values)
  console.log('OK BDG2', aggregation, rows.length, rows[0])
}
