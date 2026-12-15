import { useId, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { ApiClientError } from '../../api/client'
import type { AuthPortal } from '../../api/auth'
import { useAuth } from '../../context/useAuth'
import { navigate } from '../../lib/router'
import ThemeToggle from '../ThemeToggle'
import './portal.css'

interface StaffLoginPageProps {
  portal: AuthPortal
}

export default function StaffLoginPage({ portal }: StaffLoginPageProps) {
  const formId = useId()
  const { user, signIn, signOut, sessionExpired, clearSessionExpired } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLocked, setIsLocked] = useState(false)

  const isAdminPortal = portal === 'admin'
  const destination = isAdminPortal ? '/admin' : '/team/dashboard'
  const hasMismatchedSession =
    Boolean(user) &&
    ((isAdminPortal && user?.role !== 'admin') ||
      (!isAdminPortal && user?.role !== 'coordinator'))

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearSessionExpired()
    setError(null)
    setIsLocked(false)

    const trimmedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid work email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setSubmitting(true)
    try {
      const authenticated = await signIn(trimmedEmail, password, portal)
      if (isAdminPortal && authenticated.role !== 'admin') {
        await signOut()
        setError('Administrator privileges are required to enter the Admin Dashboard.')
        return
      }
      if (!isAdminPortal && authenticated.role !== 'coordinator') {
        await signOut()
        setError('Access to the Team Portal is restricted to team coordinator accounts.')
        return
      }
      navigate(destination, { replace: true })
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 423) {
          setIsLocked(true)
        }
        if (err.status === 429 && err.retryAfterSeconds) {
          setError(`${err.message} Retry in approximately ${err.retryAfterSeconds}s.`)
        } else {
          setError(err.message)
        }
      } else {
        setError('Unable to sign in right now. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="portal-root">
      <div className="portal-login-page">
        <div className="portal-login-theme-corner">
          <ThemeToggle className="portal-theme-toggle" showTitle />
        </div>

        <div className="portal-login-card">
          <div className="portal-brand-row">
            <div className="portal-brand-lockup">
              <span className="portal-brand-dot">i.</span>
              <span>
                interact<span style={{ fontWeight: 400 }}>up</span>
              </span>
            </div>

            <span className="portal-pill-badge">
              {isAdminPortal ? <ShieldCheck size={12} /> : <Users size={12} />}
              {isAdminPortal ? 'Admin Access' : 'Team Portal'}
            </span>
          </div>

          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            {isAdminPortal ? 'RESTRICTED OPERATIONS' : 'COORDINATOR WORKSPACE'}
          </span>
          <h1>
            {isAdminPortal ? 'Admin Sign In.' : 'Team Member Sign In.'}
          </h1>
          <p className="portal-login-subtitle">
            {isAdminPortal
              ? 'Authenticate with an authorised InteractUp administrator account to manage inquiries, ecosystem initiatives, live project tracks, audit logs, and staff.'
              : 'Sign in with your InteractUp team credentials to review and update inquiries assigned to you.'}
          </p>

          {hasMismatchedSession && !error && (
            <div className="portal-alert portal-alert-warn" role="status" style={{ marginBottom: 16 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ display: 'grid', gap: 8 }}>
                <span>
                  Your active session is for{' '}
                  {isAdminPortal ? 'the Team Portal' : 'the Admin Portal'}, which cannot access
                  this portal. Sign out or authenticate with an authorised account below.
                </span>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary portal-btn-sm"
                  style={{ width: 'fit-content' }}
                  onClick={() => void signOut()}
                >
                  Sign out current session
                </button>
              </div>
            </div>
          )}

          {sessionExpired && !error && (
            <div className="portal-alert portal-alert-warn" role="status" style={{ marginBottom: 16 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Your session has expired. Please sign in again to continue.</span>
            </div>
          )}

          {error && (
            <div
              className={`portal-alert ${isLocked ? 'portal-alert-warn' : 'portal-alert-error'}`}
              role="alert"
              style={{ marginBottom: 16 }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form className="portal-form" onSubmit={handleSubmit} noValidate>
            <div className="portal-field">
              <label htmlFor={`${formId}-email`}>Work Email Address</label>
              <input
                id={`${formId}-email`}
                name="email"
                type="email"
                autoComplete="email"
                required
                className="portal-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdminPortal ? 'admin@interactup.in' : 'team@interactup.in'}
                disabled={submitting}
              />
            </div>

            <div className="portal-field">
              <label htmlFor={`${formId}-password`}>Password</label>
              <div className="portal-password-wrap">
                <input
                  id={`${formId}-password`}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="portal-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="portal-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="portal-btn portal-btn-primary"
              disabled={submitting}
              style={{ marginTop: 6, padding: '13px 20px' }}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <Lock size={15} />
                  {isAdminPortal ? 'Sign in to Admin Dashboard' : 'Sign in to Team Dashboard'}
                </>
              )}
            </button>
          </form>

          <div className="portal-login-footer">
            <a
              href="/"
              className="portal-back-link"
              onClick={(event) => {
                event.preventDefault()
                navigate('/')
              }}
            >
              <ArrowLeft size={14} />
              Return to InteractUp website
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
