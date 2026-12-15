import { useEffect, useRef, useState } from 'react'
import { PAGE_SECTIONS } from '../lib/pages'
import { PROGRAMMATIC_SCROLL_EVENT, replaceHashSilently } from '../lib/router'

export interface ScrollSectionConfig {
  id: string
  navId: string
}

export const LANDING_SECTIONS: ScrollSectionConfig[] = PAGE_SECTIONS['/']

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function scrollToSectionElement(
  sectionId: string,
  behavior: ScrollBehavior,
): void {
  if (typeof window === 'undefined') return
  if (!sectionId || sectionId === 'home') {
    window.scrollTo({ top: 0, behavior })
    return
  }
  const target = document.getElementById(sectionId)
  if (target) {
    target.scrollIntoView({ behavior, block: 'start' })
  } else {
    window.scrollTo({ top: 0, behavior })
  }
}

export function useScrollSpy(
  page = '/',
  customSections?: ScrollSectionConfig[],
): {
  activeNavId: string
  activeSectionId: string
  notifyProgrammaticNavigation: (sectionId: string) => void
} {
  const sections = customSections ?? PAGE_SECTIONS[page] ?? LANDING_SECTIONS
  const firstSectionId = sections[0]?.id ?? 'home'

  const getStartingId = () => {
    if (typeof window === 'undefined') return firstSectionId
    const hashId = window.location.hash.replace(/^#/, '')
    return hashId && sections.some((s) => s.id === hashId) ? hashId : firstSectionId
  }

  const [spyState, setSpyState] = useState<{ page: string; sectionId: string }>(() => ({
    page,
    sectionId: getStartingId(),
  }))
  const activeSectionId = spyState.page === page ? spyState.sectionId : getStartingId()

  const sectionToNav = new Map(sections.map((s) => [s.id, s.navId]))
  const sectionOrder = new Map(sections.map((s, idx) => [s.id, idx]))

  const lockUntilRef = useRef<number>(0)
  const debounceTimerRef = useRef<number | null>(null)
  const activeSectionRef = useRef<string>(activeSectionId)
  const userScrolledRef = useRef<boolean>(false)

  const lockProgrammaticScroll = (durationMs = 850) => {
    lockUntilRef.current = Date.now() + durationMs
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
  }

  const applyActiveSection = (sectionId: string, syncUrl: boolean) => {
    if (activeSectionRef.current !== sectionId) {
      activeSectionRef.current = sectionId
      setSpyState({ page, sectionId })
    }
    if (syncUrl) {
      replaceHashSilently(sectionId)
    }
  }

  const notifyProgrammaticNavigation = (sectionId: string) => {
    if (!sectionId) return
    lockProgrammaticScroll()
    applyActiveSection(sectionId, false)
  }

  useEffect(() => {
    if (typeof window === 'undefined') return

    activeSectionRef.current = getStartingId()
    userScrolledRef.current = window.scrollY > 24

    // Home page consistently exposes #home in the URL when at the top without a hash.
    if (page === '/' && !window.location.hash && !window.location.search.includes('role=')) {
      replaceHashSilently('home')
    }

    const elements = sections
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null)

    if (elements.length === 0) return

    const visibleEntries = new Map<string, IntersectionObserverEntry>()

    const chooseActiveSection = (): string | null => {
      if (window.scrollY <= 24) {
        return firstSectionId
      }

      const doc = document.documentElement
      if (
        doc.scrollHeight > window.innerHeight &&
        window.innerHeight + window.scrollY >= doc.scrollHeight - 24
      ) {
        for (let i = sections.length - 1; i >= 0; i--) {
          const el = document.getElementById(sections[i].id)
          if (el) {
            const rect = el.getBoundingClientRect()
            if (rect.top < window.innerHeight && rect.bottom > 0) {
              return sections[i].id
            }
          }
        }
      }

      const intersecting = Array.from(visibleEntries.values()).filter(
        (entry) => entry.isIntersecting && entry.intersectionRect.height > 0,
      )

      if (intersecting.length > 0) {
        intersecting.sort((a, b) => {
          const heightDiff = b.intersectionRect.height - a.intersectionRect.height
          if (Math.abs(heightDiff) > 48) return heightDiff

          const aDist = Math.abs(a.boundingClientRect.top - 88)
          const bDist = Math.abs(b.boundingClientRect.top - 88)
          if (Math.abs(aDist - bDist) > 20) return aDist - bDist

          return (
            (sectionOrder.get(a.target.id) ?? 0) -
            (sectionOrder.get(b.target.id) ?? 0)
          )
        })
        return intersecting[0].target.id
      }

      // When scrolling across non-id strips (like NumbersStrip below Hero),
      // pick the latest section whose top is above the navbar marker.
      const marker = 128
      let fallback: string | null = null
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= marker) {
          fallback = el.id
        }
      }
      return fallback ?? elements[0].id
    }

    const scheduleSync = () => {
      if (Date.now() < lockUntilRef.current) return
      const candidate = chooseActiveSection()
      if (!candidate || candidate === activeSectionRef.current) return

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null
        if (Date.now() < lockUntilRef.current) return
        const settled = chooseActiveSection()
        if (settled && settled !== activeSectionRef.current) {
          const shouldSyncHash = page === '/' || userScrolledRef.current || Boolean(window.location.hash)
          applyActiveSection(settled, shouldSyncHash)
        }
      }, 110)
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                visibleEntries.set(entry.target.id, entry)
              }
              if (userScrolledRef.current || page === '/') {
                scheduleSync()
              }
            },
            {
              root: null,
              rootMargin: '-88px 0px -35% 0px',
              threshold: [0, 0.1, 0.25, 0.5, 0.75],
            },
          )
        : null

    elements.forEach((el) => observer?.observe(el))

    const handleProgrammaticScroll = (event: Event) => {
      const targetId = (event as CustomEvent<{ sectionId?: string }>).detail?.sectionId
      if (targetId && sections.some((s) => s.id === targetId)) {
        lockProgrammaticScroll(prefersReducedMotion() ? 150 : 850)
        applyActiveSection(targetId, false)
      } else {
        lockProgrammaticScroll(prefersReducedMotion() ? 150 : 850)
      }
    }

    const handleManualInteraction = () => {
      userScrolledRef.current = true
      if (Date.now() < lockUntilRef.current) {
        lockUntilRef.current = 0
      }
    }

    const handleScrollBoundary = () => {
      if (window.scrollY > 24) {
        userScrolledRef.current = true
      }
      if (Date.now() < lockUntilRef.current) return
      if (
        window.scrollY <= 24 ||
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24
      ) {
        scheduleSync()
      }
    }

    const handleScrollEnd = () => {
      lockUntilRef.current = 0
      if (userScrolledRef.current || page === '/') {
        scheduleSync()
      }
    }

    const handleKeyManualScroll = (event: KeyboardEvent) => {
      if (
        ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(
          event.key,
        )
      ) {
        handleManualInteraction()
      }
    }

    window.addEventListener(PROGRAMMATIC_SCROLL_EVENT, handleProgrammaticScroll)
    window.addEventListener('wheel', handleManualInteraction, { passive: true })
    window.addEventListener('touchstart', handleManualInteraction, { passive: true })
    window.addEventListener('keydown', handleKeyManualScroll, { passive: true })
    window.addEventListener('scroll', handleScrollBoundary, { passive: true })
    window.addEventListener('scrollend', handleScrollEnd, { passive: true })

    return () => {
      observer?.disconnect()
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      window.removeEventListener(PROGRAMMATIC_SCROLL_EVENT, handleProgrammaticScroll)
      window.removeEventListener('wheel', handleManualInteraction)
      window.removeEventListener('touchstart', handleManualInteraction)
      window.removeEventListener('keydown', handleKeyManualScroll)
      window.removeEventListener('scroll', handleScrollBoundary)
      window.removeEventListener('scrollend', handleScrollEnd)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  const activeNavId = sectionToNav.get(activeSectionId) ?? page
  return { activeNavId, activeSectionId, notifyProgrammaticNavigation }
}
