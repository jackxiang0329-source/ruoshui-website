import { useEffect, type RefObject } from 'react'
import { closeMobileSider, openMobileSider, useMobileSider } from './mobileSiderState.js'

const edgeGutter = 24
const directionThreshold = 10
const swipeThreshold = 36
const interactiveTarget = 'input, textarea, select, button, a, [contenteditable], [role="slider"]'

export const useMobileHistorySwipe = (frame: RefObject<HTMLDivElement>, enabled: boolean) => {
  useEffect(() => {
    const root = frame.current
    if (!enabled || !root) {
      return
    }
    let start: { id: number; x: number; y: number; open: boolean } | null = null

    const clear = () => {
      start = null
    }
    const onStart = (event: TouchEvent) => {
      clear()
      const touch = event.touches[0]
      const target = event.target
      if (
        event.touches.length !== 1 ||
        !touch ||
        !(target instanceof Element) ||
        target.closest(interactiveTarget) ||
        touch.clientX < edgeGutter ||
        touch.clientX > window.innerWidth - edgeGutter ||
        (window.visualViewport?.scale ?? 1) > 1.03 ||
        window.getSelection()?.isCollapsed === false
      ) {
        return
      }
      const open = useMobileSider.getState().open
      const surface = target.closest('[data-history-swipe]')
      if (surface?.getAttribute('data-history-swipe') !== (open ? 'history' : 'chat')) {
        return
      }
      // Leave swipeable tables, code and formulas to their own horizontal scrollers.
      for (let node: Element | null = target; node && node !== surface; node = node.parentElement) {
        if (
          node.scrollWidth > node.clientWidth + 1 &&
          /auto|scroll/.test(getComputedStyle(node).overflowX)
        ) {
          return
        }
      }
      start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, open }
    }

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch || touch.identifier !== start.id || event.touches.length !== 1) {
        clear()
        return
      }
      const forward = (touch.clientX - start.x) * (start.open ? 1 : -1)
      const vertical = Math.abs(touch.clientY - start.y)
      if (
        (vertical > directionThreshold && vertical >= Math.abs(forward)) ||
        forward < -directionThreshold
      ) {
        clear()
      } else if (forward > directionThreshold && forward > vertical * 1.65 && event.cancelable) {
        event.preventDefault()
        if (forward >= swipeThreshold) {
          commit()
        }
      }
    }

    const onEnd = (event: TouchEvent) => {
      const gesture = start
      clear()
      const touch = event.changedTouches[0]
      if (
        !gesture ||
        !touch ||
        touch.identifier !== gesture.id ||
        event.touches.length !== 0 ||
        gesture.open !== useMobileSider.getState().open ||
        window.getSelection()?.isCollapsed === false
      ) {
        return
      }
      const forward = (touch.clientX - gesture.x) * (gesture.open ? 1 : -1)
      if (forward < swipeThreshold || forward < Math.abs(touch.clientY - gesture.y) * 1.65) {
        return
      }
      if (event.cancelable) {
        event.preventDefault()
      }
      commit(gesture)
    }

    const commit = (gesture = start) => {
      clear()
      if (!gesture || gesture.open !== useMobileSider.getState().open) {
        return
      }
      const active = document.activeElement
      if (
        active instanceof HTMLElement &&
        root.contains(active) &&
        active.matches(interactiveTarget)
      ) {
        active.blur()
      }
      if (gesture.open) {
        closeMobileSider()
      } else {
        openMobileSider()
      }
    }

    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onMove, { passive: false })
    root.addEventListener('touchend', onEnd, { passive: false })
    root.addEventListener('touchcancel', clear)
    root.addEventListener('contextmenu', clear)
    return () => {
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', clear)
      root.removeEventListener('contextmenu', clear)
    }
  }, [enabled, frame])
}
