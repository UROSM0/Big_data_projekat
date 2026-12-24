import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { listDatasets, type Dataset } from './api'
import { Upload, size } from './Upload'
import { Icon } from './Icons'
import { Analysis } from './Analysis'
import './style.css'

const dateFormat = new Intl.DateTimeFormat('sr-Latn-RS', { dateStyle: 'medium', timeStyle: 'short' })

function App() {
  const [items, setItems] = useState<Dataset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [hash, setHash] = useState(location.hash)

  useEffect(() => {
    const update = () => setHash(location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    listDatasets(controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data) })
      .catch(e => { if (!controller.signal.aborted) setError(e.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [revision])

  function saved(dataset: Dataset) {
    setItems(current => [dataset, ...current.filter(d => d.id !== dataset.id)])
    setRevision(n => n + 1)
  }

  const selected = items.find(item => hash === '#analiza/' + item.id)
  const total = items.reduce((sum, item) => sum + item.sizeBytes, 0)

  return <>
    <header>
      <div className="wrap">
        <a className="brand" href="#datoteke">
          <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="10" fill="#086451" />
            <path d="M21 5 9 20h8l-2 11 12-16h-8Z" fill="#cff88c" />
          </svg>
          Energija u zgradama
        </a>
        <span className={'status' + (error ? ' offline' : loading ? ' pending' : '')}>
          {loading ? 'Provera veze…' : error ? 'Veza nije potvrđena' : 'HDFS povezan'}
        </span>
      </div>
    </header>
    <main className="wrap">
      {selected ? <Analysis key={selected.id} dataset={selected} /> : <>
        <h1>Datoteke</h1>
        <p className="intro">Učitaj merenja u HDFS ili izaberi datoteku za analizu potrošnje.</p>
        <Upload onSaved={saved} />
        <section className="card" aria-labelledby="list-title">
          <div className="toolbar">
            <h2 id="list-title">Učitane datoteke</h2>
            {!loading && !error && <span className="count">{items.length}</span>}
            <button className="quiet" disabled={loading} onClick={() => setRevision(n => n + 1)}>
              <Icon name="refresh" />Osveži
            </button>
          </div>
          {error && <p className="notice error" role="alert">{error} Pokušaj ponovo preko dugmeta Osveži.</p>}
          {loading && <p className="empty" role="status">Preuzimanje liste…</p>}
          {!loading && !error && !items.length &&
            <p className="empty">Još nema datoteka. Izaberi prvi CSV iznad.</p>}
          {!loading && items.length > 0 && <>
            <table aria-labelledby="list-title">
              <thead><tr><th>Naziv datoteke</th><th>Veličina</th><th>Vreme učitavanja</th><th aria-label="Akcija" /></tr></thead>
              <tbody>{items.map(item => <tr key={item.id}>
                <td><a className="filename" href={'#analiza/' + item.id}>
                  <span className="badge"><Icon name="table" /></span>{item.name}</a></td>
                <td>{size(item.sizeBytes)}</td>
                <td><time dateTime={item.uploadedAt}>{dateFormat.format(new Date(item.uploadedAt))}</time></td>
                <td><a className="action" href={'#analiza/' + item.id} aria-label={'Analiza za ' + item.name}>
                  Analiza <Icon name="next" /></a></td>
              </tr>)}</tbody>
            </table>
            <footer>Ukupna veličina <strong>{size(total)}</strong></footer>
          </>}
        </section>
      </>}
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
