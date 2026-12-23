import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

function App() {
  const [status, setStatus] = useState<'checking' | 'up' | 'down'>('checking')

  async function checkApi() {
    setStatus('checking')
    try {
      const response = await fetch('/api/health', { signal: AbortSignal.timeout(5000) })
      setStatus(response.ok && (await response.json()).status === 'UP' ? 'up' : 'down')
    } catch {
      setStatus('down')
    }
  }

  useEffect(() => { void checkApi() }, [])

  return (
    <main>
      <header>
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
          <rect width="36" height="36" rx="10" fill="#086451" />
          <path d="M21 5 9 20h8l-2 11 12-16h-8Z" fill="#cff88c" />
        </svg>
        Energija u zgradama
      </header>
      <h1>Potrošnja električne energije</h1>
      <section>
        <div>
          <h2>Veza sa serverom</h2>
          <p role="status" className={status}>
            {status === 'checking' ? 'Provera u toku…' :
              status === 'up' ? 'API je dostupan' : 'API nije dostupan. Proveri da li je server pokrenut.'}
          </p>
        </div>
        <button onClick={checkApi} disabled={status === 'checking'}>Proveri ponovo</button>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
