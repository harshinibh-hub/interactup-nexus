
export type Initiative = {
  id: string
  name: string
  pillar: string
  description: string
  audiences: string[]
  access: string
}

export const initiatives: Initiative[] = [
  // SOFT SKILLS & STAGE
  {
    id: 'core-community',
    name: 'Core Student Community',
    pillar: 'Soft Skills & Stage',
    description: 'A student community centred on communication, participation and peer connection.',
    audiences: ['student', 'founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'fluency-sessions',
    name: 'Fluency & Weekend Sessions',
    pillar: 'Soft Skills & Stage',
    description: 'Speaking and fluency practice through small-group sessions and weekend activities.',
    audiences: ['student'],
    access: 'Requires confirmation',
  },
  {
    id: 'theatre',
    name: 'Weirdo Theatre Collective',
    pillar: 'Soft Skills & Stage',
    description: 'A theatre and creative expression community.',
    audiences: ['founder'],
    access: 'Requires confirmation',
  },

  // HARD SKILLS & CAREERS
  {
    id: 'mind-nutrients',
    name: 'Mind Nutrients',
    pillar: 'Hard Skills & Careers',
    description: 'An initiative focused on learning, ideas and personal development.',
    audiences: ['student', 'founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'linkedin-branding',
    name: 'LinkedIn Personal Branding',
    pillar: 'Hard Skills & Careers',
    description: 'An initiative focused on professional presence and personal branding.',
    audiences: ['student', 'professional'],
    access: 'Requires confirmation',
  },
  {
    id: 'inspiretalk',
    name: 'InspireTalk',
    pillar: 'Hard Skills & Careers',
    description: 'A platform for sharing ideas, insights and founder or professional experiences.',
    audiences: ['student', 'professional', 'founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'professionals',
    name: 'InteractUp Professionals',
    pillar: 'Hard Skills & Careers',
    description: 'A professional connection and development initiative.',
    audiences: ['professional', 'student'],
    access: 'Requires confirmation',
  },

  // EXECUTION & STARTUPS
  {
    id: 'live-projects',
    name: 'Live Projects',
    pillar: 'Execution & Startups',
    description: 'Real-world project opportunities, including field audits and market research.',
    audiences: ['student', 'brand', 'college'],
    access: 'Requires confirmation',
  },
  {
    id: 'blueprint-syndicate',
    name: 'Blueprint Syndicate',
    pillar: 'Execution & Startups',
    description: 'A founder-oriented initiative for developing and exploring early-stage ideas.',
    audiences: ['founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'startup-launchpad',
    name: 'Startup Launchpad / Start-Up Group',
    pillar: 'Execution & Startups',
    description: 'A pathway for student builders to explore startup development and collaboration.',
    audiences: ['founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'university-immersion',
    name: 'University Immersion Program',
    pillar: 'Execution & Startups',
    description: 'An experiential university programme combining learning and real-world exposure.',
    audiences: ['college', 'student'],
    access: 'Requires confirmation',
  },

  // WELLNESS & GLOBAL
  {
    id: 'connect-circle',
    name: 'Connect Circle',
    pillar: 'Wellness & Global',
    description: 'Peer connection through smaller community circles.',
    audiences: ['professional'],
    access: 'Requires confirmation',
  },
  {
    id: 'interactup-social',
    name: 'InteractUp Social',
    pillar: 'Wellness & Global',
    description: 'A community initiative centred on social participation and engagement.',
    audiences: ['professional', 'founder'],
    access: 'Requires confirmation',
  },
  {
    id: 'international',
    name: 'InteractUp International',
    pillar: 'Wellness & Global',
    description: 'An initiative connecting the community with international experiences.',
    audiences: ['professional', 'founder'],
    access: 'Requires confirmation',
  },
]
