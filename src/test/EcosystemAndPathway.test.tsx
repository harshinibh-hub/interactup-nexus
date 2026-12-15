import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import EcosystemConstellation from '../components/EcosystemConstellation'
import ImmersionEstimator from '../components/ImmersionEstimator'
import PathwayCompass from '../components/PathwayCompass'
import RoleSwitcher from '../components/RoleSwitcher'

describe('Existing frontend components regression checks', () => {
  it('filters Ecosystem initiatives by audience without regressions', async () => {
    const user = userEvent.setup()
    render(<EcosystemConstellation />)

    expect(screen.getByText('14 INITIATIVES SHOWN')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Colleges' }))
    expect(screen.getByText('2 INITIATIVES SHOWN')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /university immersion program/i }))
    expect(screen.getByText(/enquire about this initiative/i)).toBeInTheDocument()
  })

  it('completes PathwayCompass 3-step quiz and renders roadmap', async () => {
    localStorage.clear()
    const user = userEvent.setup()
    render(<PathwayCompass />)

    await user.click(screen.getByRole('button', { name: /student/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))

    await user.click(screen.getByRole('button', { name: /improve communication/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))

    await user.click(screen.getByRole('button', { name: /3–5 hours \/ week/i }))
    await user.click(screen.getByRole('button', { name: /discover my pathway/i }))

    expect(screen.getByText(/your direction is taking shape/i)).toBeInTheDocument()
    expect(screen.getByText(/your three-stage roadmap/i)).toBeInTheDocument()
  })

  it('renders ImmersionEstimator default calculation and cohort link', () => {
    render(<ImmersionEstimator />)
    expect(screen.getByText('₹20,000')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /enquire for cohort/i })).toHaveAttribute(
      'href',
      '#contact',
    )
  })

  it('switches roles in RoleSwitcher', async () => {
    const user = userEvent.setup()
    let current: 'student' | 'college' | 'brand' | 'professional' | 'founder' = 'student'
    render(
      <RoleSwitcher
        selected={current}
        onSelect={(next) => {
          current = next
        }}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Brand / Company' }))
    expect(current).toBe('brand')
  })
})
