
import { useState } from 'react'
import { ArrowDown, MoveUpRight } from 'lucide-react'
import RoleSwitcher, { type Audience } from './RoleSwitcher'

const audienceContent: Record<
  Audience,
  { description: string; button: string; link: string }
> = {
  student: {
    description:
      'Discover initiatives, develop your skills, connect with people and turn your curiosity into action.',
    button: 'Explore opportunities',
    link: '#ecosystem',
  },
  college: {
    description:
      'Explore university immersion experiences, collaborations and opportunities for your students.',
    button: 'Explore immersion',
    link: '#immersion',
  },
  brand: {
  description:
    'Build meaningful connections with emerging talent, explore brand collaborations and create engaging experiences.',
  button: 'Explore brand partnerships',
  link: '#brands',
  },
  professional: {
    description:
      'Grow your network, share experience and explore initiatives built for working professionals.',
    button: 'Explore opportunities',
    link: '#ecosystem',
  },
  founder: {
    description:
      'Meet a community of curious minds, exchange ideas and discover possibilities to collaborate.',
    button: 'Discover the community',
    link: '#community',
  },
}

function Hero() {
  const [selected, setSelected] = useState<Audience>('student')
  const content = audienceContent[selected]

  return (
    <section className="hero" id="home">
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          A LIVING YOUTH ECOSYSTEM
        </div>

        <h1>
          Ideas grow
          <br />
          when <span>people</span>
          <br />
          connect.
        </h1>

        <p className="hero-description">
          {content.description}
        </p>

        <RoleSwitcher
          selected={selected}
          onSelect={setSelected}
        />

        <div className="hero-actions">
          <a href={content.link} className="primary-button">
            {content.button} <MoveUpRight size={17} />
          </a>

          <a href="#about" className="text-button">
            Discover InteractUp <ArrowDown size={16} />
          </a>
        </div>

        <div className="hero-footnote">
          <span className="footnote-line" />
          <span>Curiosity is where it begins.</span>
        </div>
      </div>

      <div className="float-field" aria-hidden="true">
        <span className="float-shape shape-ring" />
        <span className="float-shape shape-dot" />
        <span className="float-shape shape-pill" />
        <span className="float-shape shape-blob" />
      </div>

      <div className="hero-art" aria-label="Abstract editorial illustration">
        <div className="art-orbit orbit-one" />
        <div className="art-orbit orbit-two" />

        <div className="art-label label-top">
          <span>01 / CONNECT</span>
          <span>↗</span>
        </div>

        <div className="art-circle circle-large">
          <span className="circle-letter">i</span>
        </div>

        <div className="art-circle circle-small">
          <span>+</span>
        </div>

        <div className="art-square">
          <span>ideas<br />in motion</span>
        </div>

        <div className="art-label label-bottom">
          <span>PEOPLE · IDEAS · POSSIBILITIES</span>
        </div>
      </div>

      <div className="hero-index">
        <span>01</span>
        <span className="index-divider" />
        <span>05</span>
      </div>
    </section>
  )
}

export default Hero
