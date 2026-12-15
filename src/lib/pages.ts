export interface VerifiedDestination {
  id:
    | 'home'
    | 'about'
    | 'explore'
    | 'ecosystem'
    | 'pathway-compass'
    | 'immersion'
    | 'projects'
    | 'brands'
    | 'community'
    | 'booth'
    | 'streak'
    | 'announcements'
    | 'contact'
  label: string
  href: string
  page: string
  sectionId: string
  description: string
}

export const VERIFIED_PUBLIC_DESTINATIONS: VerifiedDestination[] = [
  {
    id: 'home',
    label: 'Home',
    href: '/#home',
    page: '/',
    sectionId: 'home',
    description: 'InteractUp homepage hero, role switcher, and community numbers',
  },
  {
    id: 'about',
    label: 'About InteractUp',
    href: '/#about',
    page: '/',
    sectionId: 'about',
    description: 'The bigger picture introduction on the homepage',
  },
  {
    id: 'explore',
    label: 'Explore Pages',
    href: '/#explore',
    page: '/',
    sectionId: 'explore',
    description: 'Directory cards linking to all InteractUp public sections',
  },
  {
    id: 'ecosystem',
    label: 'Ecosystem Constellation',
    href: '/ecosystem#ecosystem',
    page: '/ecosystem',
    sectionId: 'ecosystem',
    description: 'Interactive map of all 14 InteractUp initiatives across 4 pillars',
  },
  {
    id: 'pathway-compass',
    label: 'Pathway Compass',
    href: '/ecosystem#pathway-compass',
    page: '/ecosystem',
    sectionId: 'pathway-compass',
    description: '3-question interactive quiz creating a tailored 3-stage roadmap',
  },
  {
    id: 'immersion',
    label: 'University Immersion',
    href: '/immersion#immersion',
    page: '/immersion',
    sectionId: 'immersion',
    description: '2-7 day New Delhi experiential university cohort estimator',
  },
  {
    id: 'projects',
    label: 'Live Projects',
    href: '/projects#projects',
    page: '/projects',
    sectionId: 'projects',
    description: 'Pan-India field execution, audits, research, and campus activations',
  },
  {
    id: 'brands',
    label: 'Brand Collaborations',
    href: '/projects#brands',
    page: '/projects',
    sectionId: 'brands',
    description: 'Brand experiences, institutional connections, and creative collaborations',
  },
  {
    id: 'community',
    label: 'Community Spaces',
    href: '/community#community',
    page: '/community',
    sectionId: 'community',
    description: 'Student communities, fluency sessions, InspireTalk, and professionals circles',
  },
  {
    id: 'booth',
    label: '30-Second Speaker Booth',
    href: '/booth#booth',
    page: '/booth',
    sectionId: 'booth',
    description: 'Free 30-second impromptu speaking booth with live waveform, metrics, and AI coach',
  },
  {
    id: 'streak',
    label: 'Streak Arena',
    href: '/streak#streak',
    page: '/streak',
    sectionId: 'streak',
    description: 'Interactive streak arena demo where losses pause instead of resetting progress',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    href: '/announcements#announcements',
    page: '/announcements',
    sectionId: 'announcements',
    description: 'Official updates and announcements from InteractUp',
  },
  {
    id: 'contact',
    label: "Let's Connect (Inquiry Form)",
    href: '#contact',
    page: '',
    sectionId: 'contact',
    description: 'Public inquiry and collaboration form at the bottom of public pages',
  },
]

export const VERIFIED_DESTINATION_MAP = new Map(
  VERIFIED_PUBLIC_DESTINATIONS.map((item) => [item.id, item]),
)

export const PUBLIC_PAGES = [
  '/',
  '/ecosystem',
  '/immersion',
  '/projects',
  '/community',
  '/booth',
  '/streak',
  '/announcements',
]

// Which page each section lives on, so links like "#projects" still work everywhere.
export const SECTION_PAGE: Record<string, string> = {
  home: '/',
  about: '/',
  explore: '/',
  ecosystem: '/ecosystem',
  'pathway-compass': '/ecosystem',
  immersion: '/immersion',
  projects: '/projects',
  brands: '/projects',
  community: '/community',
  booth: '/booth',
  streak: '/streak',
  announcements: '/announcements',
}

export const PAGE_SECTIONS: Record<string, { id: string; navId: string }[]> = {
  '/': [
    { id: 'home', navId: '/' },
    { id: 'about', navId: '/' },
    { id: 'explore', navId: '/' },
    { id: 'contact', navId: 'contact' },
  ],
  '/ecosystem': [
    { id: 'ecosystem', navId: '/ecosystem' },
    { id: 'pathway-compass', navId: '/ecosystem' },
    { id: 'contact', navId: 'contact' },
  ],
  '/immersion': [
    { id: 'immersion', navId: '/immersion' },
    { id: 'contact', navId: 'contact' },
  ],
  '/projects': [
    { id: 'projects', navId: '/projects' },
    { id: 'brands', navId: '/projects' },
    { id: 'contact', navId: 'contact' },
  ],
  '/community': [
    { id: 'community', navId: '/community' },
    { id: 'contact', navId: 'contact' },
  ],
  '/booth': [
    { id: 'booth', navId: '/booth' },
    { id: 'contact', navId: 'contact' },
  ],
  '/streak': [
    { id: 'streak', navId: '/streak' },
    { id: 'contact', navId: 'contact' },
  ],
  '/announcements': [
    { id: 'announcements', navId: '/announcements' },
    { id: 'contact', navId: 'contact' },
  ],
}
