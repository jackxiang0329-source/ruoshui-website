import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'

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

const preventPageScroll = (event: TouchEvent) => {
  if (event.touches.length !== 1) {
    return
  }
  for (
    let element = event.target instanceof Element ? event.target : null;
    element && element !== document.body;
    element = element.parentElement
  ) {
    const style = getComputedStyle(element)
    const scrollsY =
      /auto|scroll/.test(style.overflowY) && element.scrollHeight > element.clientHeight
    const scrollsX =
      /auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth
    if (scrollsY || scrollsX) {
      return
    }
  }
  event.preventDefault()
}

/** 阻止移动端整页滚动，保留内部可滚动区域的滚动和双指缩放。 */
export const usePreventPageScroll = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled) {
      return
    }
    document.addEventListener('touchmove', preventPageScroll, { passive: false })
    return () => document.removeEventListener('touchmove', preventPageScroll)
  }, [enabled])
}

/** 移动端页面跟随视觉视口，键盘弹出后顶栏和输入框仍留在可见区域。 */
export const useMobileViewport = (enabled: boolean) => {
  const frameRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!enabled || !frame) {
      return
    }
    const viewport = window.visualViewport
    let animationFrame = 0
    let settleTimer = 0
    const update = () => {
      // 双指缩放由浏览器处理。输入法收起前保留可见高度，即使输入框已经失焦。
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) {
        return
      }
      const height = Math.floor(viewport?.height ?? window.innerHeight)
      if (height <= 0) {
        return
      }
      frame.style.setProperty('--app-viewport-height', `${height}px`)
      frame.style.setProperty('--app-viewport-top', `${Math.max(0, viewport?.offsetTop ?? 0)}px`)
      frame.toggleAttribute('data-compact-viewport', height <= 460)
    }
    const schedule = () => {
      cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(update)
    }
    const onFocusChange = () => {
      schedule()
      // 某些移动浏览器在键盘动画结束后才更新视口读数。
      clearTimeout(settleTimer)
      settleTimer = window.setTimeout(schedule, 550)
    }

    update()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', onFocusChange)
    document.addEventListener('focusout', onFocusChange)
    return () => {
      cancelAnimationFrame(animationFrame)
      clearTimeout(settleTimer)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', onFocusChange)
      document.removeEventListener('focusout', onFocusChange)
      frame.style.removeProperty('--app-viewport-height')
      frame.style.removeProperty('--app-viewport-top')
      frame.removeAttribute('data-compact-viewport')
    }
  }, [enabled])

  return frameRef
}
