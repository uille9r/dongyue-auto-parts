import { useState } from 'react'
import type { Product } from '../catalog/products'
import Icon from './Icon'
import './VehicleMakes.css'

interface VehicleMakesProps {
  makes: string[]
  products: Product[]
  onChoose: (make: string) => void
}

export default function VehicleMakes({ makes, products, onChoose }: VehicleMakesProps) {
  const [missing, setMissing] = useState<Set<string>>(() => new Set())
  if (!makes.length) return null

  return (
    <section className="container vehicle-makes" aria-labelledby="vehicle-makes-title">
      <h2 id="vehicle-makes-title">Browse by vehicle make<span>.</span></h2>
      <ul className="vehicle-grid">
        {makes.map(make => {
          const product = products.find(item => item.makes.includes(make) &&
            item.image && !missing.has(item.image))
          const image = product?.image

          return (
            <li key={make}>
              <button type="button" onClick={() => onChoose(make)}>
                {image && <div className="vehicle-photo">
                  <img src={image} alt="" loading="lazy"
                    onError={() => setMissing(previous => new Set([...previous, image]))} />
                </div>}
                <span className="vehicle-name">{make}<Icon name="diagonal" /></span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
