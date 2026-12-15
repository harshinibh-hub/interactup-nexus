import { useContext, useEffect, useState, type MouseEvent } from 'react'
import { Moon, Sun } from 'lucide-react'
import {
  ThemeContext,
  applyThemeTransition,
  getStartingTheme,
  type ThemeMode,
} from '../context/useTheme'

interface ThemeToggleProps {
  className?: string
  showTitle?: boolean
}

export default function ThemeToggle({
  className = 'nav-round',
  showTitle = false,
}: ThemeToggleProps) {
  const ctx = useContext(ThemeContext)
  const [localTheme, setLocalTheme] = useState<ThemeMode>(getStartingTheme)

  useEffect(() => {
    if (ctx) return
    document.documentElement.dataset.theme = localTheme
  }, [ctx, localTheme])

  const theme = ctx ? ctx.theme : localTheme
  const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (ctx) {
      ctx.toggleTheme(event)
      return
    }
    const next: ThemeMode = localTheme === 'light' ? 'dark' : 'light'
    applyThemeTransition(next, setLocalTheme, event)
  }

  return (
    <button
      type="button"
      className={className}
      onClick={handleClick}
      aria-label={label}
      title={showTitle ? label : undefined}
    >
      {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  )
}
