import { useState } from 'react'
import { Award, Lock } from 'lucide-react'
import { STREAK_LEVELS } from '../data/streakLevels'
import './pages.css'

export default function StreakArena() {
  const [wins, setWins] = useState(0)
  const [message, setMessage] = useState('Win a match to start your streak.')

  const level = [...STREAK_LEVELS].reverse().find((item) => wins >= item.wins) ?? STREAK_LEVELS[0]
  const next = STREAK_LEVELS.find((item) => item.wins > wins)
  const progress = next ? ((wins - level.wins) / (next.wins - level.wins)) * 100 : 100

  return (
    <section className="destination-section page-section" id="streak">
      <span className="section-kicker">STREAK ARENA</span>
      <h2>Win. Keep your streak. Rise.</h2>
      <p>
        Losing does not reset your progress. Your level is saved, and your next win continues
        where you stopped.
      </p>

      <div className="arena-card">
        <span className="demo-badge">Demo</span>
        <div className="arena-stats">
          <div>
            <span>Current level</span>
            <strong>{level.name}</strong>
          </div>
          <div>
            <span>Win streak</span>
            <strong>{wins}</strong>
          </div>
        </div>

        <div
          className="arena-bar"
          role="progressbar"
          aria-label="Progress to next level"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <small>{next ? `${next.wins - wins} more wins to ${next.name}` : 'Top level reached'}</small>

        <div className="arena-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setWins(wins + 1)
              setMessage('You won. Your streak grew.')
            }}
          >
            Win match
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => setMessage('You lost. Your progress is paused, not reset.')}
          >
            Lose match
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setWins(0)
              setMessage('Demo reset.')
            }}
          >
            Reset demo
          </button>
        </div>
        <p role="status">{message}</p>
      </div>

      <h3>Certificates</h3>
      <div className="certificate-grid">
        {STREAK_LEVELS.slice(1).map((item) => {
          const unlocked = wins >= item.wins
          return (
            <div key={item.name} className={`certificate ${unlocked ? 'unlocked' : ''}`}>
              {unlocked ? <Award size={22} /> : <Lock size={22} />}
              <strong>{item.name}</strong>
              <span>{unlocked ? 'Unlocked in demo' : `Needs ${item.wins} wins`}</span>
            </div>
          )
        })}
      </div>
      <p className="page-note">
        Live match results and verifiable certificates are not available yet. Demo levels are
        examples only.
      </p>
    </section>
  )
}
