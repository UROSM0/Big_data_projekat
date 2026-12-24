import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Comparison, Period, Reading } from './api'

const series = ['first', 'second'] as const
const colors = { first: '#057762', second: '#6751c5' }
const number = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 6 })
const months = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']

function date(label: string) {
  const [year, month, day] = label.split('-')
  return (day ? Number(day) + '. ' : '') + months[Number(month) - 1] + ' ' + year + '.'
}

function energy(value: number | null) {
  if (value === null) return 'Nema podataka'
  return (value > 0 && value < 0.000001 ? '< 0,000001' : number.format(value)) + ' kWh'
}

function hours(reading: Reading, expected: number) {
  return reading.validHours + '/' + expected + ' h' + (reading.incomplete && reading.validHours ? ' · nepotpuno' : '')
}

function Hover({ row }: { row: Period }) {
  return <div className="chart-tip">
    <strong>{date(row.period)}</strong>
    {series.map(key => <div key={key}>
      <strong style={{ color: colors[key] }}>{row[key].building}</strong>
      <div>{energy(row[key].kWh)}</div>
      <small>{hours(row[key], row.expectedHours)}</small>
    </div>)}
  </div>
}

export default function ConsumptionChart({ rows, query }: { rows: Period[], query: Comparison }) {
  const expected = rows.reduce((sum, row) => sum + row.expectedHours, 0)
  const monthly = query.aggregation === 'monthly'
  const partial = rows.some(row => series.some(key => row[key].incomplete && row[key].validHours))
  const missing = rows.some(row => series.some(key => row[key].kWh === null))

  return <section className="card chart" aria-label="Poređenje potrošnje">
    <div className="chart-title">
      <h2>{monthly ? 'Mesečna' : 'Dnevna'} potrošnja (kWh)</h2>
      <span>{date(query.start)} – {date(query.end)}</span>
    </div>
    <div className="legend">
      {series.map(key => {
        const valid = rows.reduce((sum, row) => sum + row[key].validHours, 0)
        const total = rows.reduce((sum, row) => sum + (row[key].kWh ?? 0), 0)
        return <div key={key}>
          <span className="series-name"><i style={{ background: colors[key] }} />{rows[0][key].building}</span>
          <strong>{energy(valid ? total : null)}</strong>
          <small>{valid} od {expected} sati{valid < expected && valid > 0 ? ' · nepotpuno' : ''}</small>
        </div>
      })}
    </div>
    <div className="plot">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 12, right: 18, left: 0, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="#dbe5e2" strokeDasharray="4 4" />
          <XAxis dataKey="period" tickFormatter={date} minTickGap={22} tickMargin={10}
            padding={{ left: 12, right: 12 }} tickLine={false} stroke="#526763" fontSize={12} />
          <YAxis width="auto" tickFormatter={value => number.format(value)} tickMargin={8}
            axisLine={false} tickLine={false} stroke="#526763" fontSize={12} />
          <Tooltip filterNull={false} isAnimationActive={false} content={({ active, label }) => {
            const row = active && rows.find(item => item.period === label)
            return row ? <Hover row={row} /> : null
          }} />
          {series.map(key => <Line key={key} dataKey={key + '.kWh'} name={rows[0][key].building}
            type="linear" stroke={colors[key]} strokeWidth={2.5} connectNulls={false}
            isAnimationActive={false} activeDot={{ r: 5 }}
            dot={({ cx, cy, index }) => {
              const reading = rows[index][key]
              const isolated = rows[index - 1]?.[key].kWh == null && rows[index + 1]?.[key].kWh == null
              if (reading.kWh === null || (rows.length > 45 && !reading.incomplete && !isolated)) {
                return <g key={index} />
              }
              return <circle key={index} cx={cx} cy={cy} r={rows.length > 45 ? 2.5 : 4}
                stroke={colors[key]} strokeWidth={2} fill={reading.incomplete ? 'white' : colors[key]} />
            }} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
    {(partial || missing) && <p className="guide">
      {partial && 'Prazan kružić označava zbir za nepotpun period. '}
      {missing && 'Prekid linije označava period bez očitavanja. '}
      Nula je izmerena potrošnja.
    </p>}
    <details>
      <summary>Vrednosti po {monthly ? 'mesecima' : 'danima'} ({rows.length})</summary>
      <div className="values">
        <div className="value-row"><strong>Period</strong>
          {series.map(key => <strong key={key} style={{ color: colors[key] }}>{rows[0][key].building}</strong>)}
        </div>
        {rows.map(row => <div className="value-row" key={row.period}>
          <span>{date(row.period)}</span>
          {series.map(key => <span key={key}>{energy(row[key].kWh)}
            <small>{hours(row[key], row.expectedHours)}</small></span>)}
        </div>)}
      </div>
    </details>
  </section>
}
