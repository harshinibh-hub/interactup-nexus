import { useMemo, useSyncExternalStore } from 'react'

export interface RouterLocation {
  pathname: string
  search: string
  hash: string
}

const NAVIGATE_EVENT = 'interactup:navigate'
export const PROGRAMMATIC_SCROLL_EVENT = 'interactup:programmatic-scroll'

let handledScrollNonce = 0
let consumedScrollNonce = 0

export function notifyScrollSpyProgrammatic(sectionId: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(PROGRAMMATIC_SCROLL_EVENT, { detail: { sectionId } }),
    )
  }
}

export function markProgrammaticScrollHandled(sectionId: string): void {
  handledScrollNonce += 1
  notifyScrollSpyProgrammatic(sectionId)
}

export function consumeHandledScroll(): boolean {
  if (consumedScrollNonce !== handledScrollNonce) {
    consumedScrollNonce = handledScrollNonce
    return true
  }
  return false
}

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/index.html') return '/'
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed || '/'
}

function getLocationKey(): string {
  if (typeof window === 'undefined') return '/||'
  return `${normalizePathname(window.location.pathname)}|${window.location.search}|${window.location.hash}`
}

function subscribeLocation(callback: () => void): () => void {
  window.addEventListener('popstate', callback)
  window.addEventListener('hashchange', callback)
  window.addEventListener(NAVIGATE_EVENT, callback)
  return () => {
    window.removeEventListener('popstate', callback)
    window.removeEventListener('hashchange', callback)
    window.removeEventListener(NAVIGATE_EVENT, callback)
  }
}

export function replaceHashSilently(sectionId: string): void {
  if (typeof window === 'undefined') return
  const nextHash = sectionId.startsWith('#') ? sectionId : `#${sectionId}`
  if (window.location.hash === nextHash) return
  const nextUrl = `${normalizePathname(window.location.pathname)}${window.location.search}${nextHash}`
  window.history.replaceState(window.history.state, '', nextUrl)
}

export function getLocationSnapshot(): RouterLocation {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '', hash: '' }
  }
  return {
    pathname: normalizePathname(window.location.pathname),
    search: window.location.search,
    hash: window.location.hash,
  }
}

export function navigate(
  to: string,
  options: { replace?: boolean; scrollTop?: boolean } = {},
): void {
  if (typeof window === 'undefined') return
  const targetUrl = new URL(to, window.location.origin)
  const nextPath = `${normalizePathname(targetUrl.pathname)}${targetUrl.search}${targetUrl.hash}`
  const currentPath = `${normalizePathname(window.location.pathname)}${window.location.search}${window.location.hash}`

  if (nextPath !== currentPath) {
    if (options.replace) {
      window.history.replaceState(window.history.state, '', nextPath)
    } else {
      window.history.pushState(window.history.state, '', nextPath)
    }
  }

  window.dispatchEvent(new Event(NAVIGATE_EVENT))
  if (options.scrollTop !== false && !targetUrl.hash) {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
}

export function useLocation(): RouterLocation {
  const key = useSyncExternalStore(
    subscribeLocation,
    getLocationKey,
    () => '/||',
  )

  return useMemo(() => {
    const [pathname = '/', search = '', hash = ''] = key.split('|')
    return { pathname, search, hash }
  }, [key])
}
