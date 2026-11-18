import { useEffect, type RefObject } from 'react'
import { closeMobileSider, openMobileSider, useMobileSider } from './mobileSiderState.js'

const editable = 'input, textarea, select, [contenteditable], [role="slider"]'
const excluded = editable + ', button, a, [data-file-picker]'

export const useMobileHistorySwipe = (frame: RefObject<HTMLDivElement>, enabled: boolean) => {
  useEffect(() => {
    const root = frame.current
    if (!enabled || !root) {
      return
    }
    const drawer = root.querySelector<HTMLElement>('[data-history-drawer]')
    if (!drawer) {
      return
    }
    let drawerWidth = drawer.offsetWidth
    const size = new ResizeObserver(() => {
      drawerWidth = drawer.offsetWidth
    })
    size.observe(drawer)
    let gesture: {
      id: number
      x: number
      y: number
      open: boolean
      width: number
      dragging: boolean
      offset: number
    } | null = null
    let frameId = 0
    let settleTimer = 0
    let suppressClickUntil = 0

    const clear = () => {
      gesture = null
      cancelAnimationFrame(frameId)
      frameId = 0
      root.removeAttribute('data-history-dragging')
      drawer.style.removeProperty('transform')
    }
    const start = (event: PointerEvent) => {
      const { target, clientX, clientY } = event
      if (!event.isPrimary) {
        clear()
        return
      }
      if (
        event.pointerType !== 'touch' ||
        !(target instanceof Element) ||
        target.closest(excluded) ||
        clientX < 10 ||
        clientX > window.innerWidth - 10 ||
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
      if (target.closest('.markdown-table-wrapper, pre, .katex-display')) {
        return
      }
      const width = drawerWidth
      if (width) {
        gesture = {
          id: event.pointerId,
          x: clientX,
          y: clientY,
          open,
          width,
          dragging: false,
          offset: open ? 0 : -width,
        }
      }
    }
    const move = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) {
        return
      }
      const dx = event.clientX - gesture.x
      const dy = Math.abs(event.clientY - gesture.y)
      if (!gesture.dragging) {
        if (dy > 8 && dy >= Math.abs(dx)) {
          clear()
          return
        }
        const distance = dx * (gesture.open ? -1 : 1)
        if (distance < -8) {
          clear()
          return
        }
        if (distance < 8 || distance < dy * 1.25) {
          return
        }
        gesture.dragging = true
        root.setAttribute('data-history-dragging', '')
        root.setPointerCapture(event.pointerId)
      }
      gesture.offset = Math.max(
        -gesture.width,
        Math.min(0, (gesture.open ? 0 : -gesture.width) + dx)
      )
      if (!frameId) {
        frameId = requestAnimationFrame(() => {
          frameId = 0
          if (gesture) {
            drawer.style.transform = `translate3d(${gesture.offset}px, 0, 0)`
          }
        })
      }
    }
    const stop = (event: PointerEvent) => {
      const current = gesture
      if (
        !current ||
        current.id !== event.pointerId ||
        (event.type === 'lostpointercapture' && event.target !== root)
      ) {
        return
      }
      if (current.dragging) {
        suppressClickUntil = performance.now() + 280
        root.setAttribute('data-history-settling', '')
        window.clearTimeout(settleTimer)
        settleTimer = window.setTimeout(() => root.removeAttribute('data-history-settling'), 100)
        const distance = (event.clientX - current.x) * (current.open ? -1 : 1)
        if (event.type === 'pointerup' && distance >= 34) {
          const active = document.activeElement
          if (active instanceof HTMLElement && root.contains(active) && active.matches(editable)) {
            active.blur()
          }
          if (current.open) {
            closeMobileSider()
          } else {
            openMobileSider()
          }
        }
      }
      clear()
    }
    const preventDragClick = (event: MouseEvent) => {
      if (event.target === root && performance.now() < suppressClickUntil) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    root.addEventListener('pointerdown', start)
    root.addEventListener('pointermove', move, { passive: true })
    root.addEventListener('pointerup', stop)
    root.addEventListener('pointercancel', stop)
    root.addEventListener('lostpointercapture', stop)
    root.addEventListener('click', preventDragClick, true)
    return () => {
      clear()
      size.disconnect()
      window.clearTimeout(settleTimer)
      root.removeAttribute('data-history-settling')
      root.removeEventListener('pointerdown', start)
      root.removeEventListener('pointermove', move)
      root.removeEventListener('pointerup', stop)
      root.removeEventListener('pointercancel', stop)
      root.removeEventListener('lostpointercapture', stop)
      root.removeEventListener('click', preventDragClick, true)
    }
  }, [enabled, frame])
}
