import { useEffect, useState } from 'react'
import { listBuildings, type Dataset } from './api'
import { Icon } from './Icons'

export function Analysis({ dataset }: { dataset: Dataset }) {
  const [names, setNames] = useState<string[]>([])
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    listBuildings(dataset.id, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setNames(data)
      setFirst(data[0])
      setSecond(data[1])
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [dataset.id, revision])

  return <>
    <a className="action" href="#datoteke"><Icon name="back" />Datoteke</a>
    <h1>Analiza potrošnje</h1>
    <p className="intro">{dataset.name}</p>
    <section className="card settings">
      <h2>Izbor zgrada</h2>
      {error ? <>
        <p role="alert" className="error">{error}</p>
        <button className="quiet" onClick={() => setRevision(n => n + 1)}>Pokušaj ponovo</button>
      </> : !names.length ? <p role="status">Preuzimanje zgrada…</p> : <>
        <p>Dostupno zgrada za poređenje: {names.length}</p>
        <div className="fields">
          <label>Prva zgrada
            <select value={first} onChange={e => {
              if (e.target.value === second) setSecond(first)
              setFirst(e.target.value)
            }}>{names.map(name => <option key={name}>{name}</option>)}</select>
          </label>
          <label>Druga zgrada
            <select value={second} onChange={e => {
              if (e.target.value === first) setFirst(second)
              setSecond(e.target.value)
            }}>{names.map(name => <option key={name}>{name}</option>)}</select>
          </label>
        </div>
      </>}
    </section>
  </>
}
