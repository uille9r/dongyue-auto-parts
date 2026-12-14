import type { NavigationProps } from '../navigation'
import Icon from './Icon'
import './HeroCarousel.css'

import { imageBase } from './homeImages'

function HeroCopy({ onNavigate }: NavigationProps) {
  return (
    <div className="hero__copy">
      <div className="hero__label">Hefei Dongyue Auto Parts Co., Ltd.</div>
      <h1>Automotive<br /><em>Rubber Parts</em><span>.</span></h1>
      <p>Find hoses, bushings and bump&nbsp;stops by OE&nbsp;number or vehicle&nbsp;make.</p>
      <div className="hero__actions">
        <button className="btn hero__find" type="button" onClick={() => onNavigate('search')}>
          Find a Part <Icon name="down" />
        </button>
        <button className="btn hero__inside" type="button" onClick={() => onNavigate('company')}>
          Inside Dongyue <Icon name="arrow" />
        </button>
      </div>
    </div>
  )
}

export default function HeroCarousel({ onNavigate }: NavigationProps) {
  return (
    <section className={imageBase ? 'hero' : 'hero hero--static'}>
      {imageBase && (
        <div className="hero__factory">
          <picture>
            <img src={imageBase + '/workshop-8cb2e8d6.png'} alt="Workshop equipment with blue reels" fetchPriority="high" />
          </picture>
        </div>
      )}
      <div className="container hero__inner">
        <HeroCopy onNavigate={onNavigate} />
      </div>
    </section>
  )
}
