import { useState, type ReactNode } from 'react'
import { LogOut, Menu, RefreshCw, X, type LucideIcon } from 'lucide-react'
import type { StaffUser } from '../../api/auth'
import ThemeToggle from '../ThemeToggle'
import './portal.css'

export interface PortalNavItem {
  id: string
  label: string
  Icon: LucideIcon
}

interface PortalShellProps {
  portalLabel: string
  sectionTitle: string
  navItems: PortalNavItem[]
  activeTab: string
  onSelectTab: (id: string) => void
  user: StaffUser
  onLogout: () => Promise<void>
  onRefresh?: () => void
  refreshing?: boolean
  children: ReactNode
}

export default function PortalShell({
  portalLabel,
  sectionTitle,
  navItems,
  activeTab,
  onSelectTab,
  user,
  onLogout,
  onRefresh,
  refreshing = false,
  children,
}: PortalShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await onLogout()
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="portal-root">
      <div className="portal-layout">
        <div
          className={`portal-sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />

        <aside
          className={`portal-sidebar ${sidebarOpen ? 'open' : ''}`}
          aria-label={`${portalLabel} navigation`}
        >
          <div>
            <div className="portal-brand-row" style={{ marginBottom: 12 }}>
              <div className="portal-brand-lockup">
                <span className="portal-brand-dot">i.</span>
                <span>
                  interact<span style={{ fontWeight: 400 }}>up</span>
                </span>
              </div>
              <button
                type="button"
                className="portal-mobile-toggle"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={16} />
              </button>
            </div>

            <span className="portal-pill-badge">{portalLabel}</span>

            <nav className="portal-nav-list">
              {navItems.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`portal-nav-btn ${activeTab === id ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTab(id)
                    setSidebarOpen(false)
                  }}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="portal-profile-box">
            <div className="portal-profile-meta">
              <span className="portal-mono" style={{ color: 'var(--p-peach)', marginBottom: 4 }}>
                {user.role === 'admin' ? 'Administrator' : 'Team Coordinator'}
              </span>
              <strong>{user.full_name}</strong>
              <span>{user.email}</span>
            </div>

            <button
              type="button"
              className="portal-btn portal-btn-secondary portal-btn-sm"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
            >
              <LogOut size={14} />
              {loggingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </aside>

        <div className="portal-main">
          <header className="portal-topbar">
            <div className="portal-topbar-left">
              <button
                type="button"
                className="portal-mobile-toggle"
                aria-label="Open navigation menu"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu size={18} />
              </button>
              <h1 className="portal-topbar-title">{sectionTitle}</h1>
            </div>

            <div className="portal-topbar-actions">
              <ThemeToggle className="portal-theme-toggle" showTitle />

              {onRefresh && (
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary portal-btn-sm"
                  onClick={onRefresh}
                  disabled={refreshing}
                >
                  <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                  Refresh
                </button>
              )}

              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                <LogOut size={14} />
                Logout
              </button>
            </div>
          </header>

          <main className="portal-content">{children}</main>
        </div>
      </div>
    </div>
  )
}
