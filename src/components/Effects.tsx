import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import './effects.css'

type Ripple = { id: number; x: number; y: number }

// A soft airy "whoosh": filtered noise that rises and fades away.
function playWhoosh(ctx: AudioContext) {
  const length = 0.7
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  const now = ctx.currentTime
  const noise = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const volume = ctx.createGain()

  noise.buffer = buffer
  filter.type = 'bandpass'
  filter.Q.value = 0.8
  filter.frequency.setValueAtTime(250, now)
  filter.frequency.exponentialRampToValueAtTime(1400, now + length * 0.6)
  filter.frequency.exponentialRampToValueAtTime(500, now + length)
  volume.gain.setValueAtTime(0.001, now)
  volume.gain.exponentialRampToValueAtTime(0.12, now + length * 0.45)
  volume.gain.exponentialRampToValueAtTime(0.001, now + length)

  noise.connect(filter).connect(volume).connect(ctx.destination)
  noise.start(now)
}

// Section transitions, the transition sound, and water ripples on click.
function Effects() {
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [soundOn, setSoundOn] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const nextId = useRef(0)

  // Each section glides in as it arrives on screen, and resets once it has left.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const sections = document.querySelectorAll('main > section:not(.hero), main > footer')
    const enter = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('seen')
        }),
      { rootMargin: '0px 0px -15% 0px' },
    )
    const leave = new IntersectionObserver((entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) entry.target.classList.remove('seen')
      }),
    )

    sections.forEach((section) => {
      section.classList.add('reveal')
      enter.observe(section)
      leave.observe(section)
    })

    return () => {
      enter.disconnect()
      leave.disconnect()
      sections.forEach((section) => section.classList.remove('reveal', 'seen'))
    }
  }, [])

  // Menu links and buttons cross-fade to their section instead of scrolling past everything.
  useEffect(() => {
    const goTo = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href^="#"]')
      const hash = link?.getAttribute('href')
      const target = hash ? document.getElementById(hash.slice(1)) : null
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!hash || !target || calm || !document.startViewTransition) return

      event.preventDefault()
      const root = document.documentElement
      root.classList.add('page-change')
      const transition = document.startViewTransition(() => {
        history.pushState(null, '', hash)
        target.scrollIntoView({ behavior: 'instant' })
      })
      void transition.finished.finally(() => root.classList.remove('page-change'))
    }

    document.addEventListener('click', goTo)
    return () => document.removeEventListener('click', goTo)
  }, [])

  // Play the sound when a different section reaches the middle of the screen.
  useEffect(() => {
    if (!soundOn) return

    const sections = [...document.querySelectorAll('main > section, main > footer')]
    const current = () =>
      sections.filter((s) => s.getBoundingClientRect().top <= window.innerHeight / 2).length
    let last = current()
    let playedAt = 0

    const onScroll = () => {
      const now = current()
      if (now === last) return
      last = now
      if (audio.current && performance.now() - playedAt > 500) {
        playedAt = performance.now()
        playWhoosh(audio.current)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [soundOn])

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      // event.detail is 0 for keyboard clicks, which have no pointer position.
      if (!calm && event.detail > 0) {
        const id = nextId.current++
        setRipples((list) => [...list, { id, x: event.clientX, y: event.clientY }])
      }
    }

    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [])

  const toggleSound = () => {
    audio.current ??= new AudioContext()
    void audio.current.resume()
    if (!soundOn) playWhoosh(audio.current)
    setSoundOn(!soundOn)
  }

  return (
    <>
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="ripple"
          aria-hidden="true"
          style={{ left: ripple.x, top: ripple.y }}
          onAnimationEnd={() =>
            setRipples((list) => list.filter((item) => item.id !== ripple.id))
          }
        />
      ))}

      <button
        type="button"
        className="sound-toggle"
        onClick={toggleSound}
        aria-pressed={soundOn}
        aria-label="Transition sounds"
      >
        {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
    </>
  )
}

export default Effects
