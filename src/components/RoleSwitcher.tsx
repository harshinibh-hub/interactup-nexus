
export type Audience =
  | 'student'
  | 'college'
  | 'brand'
  | 'professional'
  | 'founder'

interface RoleSwitcherProps {
  selected: Audience
  onSelect: (audience: Audience) => void
}

const audiences: { label: string; value: Audience }[] = [
  { label: 'Student', value: 'student' },
  { label: 'College', value: 'college' },
  { label: 'Brand / Company', value: 'brand' },
  { label: 'Professional', value: 'professional' },
  { label: 'Founder', value: 'founder' },
]

function RoleSwitcher({ selected, onSelect }: RoleSwitcherProps) {
  return (
    <div className="role-switcher">
      <span className="role-label">I AM HERE AS A</span>

      <div className="role-options">
        {audiences.map((audience) => (
          <button
            key={audience.value}
            type="button"
            className={`role-option ${
              selected === audience.value ? 'active' : ''
            }`}
            onClick={() => onSelect(audience.value)}
            aria-pressed={selected === audience.value}
          >
            {audience.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default RoleSwitcher
