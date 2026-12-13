import { useEffect, useState } from 'react'

// Order doubles as the cover preference. Only populate a slot with a matching photo.
const scenes = [
  { key: 'booth', caption: 'Dongyue at the trade show.', alt: 'Dongyue exhibition booth' },
  { key: 'products', caption: 'Auto parts on display.', alt: 'Automotive parts on display at the Dongyue booth' },
  { key: 'visitors', caption: 'Meeting visitors at the booth.', alt: 'Visitors talking with the Dongyue team at the booth' },
]

async function loadPhotos(signal: AbortSignal) {
  // Public builds require an explicit, reviewed list of filenames.
  const files: string[] = import.meta.env.LOCAL_SHOWS
    ? await fetch('/__trade-shows', { signal }).then(response => response.json())
    : (import.meta.env.VITE_APPROVED_SHOW_FILES || '').split(',')
  const photos = await Promise.all(scenes.map(async scene => {
    const file = files.find(name => name.toLowerCase().split('.')[0] === scene.key &&
      /^[a-z]+\.(jpe?g|png|webp)$/i.test(name))
    if (!file || signal.aborted) return
    const image = new Image()
    image.src = import.meta.env.VITE_HOME_IMAGE_BASE + '/trade-shows/' + file
    try {
      await image.decode()
      return { ...scene, file: 'trade-shows/' + file }
    } catch {
      return
    }
  }))
  return photos.filter(photo => photo !== undefined)
}

export function useTradeShows() {
  const [photos, setPhotos] = useState<Awaited<ReturnType<typeof loadPhotos>>>([])
  useEffect(() => {
    if (!import.meta.env.VITE_HOME_IMAGE_BASE) return
    const controller = new AbortController()
    loadPhotos(controller.signal).then(result => {
      if (!controller.signal.aborted) setPhotos(result)
    }).catch(() => { /* Optional gallery stays hidden if the local list is unavailable. */ })
    return () => controller.abort()
  }, [])
  return photos
}
