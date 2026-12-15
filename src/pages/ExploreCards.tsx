import {
  ArrowUpRight,
  Briefcase,
  Flame,
  GraduationCap,
  Layers,
  Megaphone,
  Mic,
  Users,
} from 'lucide-react'
import './pages.css'

const pages = [
  { href: '/ecosystem', title: 'Ecosystem', text: 'Find the initiative that fits you.', Icon: Layers },
  { href: '/immersion', title: 'Immersion', text: 'Plan a university programme.', Icon: GraduationCap },
  { href: '/projects', title: 'Live Projects', text: 'Real work with real impact.', Icon: Briefcase },
  { href: '/community', title: 'Community', text: 'Find your people and your space.', Icon: Users },
  { href: '/booth', title: 'Speaker Booth', text: '30-second impromptu speaking practice.', Icon: Mic },
  { href: '/streak', title: 'Streak Arena', text: 'Win, keep your streak and rise.', Icon: Flame },
  { href: '/announcements', title: 'Announcements', text: 'The latest official updates.', Icon: Megaphone },
]

export default function ExploreCards() {
  return (
    <section className="destination-section page-section" id="explore">
      <span className="section-kicker">EXPLORE</span>
      <h2>Where do you want to go?</h2>
      <div className="explore-grid">
        {pages.map(({ href, title, text, Icon }) => (
          <a key={href} href={href} className="explore-card">
            <Icon size={22} />
            <strong>{title}</strong>
            <span>{text}</span>
            <ArrowUpRight size={18} />
          </a>
        ))}
      </div>
    </section>
  )
}
