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

function rotate([x, y, z]: Point, a: number, b: number): Point {
  const x1 = x * Math.cos(a) - z * Math.sin(a)
  const z1 = x * Math.sin(a) + z * Math.cos(a)
  return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)]
}

// 3D shapes drifting behind the page.
function Background() {
  const backRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const back = backRef.current
    const bg = back?.getContext('2d')
    if (!back || !bg) return

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let mouseX = 0
    let mouseY = 0
    let frame = 0

    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random(),
    }))
    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      back.width = width * ratio
      back.height = height * ratio
      bg.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    const draw = (time: number) => {
      const t = time / 1000
      const scroll = window.scrollY
      bg.clearRect(0, 0, width, height)

      // A 3D floor grid that rolls towards you, faster as you scroll.
      const horizon = height * 0.62
      const travel = (t * 0.25 + scroll * 0.004) % 1
      bg.strokeStyle = '#e37c78'
      bg.lineWidth = 1
      for (let i = 0; i < 12; i++) {
        const near = ((i + travel) / 12) ** 2.4
        const y = horizon + near * (height - horizon)
        bg.globalAlpha = 0.03 + near * 0.22
        bg.beginPath()
        bg.moveTo(0, y)
        bg.lineTo(width, y)
        bg.stroke()
      }
      for (let i = -9; i <= 9; i++) {
        bg.globalAlpha = 0.1
        bg.beginPath()
        bg.moveTo(width / 2 + i * 22 - mouseX * 60, horizon)
        bg.lineTo(width / 2 + i * width * 0.16 - mouseX * 160, height)
        bg.stroke()
      }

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
      for (const [index, shape] of shapes.entries()) {
        // Each shape floats closer and further away, and drifts as you scroll.
        const depth = 1 + Math.sin(t * 0.5 + index * 2 + scroll * 0.002) * 0.35
        const driftX = Math.sin(t * 0.3 + index * 3) * 50 - mouseX * 40 * (index + 1)
        const driftY = Math.cos(t * 0.4 + index) * 35 - mouseY * 30 * (index + 1)
        const spun = corners.map((p) =>
          rotate(p, t * shape.speed + mouseX * 0.5, t * shape.speed * 0.7 + scroll * 0.002 + mouseY * 0.5),
        )
        const flat = spun.map(([x, y, z]) => {
          const scale = (shape.size * depth * 5) / (5 + z)
          return [width * shape.x + driftX + x * scale * 0.6, height * shape.y + driftY + y * scale * 0.6, z]
        })
        for (const [i, j] of edges) {
          bg.globalAlpha = 0.4 - (flat[i][2] + flat[j][2]) * 0.08
          bg.beginPath()
          bg.moveTo(flat[i][0], flat[i][1])
          bg.lineTo(flat[j][0], flat[j][1])
          bg.stroke()
        }
      }

      if (!calm) frame = requestAnimationFrame(draw)
    }

    const onMouse = (event: MouseEvent) => {
      if (width <= 0 || height <= 0) return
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
      window.addEventListener('mousemove', onMouse)
      frame = requestAnimationFrame(draw)
    }

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('mousemove', onMouse)
    }
  }, [])

  return <canvas ref={backRef} className="bg-canvas" aria-hidden="true" />
}

export default Background
