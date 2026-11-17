import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'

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

/** Keep the editor in normal flow and size the conversation to the visible bottom edge. */
export const useChatViewport = (mobile: boolean, touch: boolean) => {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = ref.current
    if (!mobile || !frame) {
      return
    }
    const viewport = window.visualViewport
    const keyboard = (
      navigator as Navigator & {
        virtualKeyboard?: EventTarget & { boundingRect: DOMRectReadOnly }
      }
    ).virtualKeyboard
    let width = window.innerWidth
    let normalHeight = Math.min(viewport?.height ?? window.innerHeight, window.innerHeight)
    let editor: Element | null = null
    let keyboardReported = false
    let focusAt = 0
    let animation = 0
    let probe = 0

    const update = () => {
      const scale = viewport?.scale ?? 1
      if (Math.abs(scale - 1) > 0.03) {
        return
      }

      const layoutHeight = window.innerHeight
      const height = Math.min(viewport?.height ?? layoutHeight, layoutHeight)
      const keyboardRect = keyboard?.boundingRect
      const keyboardTop = keyboardRect && keyboardRect.height > 0 ? keyboardRect.top : Infinity
      if (width !== window.innerWidth) {
        width = window.innerWidth
        normalHeight = height
      }
      const textEntry = document.activeElement?.matches('textarea, input:not([type="file"])')
      if (!editor && height >= normalHeight - 70) {
        normalHeight = height
      }
      const measuredKeyboard = height < normalHeight - 70 || keyboardTop < height - 2
      const compact =
        measuredKeyboard &&
        Boolean(textEntry || frame.hasAttribute('data-chat-keyboard') || keyboardTop < height)
      if (editor && measuredKeyboard) {
        keyboardReported = true
      }
      // Some installed browsers miss or delay their first resize when a keyboard opens.
      const estimate = touch && editor && !keyboardReported && performance.now() - focusAt >= 140
      const usable = estimate ? Math.min(height, Math.max(118, normalHeight * 0.52)) : height
      const scrollTop = Math.max(0, window.scrollY)
      const visualShift = Math.max(
        viewport?.offsetTop ?? 0,
        (viewport?.pageTop ?? scrollTop) - scrollTop
      )
      const top = measuredKeyboard
        ? scrollTop + Math.min(Math.max(0, layoutHeight - height), Math.max(0, visualShift))
        : 0
      const bottom = Math.round(Math.min(top + usable, scrollTop + keyboardTop))
      if (bottom > 0) {
        frame.style.setProperty('--chat-visible-bottom', `${bottom}px`)
        frame.style.setProperty('--chat-available-height', `${bottom - top}px`)
      }
      frame.toggleAttribute('data-chat-keyboard', compact || Boolean(estimate))
    }

    const schedule = () => {
      cancelAnimationFrame(animation)
      animation = requestAnimationFrame(update)
    }
    const trackFocus = () => {
      const active = document.activeElement
      const next =
        active?.matches('[data-chat-editor]:not([disabled])') && frame.contains(active)
          ? active
          : null
      if (next !== editor) {
        editor = next
        keyboardReported = false
      }
      focusAt = performance.now()
      clearTimeout(probe)
      // Re-read during the transition even if the browser never fires a resize event.
      const sample = () => {
        schedule()
        if (performance.now() - focusAt < 750) {
          probe = window.setTimeout(sample, 60)
        }
      }
      sample()
    }
    const onFocusOut = () => {
      // Give the native keyboard and button click time to complete before restoring the dock.
      clearTimeout(probe)
      probe = window.setTimeout(trackFocus, 160)
    }
    const onFocusIn = (event: FocusEvent) => {
      if (
        !editor ||
        (event.target instanceof Element && event.target.matches('[data-chat-editor]'))
      ) {
        trackFocus()
      }
    }

    update()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    keyboard?.addEventListener('geometrychange', schedule)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('pageshow', trackFocus)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      cancelAnimationFrame(animation)
      clearTimeout(probe)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      keyboard?.removeEventListener('geometrychange', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('pageshow', trackFocus)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      frame.style.removeProperty('--chat-visible-bottom')
      frame.style.removeProperty('--chat-available-height')
      frame.removeAttribute('data-chat-keyboard')
    }
  }, [mobile, touch])

  return ref
}
