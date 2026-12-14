const storeUrl = 'https://hefeidongyue.1688.com/'

const yuanPerDollar = 6.6701
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

const standardHose = [[100, 499, 22], [500, 999, 20], [1000, null, 18]] as const
const radiatorHose = [[500, 799, 20], [800, 999, 18], [1000, null, 16]] as const

const listings = [
  { name: 'Stabilizer Bar Bushing', reference: '22753226', prices: [[50, null, 20]] },
  { name: 'Radiator Hose', reference: '16261-60011', prices: radiatorHose },
  { name: 'Radiator Hose', reference: '16573-21060', prices: radiatorHose },
  { name: 'Air Intake Hose', reference: '13547514880', prices: standardHose },
  { name: 'Air Intake Hose', reference: '28192-1G000', prices: standardHose },
  { name: 'Polyurethane Bump Stop', reference: '5208934', prices: [[50, null, 20]] },
] satisfies { name: string; reference: string; prices: readonly (readonly [number, number | null, number])[] }[]

export default function ReferencePrices() {
  return (
    <section className="container catalog" aria-labelledby="store-prices">
      <div className="catalog-heading">
        <h2 id="store-prices">1688 reference prices</h2>
        <p>Estimated USD per piece, converted at CNY 6.6701 per USD (Dec 4, 2026). Confirm availability, export pricing and shipping separately.</p>
      </div>
      <ul className="product-grid" style={{ listStyle: 'none', padding: 0 }}>
        {listings.map(({ name, reference, prices }) => (
          <li key={reference} className="part" style={{ padding: '1.25rem' }}>
            <p className="reference">{reference}</p>
            <h3>{name}</h3>
            <ul>
              {prices.map(([min, max, price]) => (
                <li key={min}>{max === null ? `${min}+` : `${min}–${max}`} pcs · {usd.format(price / yuanPerDollar)} / pc</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <a className="btn" href={storeUrl}>View Dongyue on 1688</a>
    </section>
  )
}
