import { useSyncExternalStore } from 'react'

const query = window.matchMedia(
  '(max-width: 767px), (hover: none) and (pointer: coarse) and (max-height: 530px) and (max-width: 1000px)'
)

const touchQuery = window.matchMedia('(hover: none) and (pointer: coarse)')

const useMedia = (media: MediaQueryList) =>
  useSyncExternalStore(
    (onChange) => {
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => media.matches
  )

export const useIsMobile = () => useMedia(query)
export const usePrimaryTouch = () => useMedia(touchQuery)
