import { destinations, type NavigationProps } from '../navigation'
import Icon from './Icon'
import './QuickLinks.css'

const links = [
  { destination: 'categories', icon: 'cube' },
  { destination: 'makes', icon: 'car' },
  { destination: 'quote', icon: 'sheet' },
] as const

export default function QuickLinks({ onNavigate }: NavigationProps) {
  return (
    <section className="shortcuts" aria-label="Quick links">
      <div className="container">
        {links.map(({ destination, icon }) => (
          <button
            key={destination}
            type="button"
            className="shortcut"
            onClick={() => onNavigate(destination)}
          >
            <Icon name={icon} />
            <span>{destinations[destination]}</span>
            <Icon name="diagonal" />
          </button>
        ))}
      </div>
    </section>
  )
}
