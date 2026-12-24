import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { consumption, listBuildings, type Comparison, type Dataset, type Period } from './api'
import { Icon } from './Icons'
import './analysis.css'

const Chart = lazy(() => import('./ConsumptionChart'))

function defaults(id: string): Comparison {
  const sample = id === 'test-energy.csv' || id === 'test-upload.csv'
  return {
    buildingA: '', buildingB: '',
    start: sample ? '2016-01-30' : '2016-01-01',
    end: sample ? '2016-02-02' : '2017-12-31',
    aggregation: sample ? 'daily' : 'monthly',
  }
}

export function Analysis({ dataset }: { dataset: Dataset }) {
  const [names, setNames] = useState<string[]>([])
  const [query, setQuery] = useState(() => defaults(dataset.id))
  const [headerError, setHeaderError] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Period[]>()
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setHeaderError('')
    listBuildings(dataset.id, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setNames(data)
      setQuery(current => ({ ...current, buildingA: data[0], buildingB: data[1] }))
    }).catch(e => { if (!controller.signal.aborted) setHeaderError(e.message) })
    return () => {
      controller.abort()
      pending.current?.abort()
    }
  }, [dataset.id, revision])

  function change(fields: Partial<Comparison>) {
    setQuery({ ...query, ...fields })
    setError('')
    setRows(undefined)
  }

  function selectBuilding(key: 'buildingA' | 'buildingB', value: string) {
    const other = key === 'buildingA' ? 'buildingB' : 'buildingA'
    change({ [key]: value, [other]: query[other] === value ? query[key] : query[other] })
  }

  async function compare(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setRows(undefined)
    setError('')
    const duration = Date.parse(query.end) - Date.parse(query.start)
    if (!Number.isFinite(duration) || duration < 0) return setError('Krajnji datum mora biti isti ili kasniji od početnog.')
    if (duration >= 731 * 86400000) return setError('Izaberi najviše 731 dan, uključujući oba datuma.')
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    try {
      const data = await consumption(dataset.id, query, controller.signal)
      if (!controller.signal.aborted) setRows(data)
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="analysis">
    <a className="action" href="#datoteke"><Icon name="back" />Datoteke</a>
    <div className="analysis-heading">
      <h1>Analiza potrošnje</h1>
      <span><Icon name="table" />{dataset.name}</span>
    </div>
    <form className="card filters" onSubmit={compare}>
      {headerError ? <>
        <p role="alert" className="notice error">{headerError}</p>
        <button type="button" className="quiet" onClick={() => setRevision(n => n + 1)}>Pokušaj ponovo</button>
      </> : !names.length ? <p role="status">Preuzimanje zgrada…</p> :
        <fieldset disabled={busy}>
          <div className="fields">
            {(['buildingA', 'buildingB'] as const).map(key =>
              <label key={key}>{key === 'buildingA' ? 'Prva zgrada' : 'Druga zgrada'}
                <select value={query[key]} onChange={e => selectBuilding(key, e.target.value)}>
                  {names.map(name => <option key={name}>{name}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="range">
            <label>Početni datum<input type="date" required value={query.start} onChange={e => change({ start: e.target.value })} /></label>
            <label>Krajnji datum<input type="date" required value={query.end} onChange={e => change({ end: e.target.value })} /></label>
            <div>
              <span>Prikaz</span>
              <div className="modes" role="group" aria-label="Prikaz">
                {(['daily', 'monthly'] as const).map(mode =>
                  <button key={mode} type="button" aria-pressed={query.aggregation === mode}
                    onClick={() => { if (mode !== query.aggregation) change({ aggregation: mode }) }}>
                    {mode === 'daily' ? 'Dnevni' : 'Mesečni'}
                  </button>)}
              </div>
            </div>
            <button className="primary" type="submit">{busy ? 'Obrada…' : 'Uporedi'} <Icon name="next" /></button>
          </div>
        </fieldset>}
    </form>
    {error && <p role="alert" className="notice error">{error}</p>}
    {busy && <p className="card empty" role="status">Spark obrađuje merenja iz HDFS-a…</p>}
    {rows && (rows.some(row => row.first.kWh !== null || row.second.kWh !== null)
      ? <Suspense fallback={<p className="empty" role="status">Priprema grafikona…</p>}>
          <Chart rows={rows} query={query} />
        </Suspense>
      : <p className="card empty" role="status">Nema validnih očitavanja za izabrani period. Promeni datume ili zgrade.</p>)}
  </div>
}
