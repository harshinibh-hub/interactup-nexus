export const PUBLIC_PAGES = [
  '/',
  '/ecosystem',
  '/immersion',
  '/projects',
  '/community',
  '/streak',
  '/announcements',
]

// Which page each section lives on, so links like "#projects" still work everywhere.
export const SECTION_PAGE: Record<string, string> = {
  home: '/',
  about: '/',
  ecosystem: '/ecosystem',
  'pathway-compass': '/ecosystem',
  immersion: '/immersion',
  projects: '/projects',
  brands: '/projects',
  community: '/community',
}
