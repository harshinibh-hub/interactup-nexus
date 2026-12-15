import { useEffect, useRef, useState } from 'react'

export interface ScrollSectionConfig {
  id: string
  navId: string
}

export const LANDING_SECTIONS: ScrollSectionConfig[] = [
  { id: 'home', navId: 'home' },
  { id: 'about', navId: 'home' },
  { id: 'ecosystem', navId: 'ecosystem' },
  { id: 'pathway-compass', navId: 'ecosystem' },
  { id: 'immersion', navId: 'immersion' },
  { id: 'brands', navId: 'immersion' },
  { id: 'projects', navId: 'projects' },
  { id: 'community', navId: 'community' },
  { id: 'contact', navId: 'community' },
]

const SECTION_TO_NAV = new Map(LANDING_SECTIONS.map((s) => [s.id, s.navId]))
const SECTION_ORDER = new Map(LANDING_SECTIONS.map((s, idx) => [s.id, idx]))

function mapSectionToNav(sectionId: string): string {
  return SECTION_TO_NAV.get(sectionId) ?? 'home'
}

function getInitialNavId(): string {
  if (typeof window === 'undefined') return 'home'
  const hashId = window.location.hash.replace(/^#/, '')
  return hashId ? mapSectionToNav(hashId) : 'home'
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function replaceUrlHash(sectionId: string): void {
  const nextHash = `#${sectionId}`
  if (window.location.hash === nextHash) return
  const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`
  window.history.replaceState(window.history.state, '', nextUrl)
}

export function useScrollSpy(sections: ScrollSectionConfig[] = LANDING_SECTIONS): {
  activeNavId: string
  activeSectionId: string
  notifyProgrammaticNavigation: (sectionId: string) => void
} {
  const [activeSectionId, setActiveSectionId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'home'
    const hashId = window.location.hash.replace(/^#/, '')
    return hashId && SECTION_TO_NAV.has(hashId) ? hashId : 'home'
  })
  const [activeNavId, setActiveNavId] = useState<string>(getInitialNavId)

  const lockUntilRef = useRef<number>(0)
  const debounceTimerRef = useRef<number | null>(null)
  const activeSectionRef = useRef<string>(activeSectionId)

  useEffect(() => {
    activeSectionRef.current = activeSectionId
  }, [activeSectionId])

  const lockProgrammaticScroll = (durationMs = 850) => {
    lockUntilRef.current = Date.now() + durationMs
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
  }

  const applyActiveSection = (sectionId: string, syncUrl: boolean) => {
    const navId = mapSectionToNav(sectionId)
    if (activeSectionRef.current !== sectionId) {
      activeSectionRef.current = sectionId
      setActiveSectionId(sectionId)
    }
    setActiveNavId(navId)
    if (syncUrl) {
      replaceUrlHash(sectionId)
    }
  }

  const notifyProgrammaticNavigation = (sectionId: string) => {
    if (!sectionId) return
    lockProgrammaticScroll()
    applyActiveSection(sectionId, false)
  }

  useEffect(() => {
    if (typeof window === 'undefined') return

    const elements = sections
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null)

    if (elements.length === 0) return

    const visibleEntries = new Map<string, IntersectionObserverEntry>()

    const chooseActiveSection = (): string | null => {
      if (window.scrollY <= 24 && document.getElementById('home')) {
        return 'home'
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
          if (Math.abs(heightDiff) > 40) return heightDiff

          const aDist = Math.abs(a.boundingClientRect.top - 88)
          const bDist = Math.abs(b.boundingClientRect.top - 88)
          if (Math.abs(aDist - bDist) > 16) return aDist - bDist

          return (
            (SECTION_ORDER.get(a.target.id) ?? 0) -
            (SECTION_ORDER.get(b.target.id) ?? 0)
          )
        })
        return intersecting[0].target.id
      }

      // Fallback when scrolling between spaced sections: choose last section above marker.
      const marker = 120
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
          applyActiveSection(settled, true)
        }
      }, 90)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleEntries.set(entry.target.id, entry)
        }
        scheduleSync()
      },
      {
        root: null,
        rootMargin: '-88px 0px -35% 0px',
        threshold: [0, 0.1, 0.25, 0.5, 0.75],
      },
    )

    elements.forEach((el) => observer.observe(el))

    const scrollToSectionId = (sectionId: string, behavior: ScrollBehavior) => {
      if (!sectionId || sectionId === 'home') {
        lockProgrammaticScroll(behavior === 'instant' ? 150 : 850)
        applyActiveSection('home', false)
        if (sectionId === 'home') {
          document.getElementById('home')?.scrollIntoView({ behavior, block: 'start' })
        } else {
          window.scrollTo({ top: 0, behavior })
        }
        return
      }
      const target = document.getElementById(sectionId)
      if (!target) return
      lockProgrammaticScroll(behavior === 'instant' ? 150 : 850)
      applyActiveSection(sectionId, false)
      target.scrollIntoView({ behavior, block: 'start' })
    }

    // Direct URL hash support on initial load
    const initialHash = window.location.hash.replace(/^#/, '')
    if (initialHash && document.getElementById(initialHash)) {
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
      requestAnimationFrame(() => scrollToSectionId(initialHash, behavior))
    }

    // Intercept anchor clicks in capture phase so programmatic scroll lock precedes Effects.tsx
    const handleAnchorClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest('a[href^="#"]')
      const href = anchor?.getAttribute('href')
      if (!href || href.length <= 1) return
      const targetId = href.slice(1)
      if (!document.getElementById(targetId)) return
      lockProgrammaticScroll()
      applyActiveSection(targetId, false)
    }

    const handleHashNavigation = () => {
      const targetId = window.location.hash.replace(/^#/, '')
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
      scrollToSectionId(targetId || 'home', behavior)
    }

    const handleManualInteraction = () => {
      // Release programmatic lock early if the user actively scrolls manually.
      if (Date.now() < lockUntilRef.current) {
        lockUntilRef.current = 0
      }
    }

    const handleScrollBoundary = () => {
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
      scheduleSync()
    }

    document.addEventListener('click', handleAnchorClick, { capture: true })
    window.addEventListener('popstate', handleHashNavigation)
    window.addEventListener('hashchange', handleHashNavigation)
    window.addEventListener('wheel', handleManualInteraction, { passive: true })
    window.addEventListener('touchstart', handleManualInteraction, { passive: true })
    window.addEventListener('scroll', handleScrollBoundary, { passive: true })
    window.addEventListener('scrollend', handleScrollEnd, { passive: true })

    return () => {
      observer.disconnect()
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      document.removeEventListener('click', handleAnchorClick, { capture: true })
      window.removeEventListener('popstate', handleHashNavigation)
      window.removeEventListener('hashchange', handleHashNavigation)
      window.removeEventListener('wheel', handleManualInteraction)
      window.removeEventListener('touchstart', handleManualInteraction)
      window.removeEventListener('scroll', handleScrollBoundary)
      window.removeEventListener('scrollend', handleScrollEnd)
    }
  }, [sections])

  return { activeNavId, activeSectionId, notifyProgrammaticNavigation }
}
