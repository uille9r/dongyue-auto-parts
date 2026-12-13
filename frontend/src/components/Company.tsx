import { useState, type KeyboardEvent } from 'react'
import Icon from './Icon'
import { useTradeShows } from './tradeShows'
import './Company.css'

const imageBase = import.meta.env.VITE_HOME_IMAGE_BASE
const mainTabs = [
  { id: 'overview', label: 'Company', file: 'company-en.png', alt: 'Display of Dongyue certificates and plaques' },
  { id: 'base', label: 'Production & R&D Base', file: 'base-selected.png', alt: 'Exterior of the Dongyue facility in Hefei' },
]

export default function Company() {
  const [active, setActive] = useState(0)
  const [missing, setMissing] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const photos = useTradeShows().filter(item => !missing.includes(item.file))
  const position = index % (photos.length || 1)
  const scene = photos[position]
  const tabs = scene ? [...mainTabs, { ...scene, id: 'shows', label: 'Trade Shows' }] : mainTabs
  const tab = tabs[active]
  const photo = imageBase && !missing.includes(tab.file)

  function move(step: number) {
    setIndex(current => (current + step + photos.length) % photos.length)
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    let next = active
    switch (event.key) {
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      case 'ArrowLeft': next = (active + tabs.length - 1) % tabs.length; break
      case 'ArrowRight': next = (active + 1) % tabs.length; break
      default: return
    }
    event.preventDefault()
    setActive(next)
    document.getElementById('company-' + tabs[next].id)?.focus({ preventScroll: true })
  }

  return (
    <section id="company" aria-labelledby="company-title" className="company">
      <div className={'container company-layout' + (photo ? '' : ' text-only')}>
        <div className="company-intro">
          <h2 id="company-title">Inside Dongyue<span>.</span></h2>
          <div className="company-tabs" role="tablist" aria-label="Inside Dongyue">
            {tabs.map((item, index) => (
              <button key={item.id} id={'company-' + item.id} role="tab"
                aria-selected={index === active} aria-controls="company-panel"
                tabIndex={index === active ? 0 : -1}
                onClick={() => setActive(index)} onKeyDown={navigateTabs}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div id="company-panel" role="tabpanel" tabIndex={0} aria-labelledby={'company-' + tab.id}>
          <div className="company-description" aria-live="polite">
            {active === 0 ? <>
              <p>Founded in 2014 in Hefei, China, Hefei Dongyue Auto Parts Co., Ltd. develops and manufactures automotive rubber hoses, suspension components and dust protection parts.</p>
              <p>Its product range includes air intake hoses, radiator hoses, bushings and bump stops.</p>
            </> : <p>{tab.id === 'shows' ? scene.caption : 'Dongyue facility in Hefei, China.'}</p>}
          </div>
          {tab.id === 'shows' && photos.length > 1 && (
            <div className="show-controls" role="group" aria-label="Trade show photos"
              onKeyDown={event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                event.preventDefault()
                move(event.key === 'ArrowLeft' ? -1 : 1)
              }}>
              <button aria-label="Previous trade show photo" onClick={() => move(-1)}><Icon name="arrow" /></button>
              <span aria-live="polite">{position + 1} / {photos.length}</span>
              <button aria-label="Next trade show photo" onClick={() => move(1)}><Icon name="arrow" /></button>
            </div>
          )}
          {photo && (
            <img key={tab.file} className={'company-photo ' + tab.id}
              src={imageBase + '/' + tab.file} alt={tab.alt}
              onError={() => {
                if (tab.id === 'shows' && photos.length === 1) setActive(0)
                setMissing(previous => [...previous, tab.file])
              }} />
          )}
        </div>
      </div>
    </section>
  )
}
