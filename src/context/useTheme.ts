import { createContext, useContext, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

export type ThemeMode = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'interactup-theme'

export interface ThemeContextValue {
  theme: ThemeMode
  toggleTheme: (event?: MouseEvent<HTMLButtonElement>) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function readStoredTheme(): ThemeMode | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked; fall back to the device setting.
  }
  return null
}

export function getStartingTheme(): ThemeMode {
  const saved = readStoredTheme()
  if (saved) return saved
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

export function persistTheme(next: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // The theme still works for this visit.
  }
}

export function applyThemeTransition(
  next: ThemeMode,
  setTheme: (value: ThemeMode) => void,
  event?: MouseEvent<HTMLButtonElement>,
): void {
  persistTheme(next)

  if (typeof document === 'undefined') {
    setTheme(next)
    return
  }

  const calm =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const root = document.documentElement

  if (!document.startViewTransition || calm || !event) {
    root.dataset.theme = next
    setTheme(next)
    return
  }

  const box = event.currentTarget.getBoundingClientRect()
  root.style.setProperty('--reveal-x', `${box.left + box.width / 2}px`)
  root.style.setProperty('--reveal-y', `${box.top + box.height / 2}px`)

  document.startViewTransition(() => {
    root.dataset.theme = next
    flushSync(() => setTheme(next))
  })
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider')
  }
  return ctx
}
