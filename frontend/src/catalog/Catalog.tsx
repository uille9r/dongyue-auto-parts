import Icon from '../components/Icon'
import { emptyFilters, pageSize, type Filters, type Product, type useCatalog } from './products'
import './catalog.css'

type CatalogProps = ReturnType<typeof useCatalog> & {
  page: number
  setPage: (page: number) => void
  filters: Filters
  setFilters: (filters: Filters) => void
  categories: string[]
  makes: string[]
  onDetails: (product: Product) => void
  onAdd: (product: Product, quantity: number) => void
}

export default function Catalog({
  products, total, page, setPage, status, retry, filters, setFilters, categories, makes, onDetails, onAdd,
}: CatalogProps) {
  const pages = Math.ceil(total / pageSize)
  const filtered = Boolean(filters.query || filters.category || filters.make)
  function goToPage(next: number) {
    setPage(next)
    const section = document.getElementById('catalog')
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }

  function clear() {
    setFilters(emptyFilters)
    document.getElementById('part-search')?.focus({ preventScroll: true })
  }

  return (
    <section className="container catalog" id="catalog" aria-labelledby="catalog-title" tabIndex={-1}>
      <div className="catalog-heading">
        <div>
          <div className="catalog-label">Product Catalog</div>
          <h2 id="catalog-title">Find your part<span>.</span></h2>
        </div>
        <p>Search by OE number, product category or vehicle make.</p>
      </div>
      <div className="filters" role="search">
        <label className="part-search">
          <Icon name="search" />
          <input id="part-search" type="search" aria-label="OE / OEM number or keyword"
            placeholder="OE / OEM number or keyword" autoComplete="off" value={filters.query}
            onChange={e => setFilters({ ...filters, query: e.target.value })} />
        </label>
        <select aria-label="Product Category" value={filters.category}
          onChange={e => setFilters({ ...filters, category: e.target.value })}>
          <option value="">Product Category</option>
          {categories.map(category => <option key={category}>{category}</option>)}
        </select>
        <select aria-label="Vehicle Make" value={filters.make}
          onChange={e => setFilters({ ...filters, make: e.target.value })}>
          <option value="">Vehicle Make</option>
          {makes.map(make => <option key={make}>{make}</option>)}
        </select>
        <button className="text-action" onClick={clear}>Clear Filters</button>
      </div>
      <p role="status" className="result-count">
        {status === 'loading' ? 'Loading parts…' : status === 'error' ? 'Catalog unavailable.' :
          <><strong>{total}</strong> {total === 1 ? 'part' : 'parts'} found</>}
      </p>
      {status === 'error' && <button className="btn" onClick={retry}>Try again</button>}
      {status === 'ready' && !total && (
        <div className="no-results">
          <h3>{filtered ? 'No matching parts' : 'No parts available'}</h3>
          {filtered && <>
            <p>Check the OE number or try a different category or vehicle make.</p>
            <button className="text-action" onClick={clear}>Clear Filters</button>
          </>}
        </div>
      )}
      <div className="product-grid">
        {status === 'ready' && products.map(product => (
          <article key={product.id} className="part">
            <div className="part-photo">
              {product.image && <img src={product.image} alt={product.name} loading="lazy" />}
            </div>
            <div className="part-meta">
              <span className="reference">{product.references.join(' / ')}</span>
              <span>{product.makes.join(', ')}</span>
            </div>
            <h3>{product.name}</h3>
            <div className="part-actions">
              <button onClick={() => onDetails(product)}>View Details <Icon name="arrow" /></button>
              <button aria-label="Add to Quote" onClick={() => onAdd(product, 1)}>
                <span aria-hidden="true">+</span> Quote
              </button>
            </div>
          </article>
        ))}
      </div>
      {status === 'ready' && pages > 1 && <nav className="catalog-pager" aria-label="Catalog pages">
        <button className="text-action" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button className="text-action" disabled={page >= pages} onClick={() => goToPage(page + 1)}>Next</button>
      </nav>}
    </section>
  )
}
