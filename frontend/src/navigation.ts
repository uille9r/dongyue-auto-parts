export const destinations = {
  catalog: 'Products',
  search: 'Find a Part',
  categories: 'Product Categories',
  makes: 'Vehicle Makes',
  company: 'About Us',
  quote: 'Request a Quote',
} as const

export type Destination = keyof typeof destinations
export type NavigationProps = {
  onNavigate: (destination: Destination) => void
}
