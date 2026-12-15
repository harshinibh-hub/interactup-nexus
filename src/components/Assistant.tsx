import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import './assistant.css'

// What the little guide says when each section comes on screen.
const TIPS: Record<string, string> = {
  home: 'Hi, I am Uppy! Scroll and I will come along.',
  explore: 'Pick a page to explore.',
  ecosystem: 'Filter the initiatives to find yours.',
  'pathway-compass': 'Answer three questions to get a roadmap.',
  immersion: 'Move the sliders to plan your cohort.',
  projects: 'Open a track to see what it involves.',
  brands: 'Want to collaborate? Start here.',
  community: 'Find your people here.',
  streak: 'Try the demo. A loss will not reset you!',
  announcements: 'Official news will show up here.',
  contact: 'Tell us what you have in mind.',
}

export default function Assistant({ page }: { page: string }) {
  const bot = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState('')
  const [hidden, setHidden] = useState(false)

  // Travel down the screen as the page scrolls, and lean into the movement.
  useEffect(() => {
    let frame = 0
    let last = window.scrollY
    let settle = 0

    const update = () => {
      const node = bot.current
      if (!node) return
      const room = document.documentElement.scrollHeight - window.innerHeight
      const progress = room > 0 ? Math.min(window.scrollY / room, 1) : 0
      const speed = Math.max(-18, Math.min(18, (window.scrollY - last) * 0.5))
      last = window.scrollY
      const travel = Math.max(window.innerHeight - 220, 0)
      const sway = Math.sin(progress * Math.PI * 6) * 14
      node.style.transform = `translate3d(${-Math.abs(sway)}px, ${progress * travel}px, 0) rotate(${speed}deg)`
    }

    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
      window.clearTimeout(settle)
      settle = window.setTimeout(update, 120)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [page, hidden])

  // Change the tip to match the section in the middle of the screen.
  useEffect(() => {
    if (!window.IntersectionObserver) return
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting && TIPS[entry.target.id]) setTip(TIPS[entry.target.id])
        }),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    document.querySelectorAll('main section[id]').forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [page])

  // Speech bubbles fade after a few seconds so they never stay in the way.
  useEffect(() => {
    if (!tip) return
    const timer = window.setTimeout(() => setTip(''), 4500)
    return () => window.clearTimeout(timer)
  }, [tip])

  if (hidden) return null

  return (
    <div className="assistant" ref={bot}>
      {tip && (
        <p className="assistant-bubble" key={tip} role="status">
          {tip}
        </p>
      )}
      <button
        type="button"
        className="assistant-bot"
        aria-label="Guide: back to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <span className="assistant-antenna" />
        <span className="assistant-face">
          <i />
          <i />
        </span>
      </button>
      <button type="button" className="assistant-close" aria-label="Hide guide" onClick={() => setHidden(true)}>
        <X size={11} />
      </button>
    </div>
  )
}
