// Independent reference calculation for the small, unquoted test fixtures only.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

function readFixture(name) {
  const path = new URL('../data/sample/' + name, import.meta.url)
  return readFileSync(path, 'utf8').trimEnd().split(/\r?\n/).slice(1).map(line => line.split(','))
}

const rows = readFixture('test-energy.csv')
const expected = readFixture('expected.csv')
const dates = ['2016-01-30', '2016-01-31', '2016-02-01', '2016-02-02']

function aggregate(column, period) {
  const hours = new Map()
  for (const row of rows) {
    const timestamp = row[0]
    const value = row[column]
    if (!dates.includes(timestamp.slice(0, 10)) || !timestamp.startsWith(period)) continue
    if (!/^\d+(\.\d+)?$/.test(value)) continue
    if (!hours.has(timestamp)) hours.set(timestamp, new Set())
    hours.get(timestamp).add(Number(value))
  }
  const valid = [...hours.values()].filter(values => values.size === 1)
  const sum = valid.reduce((total, values) => total + [...values][0], 0)
  return [valid.length ? String(sum) : '', String(valid.length)]
}

const calculated = [...dates, '2016-01', '2016-02'].map(period => [
  period.length === 10 ? 'daily' : 'monthly', period,
  String(24 * dates.filter(date => date.startsWith(period)).length),
  ...aggregate(1, period), ...aggregate(2, period),
])
assert.deepEqual(calculated, expected)
console.table(calculated)
console.log('OK: 4 daily and 2 monthly periods for both buildings.')
