import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import './effects.css'

type Ripple = { id: number; x: number; y: number }

function playDrop(ctx: AudioContext) {
  const tone = ctx.createOscillator()
  const volume = ctx.createGain()
  const now = ctx.currentTime

  tone.frequency.setValueAtTime(700, now)
  tone.frequency.exponentialRampToValueAtTime(300, now + 0.15)
  volume.gain.setValueAtTime(0.08, now)
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.2)

  tone.connect(volume).connect(ctx.destination)
  tone.start(now)
  tone.stop(now + 0.2)
}

// Water ripples on click, plus an optional sound (off until the visitor turns it on).
function Effects() {
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [soundOn, setSoundOn] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const nextId = useRef(0)

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      // event.detail is 0 for keyboard clicks, which have no pointer position.
      if (!calm && event.detail > 0) {
        const id = nextId.current++
        setRipples((list) => [...list, { id, x: event.clientX, y: event.clientY }])
      }

      if (soundOn && audio.current) playDrop(audio.current)
    }

    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [soundOn])

  const toggleSound = () => {
    audio.current ??= new AudioContext()
    void audio.current.resume()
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
        aria-label="Click sounds"
      >
        {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
    </>
  )
}

export default Effects
