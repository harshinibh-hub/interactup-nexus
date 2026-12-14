import { useEffect, useRef } from 'react'

type Point = [number, number, number]

// A wireframe icosahedron: 12 corners, with edges between the nearest ones.
const g = (1 + Math.sqrt(5)) / 2
const corners: Point[] = [-1, 1].flatMap((a) =>
  [-g, g].flatMap((b): Point[] => [[0, a, b], [a, b, 0], [b, 0, a]]),
)
const edges = corners.flatMap((p, i) =>
  corners.flatMap((q, j) =>
    j > i && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2.1 ? [[i, j]] : [],
  ),
)

const colors = ['#e04f26', '#e37c78', '#f0a58f', '#7fa891', '#e9b44c']

function rotate([x, y, z]: Point, a: number, b: number): Point {
  const x1 = x * Math.cos(a) - z * Math.sin(a)
  const z1 = x * Math.sin(a) + z * Math.cos(a)
  return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)]
}

// 3D shapes drifting behind the page, and confetti that falls while you scroll.
function Background() {
  const backRef = useRef<HTMLCanvasElement>(null)
  const frontRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const back = backRef.current
    const front = frontRef.current
    const bg = back?.getContext('2d')
    const fg = front?.getContext('2d')
    if (!back || !front || !bg || !fg) return

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let mouseX = 0
    let mouseY = 0
    let lastScroll = window.scrollY
    let frame = 0

    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random(),
    }))
    let confetti: {
      x: number; y: number; vx: number; vy: number
      spin: number; size: number; life: number; color: string
    }[] = []

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const ratio = Math.min(window.devicePixelRatio, 2)
      for (const [canvas, ctx] of [[back, bg], [front, fg]] as const) {
        canvas.width = width * ratio
        canvas.height = height * ratio
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      }
    }

    const draw = (time: number) => {
      const t = time / 1000
      const scroll = window.scrollY
      bg.clearRect(0, 0, width, height)
      fg.clearRect(0, 0, width, height)

      // Depth field: nearer dots are bigger and move more.
      for (const star of stars) {
        const depth = 0.3 + star.z
        const x = width / 2 + star.x * width * 0.55 + mouseX * depth * 30
        const y = (((star.y + 1) * height * 0.5 - scroll * depth * 0.15) % height + height) % height
        bg.globalAlpha = 0.15 + star.z * 0.3
        bg.fillStyle = '#e04f26'
        bg.beginPath()
        bg.arc(x, y, depth * 2, 0, Math.PI * 2)
        bg.fill()
      }

      const shapes = [
        { x: 0.88, y: 0.3, size: 90, speed: 0.25 },
        { x: 0.08, y: 0.72, size: 60, speed: -0.35 },
        { x: 0.55, y: 0.9, size: 38, speed: 0.5 },
      ]
      bg.strokeStyle = '#e37c78'
      bg.lineWidth = 1.2
      for (const shape of shapes) {
        const spun = corners.map((p) =>
          rotate(p, t * shape.speed + mouseX * 0.5, t * shape.speed * 0.7 + scroll * 0.002 + mouseY * 0.5),
        )
        const flat = spun.map(([x, y, z]) => {
          const scale = (shape.size * 5) / (5 + z)
          return [width * shape.x + x * scale * 0.6, height * shape.y + y * scale * 0.6, z]
        })
        for (const [i, j] of edges) {
          bg.globalAlpha = 0.4 - (flat[i][2] + flat[j][2]) * 0.08
          bg.beginPath()
          bg.moveTo(flat[i][0], flat[i][1])
          bg.lineTo(flat[j][0], flat[j][1])
          bg.stroke()
        }
      }

      confetti = confetti.filter((c) => c.life > 0 && c.y < height + 20)
      for (const c of confetti) {
        c.x += c.vx + Math.sin(t * 3 + c.spin) * 0.6
        c.y += c.vy
        c.spin += 0.08
        c.life -= 0.006
        fg.save()
        fg.translate(c.x, c.y)
        fg.rotate(c.spin)
        fg.scale(1, Math.cos(c.spin * 2)) // flips like real paper
        fg.globalAlpha = Math.min(c.life, 0.85)
        fg.fillStyle = c.color
        fg.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2)
        fg.restore()
      }

      if (!calm) frame = requestAnimationFrame(draw)
    }

    const onScroll = () => {
      const moved = Math.abs(window.scrollY - lastScroll)
      lastScroll = window.scrollY
      const amount = Math.min(Math.ceil(moved / 40), 4)
      for (let i = 0; i < amount && confetti.length < 90; i++) {
        confetti.push({
          x: Math.random() * width,
          y: -15,
          vx: Math.random() - 0.5,
          vy: 1.5 + Math.random() * 2.5,
          spin: Math.random() * 6,
          size: 6 + Math.random() * 7,
          life: 1.2,
          color: colors[Math.floor(Math.random() * colors.length)],
        })
      }
    }

    const onMouse = (event: MouseEvent) => {
      mouseX = event.clientX / width - 0.5
      mouseY = event.clientY / height - 0.5
    }

    const onResize = () => {
      resize()
      if (calm) draw(0)
    }

    resize()
    window.addEventListener('resize', onResize)
    if (calm) {
      draw(0)
    } else {
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('mousemove', onMouse)
      frame = requestAnimationFrame(draw)
    }

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('mousemove', onMouse)
    }
  }, [])

  return (
    <>
      <canvas ref={backRef} className="bg-canvas" aria-hidden="true" />
      <canvas ref={frontRef} className="confetti-canvas" aria-hidden="true" />
    </>
  )
}

export default Background
