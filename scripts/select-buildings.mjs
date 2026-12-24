import { createReadStream, createWriteStream } from 'node:fs'
import { rename } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const eligible = new Set()
for await (const id of createInterface({ input: process.stdin })) eligible.add(id.trim())

const input = new URL('../data/raw/electricity.csv', import.meta.url)
const output = fileURLToPath(new URL('../data/processed/bdg2-bear-50.csv', import.meta.url))
const stats = { hours: 0, valid: 0, missing: 0, invalid: 0, zeros: 0 }

async function* selectRows() {
  let columns, width
  const lines = createInterface({ input: createReadStream(input), crlfDelay: Infinity })
  for await (const line of lines) {
    // The pinned meter file contains only unquoted headers, timestamps and numeric cells.
    assert(!line.includes('"'), 'Unexpected CSV quoting')
    const fields = line.split(',')
    if (!columns) {
      assert.equal(fields[0], 'timestamp')
      width = fields.length
      columns = fields.flatMap((id, i) => eligible.has(id) ? [i] : []).slice(0, 50)
      const ids = columns.map(i => fields[i])
      assert.equal(new Set(ids).size, 50, 'Expected 50 distinct buildings')
      yield ['timestamp', ...ids].join(',') + '\n'
      continue
    }

    assert.equal(fields.length, width)
    // UTC is used only to enumerate calendar labels without host DST adjustments.
    const label = new Date(Date.UTC(2016, 0, 1, stats.hours)).toISOString().slice(0, 19).replace('T', ' ')
    assert.equal(fields[0], label, 'Missing, duplicate or out-of-order hour')
    stats.hours++
    const values = columns.map(i => fields[i])
    for (const value of values) {
      if (value === '') stats.missing++
      else if (!/^\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) stats.invalid++
      else {
        stats.valid++
        if (Number(value) === 0) stats.zeros++
      }
    }
    yield [fields[0], ...values].join(',') + '\n'
  }
  assert.equal(stats.hours, 17544)
}

await pipeline(selectRows(), createWriteStream(output + '.part'))
await rename(output + '.part', output)
console.log(output, stats)
