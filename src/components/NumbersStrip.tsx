import { useEffect, useRef, useState } from 'react'
import { initiatives } from '../data/initiatives'

// Member and campus figures are the ones published on interactup.in.
const stats = [
  { value: 6000, suffix: '+', label: 'Community members' },
  { value: 45, suffix: '+', label: 'Campuses' },
  { value: initiatives.length, suffix: '', label: 'Initiatives' },
]

function NumbersStrip() {
  const ref = useRef<HTMLElement>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    let frame = 0

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const start = performance.now()
      const tick = (now: number) => {
        const t = calm ? 1 : Math.min((now - start) / 1600, 1)
        setProgress(1 - (1 - t) ** 3)
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })

    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <section className="numbers-strip" ref={ref} aria-label="InteractUp in numbers">
      {stats.map((stat) => (
        <div key={stat.label}>
          <strong>
            {Math.round(stat.value * progress).toLocaleString('en-IN')}
            {stat.suffix}
          </strong>
          <span>{stat.label}</span>
        </div>
      ))}
    </section>
  )
}

export default NumbersStrip
