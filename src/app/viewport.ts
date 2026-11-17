import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { isStandaloneApp } from './install.js'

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
    const standalone = isStandaloneApp()
    const editable = 'textarea, input, [contenteditable="true"]'
    let layoutWidth = 0
    let fullHeight = 0
    let animationFrame = 0
    let settleTimer = 0
    let focusChangedAt = performance.now()
    let viewportResizedForFocus = false

    frame.toggleAttribute('data-standalone-viewport', standalone)
    const update = () => {
      // 双指缩放由浏览器处理。输入法收起前保留可见高度，即使输入框已经失焦。
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) {
        return
      }
      const layoutHeight = window.innerHeight
      const height = Math.floor(Math.min(layoutHeight, viewport?.height ?? layoutHeight))
      if (height <= 0) {
        return
      }
      if (layoutWidth !== window.innerWidth) {
        layoutWidth = window.innerWidth
        fullHeight = 0
      }
      fullHeight = Math.max(fullHeight, layoutHeight, height)
      const availableOffset = fullHeight - height
      let top = Math.max(0, viewport?.offsetTop ?? 0)
      let fallback = ''
      if (standalone) {
        const active = document.activeElement
        const editor = active?.getAttribute('data-keyboard-editor')
        const documentTop = Math.max(0, window.scrollY)
        // 独立窗口用文档坐标。键盘收起后有的 WebKit 版本仍保留上次的 offsetTop。
        const offset = Math.max(top, (viewport?.pageTop ?? documentTop) - documentTop)
        top = documentTop + Math.min(availableOffset, offset)
        if (documentTop && availableOffset < 8 && !active?.matches(editable)) {
          window.scrollTo({ top: 0, behavior: 'instant' })
          top = 0
        }
        if (editor && availableOffset >= 64) {
          viewportResizedForFocus = true
        }
        if (editor && !viewportResizedForFocus && performance.now() - focusChangedAt >= 210) {
          fallback = editor
        }
      }
      frame.style.setProperty('--app-viewport-height', `${height}px`)
      frame.style.setProperty('--app-viewport-top', `${top}px`)
      frame.toggleAttribute('data-compact-viewport', height <= 460 || Boolean(fallback))
      if (fallback) {
        frame.setAttribute('data-keyboard-fallback', fallback)
      } else {
        frame.removeAttribute('data-keyboard-fallback')
      }
    }
    const schedule = () => {
      cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(update)
    }
    const followKeyboard = () => {
      schedule()
      if (performance.now() - focusChangedAt < 650) {
        settleTimer = window.setTimeout(followKeyboard, 70)
      }
    }
    const onFocusChange = () => {
      clearTimeout(settleTimer)
      focusChangedAt = performance.now()
      viewportResizedForFocus = false
      // Safari 可能到动画结束才更新读数，也可能没有发出对应事件。
      followKeyboard()
    }

    update()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('pageshow', schedule)
    document.addEventListener('visibilitychange', schedule)
    document.addEventListener('focusin', onFocusChange)
    document.addEventListener('focusout', onFocusChange)
    return () => {
      cancelAnimationFrame(animationFrame)
      clearTimeout(settleTimer)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('pageshow', schedule)
      document.removeEventListener('visibilitychange', schedule)
      document.removeEventListener('focusin', onFocusChange)
      document.removeEventListener('focusout', onFocusChange)
      frame.style.removeProperty('--app-viewport-height')
      frame.style.removeProperty('--app-viewport-top')
      frame.removeAttribute('data-compact-viewport')
      frame.removeAttribute('data-standalone-viewport')
      frame.removeAttribute('data-keyboard-fallback')
    }
  }, [enabled])

  return frameRef
}
