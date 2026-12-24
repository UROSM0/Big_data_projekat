export type Dataset = {
  id: string
  name: string
  sizeBytes: number
  uploadedAt: string
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/datasets' + path, options).catch(error => {
    if (options.signal?.aborted) throw error
    throw new Error('Veza sa serverom je prekinuta. Proveri da li je backend pokrenut.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(data?.message || 'Server nije dostupan. Proveri da li je backend pokrenut.')
  }
  return data
}

export const listDatasets = (signal: AbortSignal) => request<Dataset[]>('', { signal })

export const listBuildings = (id: string, signal: AbortSignal) =>
  request<string[]>('/' + encodeURIComponent(id) + '/buildings', { signal })

export function uploadDataset(file: File) {
  const body = new FormData()
  body.append('file', file)
  return request<Dataset>('', { method: 'POST', body })
}
