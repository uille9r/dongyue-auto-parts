import { useEffect, useState } from 'react'

export interface Product {
  id: string
  name: string
  references: string[]
  makes: string[]
  category: string
  image: string | null
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function isProduct(row: Partial<Product>): row is Product {
  return !!row && typeof row.id === 'string' && !!row.id &&
    typeof row.name === 'string' && typeof row.category === 'string' &&
    strings(row.references) && strings(row.makes) &&
    (row.image === null || typeof row.image === 'string')
}

// VITE_CATALOG_URL can point to a reviewed API returning the docs/catalog.md records.
export async function loadCatalog(signal: AbortSignal): Promise<Product[]> {
  const url = import.meta.env.VITE_CATALOG_URL
  if (!url) return []
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Catalog unavailable')
  const rows: unknown = await response.json()
  if (!Array.isArray(rows) || !rows.every(isProduct) ||
      new Set(rows.map(item => item.id)).size !== rows.length) {
    throw new Error('Invalid catalog')
  }
  return rows
}

export function useCatalog() {
  const [products, setProducts] = useState<Product[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadCatalog(controller.signal).then(rows => {
      if (controller.signal.aborted) return
      setProducts(rows)
      setStatus('ready')
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error')
    })
    return () => controller.abort()
  }, [attempt])

  return {
    products, status,
    retry() {
      setStatus('loading')
      setAttempt(n => n + 1)
    },
  }
}

export const emptyFilters = { query: '', category: '', make: '' }
export type Filters = typeof emptyFilters

const normalize = (text: string) => text.toLowerCase().replace(/[\s‐‑–—-]/g, '')

export function filterProducts(products: Product[], filters: Filters) {
  const query = normalize(filters.query)
  return products.filter(p =>
    (!filters.category || filters.category === p.category) &&
    (!filters.make || p.makes.includes(filters.make)) &&
    [p.name, p.category, ...p.makes, ...p.references].some(field => normalize(field).includes(query))
  )
}
