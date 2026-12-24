import { useRef, useState } from 'react'
import { uploadDataset, type Dataset } from './api'
import { Folder, Icon } from './Icons'

export function size(bytes: number) {
  const unit = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : 2
  return (bytes / 1024 ** unit).toLocaleString('sr-Latn-RS', { maximumFractionDigits: 2 })
    + ' ' + ['B', 'KiB', 'MiB'][unit]
}

export function Upload({ onSaved }: { onSaved: (dataset: Dataset) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function choose(files: FileList) {
    if (busy || !files.length) return
    const selected = files[0]
    setSuccess('')
    setFile(undefined)
    if (files.length !== 1) return setError('Izaberi jednu datoteku.')
    if (!/\.csv$/i.test(selected.name)) return setError('Dozvoljene su samo CSV datoteke.')
    if (!selected.size) return setError('Datoteka je prazna.')
    if (selected.size > 32 * 1024 ** 2) return setError('Datoteka sme imati najviše 32 MiB.')
    setError('')
    setFile(selected)
  }

  async function upload() {
    if (!file || busy) return
    setBusy(true)
    setError('')
    try {
      const dataset = await uploadDataset(file)
      setFile(undefined)
      setSuccess('Datoteka ' + dataset.name + ' je sačuvana u HDFS-u.')
      onSaved(dataset)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <section aria-label="Učitavanje datoteke">
    <div className={'drop' + (drag ? ' drag' : '')}
      onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true) }}
      onDragLeave={e => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDrag(false) }}
      onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files) }}>
      <Folder />
      <div className="description">
        <h2>{file ? file.name : 'Prevuci CSV datoteku ovde'}</h2>
        <p>{file ? size(file.size) : 'Satna merenja potrošnje · CSV do 32 MiB'}</p>
      </div>
      <input hidden type="file" accept=".csv" ref={picker}
        onChange={e => { if (e.target.files) choose(e.target.files); e.target.value = '' }} />
      {file && <button className="quiet" aria-label="Ukloni izbor" disabled={busy}
        onClick={() => { setFile(undefined); setError('') }}><Icon name="close" /></button>}
      <button className="primary" disabled={busy}
        onClick={file ? upload : () => picker.current?.click()}>
        <Icon name="upload" />{busy ? 'Učitavanje…' : file ? 'Učitaj u HDFS' : 'Izaberi CSV'}
      </button>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {success && <p className="notice" role="status">{success}</p>}
  </section>
}
