import { useState } from 'react'
import type { BrandCard } from '../catalog/products'
import Icon from './Icon'
import './VehicleMakes.css'

interface VehicleMakesProps {
  cards: BrandCard[]
  onChoose: (make: string) => void
}

export default function VehicleMakes({ cards, onChoose }: VehicleMakesProps) {
  const [missing, setMissing] = useState<Set<string>>(() => new Set())
  if (!cards.length) return null

  return (
    <section className="container vehicle-makes" aria-labelledby="vehicle-makes-title">
      <h2 id="vehicle-makes-title">Browse by vehicle make<span>.</span></h2>
      <ul className="vehicle-grid">
        {cards.map(({ make, images }) => {
          const image = images.find(url => !missing.has(url))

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
