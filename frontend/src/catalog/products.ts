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

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<Product>
  return typeof row.id === 'string' && !!row.id &&
    typeof row.name === 'string' && typeof row.category === 'string' &&
    strings(row.references) && strings(row.makes) &&
    (row.image === null || typeof row.image === 'string')
}

function parseProducts(rows: unknown, responseUrl: string): Product[] {
  if (!Array.isArray(rows) || !rows.every(isProduct)) throw new Error('Invalid catalog')
  return rows.map(product => {
    if (!product.image) return product
    const image = new URL(product.image, responseUrl)
    return { ...product, image: ['https:', 'http:'].includes(image.protocol) ? image.href : null }
  })
}

export async function loadCatalog(signal: AbortSignal): Promise<Product[]> {
  const url = import.meta.env.VITE_CATALOG_URL
  if (!url) return []
  const endpoint = new URL(url, window.location.href)
  const products = new Map<string, Product>()
  for (let page = 1; ; page++) {
    // Local preview data is a plain JSON array and needs no pagination parameters.
    const request = new URL(endpoint)
    if (!request.pathname.endsWith('.json')) {
      request.searchParams.set('page', String(page))
      request.searchParams.set('pageSize', '100')
    }
    const response = await fetch(request, { signal })
    if (!response.ok) throw new Error('Catalog unavailable')
    const data = await response.json()
    if (page === 1 && Array.isArray(data)) return parseProducts(data, response.url)
    if (data?.page !== page || !Number.isSafeInteger(data.total) || data.total < 0) {
      throw new Error('Invalid catalog page')
    }
    const rows = parseProducts(data.products, response.url)
    const previousSize = products.size
    rows.forEach(product => products.set(product.id, product))
    if (products.size >= data.total) return [...products.values()]
    if (products.size === previousSize) throw new Error('Incomplete catalog')
  }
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
