import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  Compass,
  Loader2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { sendUppyChatMessage, type UppyNavigationPayload } from '../api/ai'
import { ApiClientError } from '../api/client'
import { scrollToSectionElement } from '../hooks/useScrollSpy'
import { VERIFIED_DESTINATION_MAP, type VerifiedDestination } from '../lib/pages'
import {
  markProgrammaticScrollHandled,
  navigate,
  normalizePathname,
} from '../lib/router'
import './assistant.css'

// What the little guide says when each section comes on screen while minimized.
const TIPS: Record<string, string> = {
  home: 'Hi, I am Uppy! Scroll and I will come along — click me to chat.',
  about: 'Curious about InteractUp? Ask me anything!',
  explore: 'Pick a page or ask me to take you there.',
  ecosystem: 'Filter the initiatives to find yours.',
  'pathway-compass': 'Answer three questions to get a roadmap.',
  immersion: 'Move the sliders to plan your cohort.',
  projects: 'Open a track to see what it involves.',
  brands: 'Want to collaborate? Start here.',
  community: 'Find your people here.',
  booth: 'Try the 30-Second Speaker Booth challenge!',
  streak: 'Try the demo. A loss will not reset you!',
  announcements: 'Official news will show up here.',
  contact: 'Tell us what you have in mind.',
}

const STARTER_PROMPTS = [
  'What is InteractUp?',
  'Take me to the Speaker Booth',
  'How can a college collaborate?',
  'Explain this page',
]

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  navigation?: UppyNavigationPayload | null
  followups?: string[]
  groundingNote?: 'verified_website_info' | 'general_ai_response' | 'mixed'
}

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'uppy-welcome',
  role: 'assistant',
  content:
    'Hi, I am Uppy! Ask me about InteractUp programs, ecosystems, the 30-Second Speaker Booth, or general questions — or tell me which section you want to visit.',
  followups: STARTER_PROMPTS,
}

function executeVerifiedNavigation(
  nav: UppyNavigationPayload,
): VerifiedDestination | null {
  const verified = VERIFIED_DESTINATION_MAP.get(nav.destination)
  if (!verified) return null

  const currentPath = normalizePathname(window.location.pathname)
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (!verified.page || verified.page === currentPath) {
    const nextUrl = `${currentPath}${window.location.search}#${verified.sectionId}`
    markProgrammaticScrollHandled(verified.sectionId)
    navigate(nextUrl, { scrollTop: false })
    scrollToSectionElement(verified.sectionId, calm ? 'auto' : 'smooth')
  } else {
    markProgrammaticScrollHandled(verified.sectionId)
    navigate(verified.href, { scrollTop: false })
  }

  return verified
}

export default function Assistant({
  page,
  activeSectionId,
}: {
  page: string
  activeSectionId?: string
}) {
  const bot = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const sendingRef = useRef(false)
  const isMountedRef = useRef(true)
  const nextMsgId = useRef(1)

  const [observedSection, setObservedSection] = useState<{ page: string; id: string }>({
    page: '',
    id: '',
  })
  const [dismissedTipKey, setDismissedTipKey] = useState('')
  const [hidden, setHidden] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME_MESSAGE])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null)
  const [lastFailedMessageId, setLastFailedMessageId] = useState<string | null>(null)

  const tipSectionId =
    (observedSection.page === page && observedSection.id) ||
    activeSectionId ||
    (page === '/' ? 'home' : page.replace(/^\//, ''))
  const tipKey = `${page}:${tipSectionId}`
  const tip =
    !chatOpen && !hidden && dismissedTipKey !== tipKey
      ? (TIPS[tipSectionId] ?? '')
      : ''

  // Travel down the screen as the page scrolls while minimized.
  useEffect(() => {
    if (chatOpen || hidden) {
      if (bot.current) {
        bot.current.style.transform = ''
      }
      return
    }

    let frame = 0
    let last = window.scrollY
    let settle = 0

    const update = () => {
      const node = bot.current
      if (!node) return
      const room = document.documentElement.scrollHeight - window.innerHeight
      const progress = room > 0 ? Math.min(window.scrollY / room, 1) : 0
      const speed = Math.max(-18, Math.min(18, (window.scrollY - last) * 0.5))
      last = window.scrollY
      const travel = Math.max(window.innerHeight - 220, 0)
      const sway = Math.sin(progress * Math.PI * 6) * 14
      node.style.transform = `translate3d(${-Math.abs(sway)}px, ${progress * travel}px, 0) rotate(${speed}deg)`
    }

    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
      window.clearTimeout(settle)
      settle = window.setTimeout(update, 120)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [page, hidden, chatOpen])

  useEffect(() => {
    if (!window.IntersectionObserver || chatOpen || hidden) return
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting && TIPS[entry.target.id]) {
            setObservedSection({ page, id: entry.target.id })
          }
        }),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    document
      .querySelectorAll('main section[id]')
      .forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [page, chatOpen, hidden])

  // Speech bubbles fade after a few seconds so they never stay in the way.
  useEffect(() => {
    if (!tip || chatOpen) return
    const timer = window.setTimeout(() => setDismissedTipKey(tipKey), 4500)
    return () => window.clearTimeout(timer)
  }, [tip, tipKey, chatOpen])

  useEffect(() => {
    if (chatOpen) {
      messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
    }
  }, [messages, sending, chatOpen])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [])

  const currentContextPath = useMemo(() => {
    return activeSectionId ? `${page}#${activeSectionId}` : page
  }, [page, activeSectionId])

  const submitPrompt = useCallback(
    async (rawText: string, options?: { reuseLastFailed?: boolean }) => {
      const trimmed = rawText.trim()
      if (!trimmed || sending || sendingRef.current) return

      sendingRef.current = true
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      const reusingFailedTurn = Boolean(options?.reuseLastFailed && lastFailedMessageId)
      const activeUserMsgId = reusingFailedTurn
        ? lastFailedMessageId!
        : `user-${nextMsgId.current++}`

      // Send bounded conversation history (excluding welcome placeholder and retried failed turn)
      const historyTurns = messages
        .filter(
          (m) =>
            m.id !== INITIAL_WELCOME_MESSAGE.id &&
            (!reusingFailedTurn || m.id !== activeUserMsgId),
        )
        .slice(-10)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, 2000),
        }))

      if (!reusingFailedTurn) {
        const userMsg: ChatMessage = {
          id: activeUserMsgId,
          role: 'user',
          content: trimmed,
        }
        setMessages((prev) => [...prev, userMsg])
        setDraft('')
      }
      setErrorMsg(null)
      setLastFailedPrompt(null)
      setLastFailedMessageId(null)
      setSending(true)

      try {
        const reply = await sendUppyChatMessage(
          {
            message: trimmed,
            history: historyTurns,
            current_page: currentContextPath,
          },
          controller.signal,
        )
        if (
          !isMountedRef.current ||
          controller.signal.aborted ||
          abortRef.current !== controller
        ) {
          return
        }

        let verifiedNav: UppyNavigationPayload | null = null
        if (reply.navigation) {
          const verified = executeVerifiedNavigation(reply.navigation)
          if (verified) {
            verifiedNav = {
              action: 'navigate',
              destination: verified.id,
              label: verified.label,
              href: verified.href,
            }
          }
        }

        const assistantMsg: ChatMessage = {
          id: `assistant-${nextMsgId.current++}`,
          role: 'assistant',
          content: reply.answer,
          navigation: verifiedNav,
          followups: reply.suggested_followups,
          groundingNote: reply.grounding_note,
        }
        setMessages((prev) => [...prev, assistantMsg])
      } catch (err) {
        if (
          !isMountedRef.current ||
          controller.signal.aborted ||
          abortRef.current !== controller
        ) {
          return
        }
        setLastFailedPrompt(trimmed)
        setLastFailedMessageId(activeUserMsgId)
        setErrorMsg(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to reach Uppy right now. Please try again.',
        )
      } finally {
        if (isMountedRef.current && abortRef.current === controller) {
          sendingRef.current = false
          setSending(false)
        }
      }
    },
    [messages, sending, currentContextPath, lastFailedMessageId],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submitPrompt(draft)
    }
  }

  const handleClearConversation = () => {
    abortRef.current?.abort()
    abortRef.current = null
    sendingRef.current = false
    setSending(false)
    setErrorMsg(null)
    setLastFailedPrompt(null)
    setLastFailedMessageId(null)
    setMessages([INITIAL_WELCOME_MESSAGE])
    inputRef.current?.focus()
  }

  if (hidden) return null

  return (
    <>
      {!chatOpen && (
        <div className="assistant" ref={bot}>
          {tip && (
            <button
              type="button"
              className="assistant-bubble"
              key={tip}
              onClick={() => setChatOpen(true)}
            >
              {tip}
            </button>
          )}
          <button
            type="button"
            className="assistant-bot"
            aria-label="Open Uppy AI Assistant"
            aria-expanded={chatOpen}
            onClick={() => setChatOpen(true)}
          >
            <span className="assistant-antenna" />
            <span className="assistant-face">
              <i />
              <i />
            </span>
          </button>
          <button
            type="button"
            className="assistant-close"
            aria-label="Hide guide"
            onClick={() => setHidden(true)}
          >
            <X size={11} />
          </button>
        </div>
      )}

      {chatOpen && (
        <section
          className="uppy-chat-panel"
          role="dialog"
          aria-label="Uppy AI Assistant"
        >
          <header className="uppy-chat-header">
            <div className="uppy-header-identity">
              <span className="assistant-bot assistant-bot-mini" aria-hidden="true">
                <span className="assistant-face">
                  <i />
                  <i />
                </span>
              </span>
              <div>
                <strong>Uppy</strong>
                <span>InteractUp AI Guide</span>
              </div>
            </div>

            <div className="uppy-header-actions">
              <button
                type="button"
                className="uppy-icon-btn"
                aria-label="Clear conversation"
                title="Clear conversation"
                onClick={handleClearConversation}
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="uppy-icon-btn"
                aria-label="Minimise Uppy chat"
                title="Minimise chat"
                onClick={() => setChatOpen(false)}
              >
                <Minimize2 size={15} />
              </button>
            </div>
          </header>

          <div className="uppy-chat-messages" aria-live="polite">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`uppy-msg uppy-msg-${msg.role}`}
              >
                <div className="uppy-msg-bubble">
                  <p>{msg.content}</p>

                  {msg.groundingNote === 'verified_website_info' && (
                    <span className="uppy-grounding-tag">
                      <Sparkles size={11} /> Verified InteractUp info
                    </span>
                  )}

                  {msg.navigation && (
                    <button
                      type="button"
                      className="uppy-nav-chip"
                      onClick={() => executeVerifiedNavigation(msg.navigation!)}
                    >
                      <Compass size={13} />
                      <span>Go to {msg.navigation.label}</span>
                      <ArrowUpRight size={13} />
                    </button>
                  )}
                </div>

                {msg.role === 'assistant' &&
                  msg.followups &&
                  msg.followups.length > 0 &&
                  msg.id === messages[messages.length - 1]?.id &&
                  !sending && (
                    <div className="uppy-suggestions">
                      {msg.followups.map((promptText) => (
                        <button
                          key={promptText}
                          type="button"
                          className="uppy-suggestion-chip"
                          onClick={() => void submitPrompt(promptText)}
                        >
                          {promptText}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}

            {sending && (
              <div className="uppy-msg uppy-msg-assistant">
                <div className="uppy-msg-bubble uppy-loading-bubble" role="status">
                  <Loader2 size={14} className="uppy-spin" />
                  <span>Uppy is thinking…</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="uppy-error-banner" role="alert">
                <AlertCircle size={15} />
                <div>
                  <span>{errorMsg}</span>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      className="uppy-retry-link"
                      disabled={sending}
                      onClick={() => void submitPrompt(lastFailedPrompt, { reuseLastFailed: true })}
                    >
                      Retry
                    </button>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form
            className="uppy-chat-composer"
            onSubmit={(event) => {
              event.preventDefault()
              void submitPrompt(draft)
            }}
          >
            <textarea
              ref={inputRef}
              rows={2}
              maxLength={1500}
              aria-label="Ask Uppy a question"
              placeholder="Ask Uppy anything or say 'Go to Speaker Booth'…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              type="submit"
              className="uppy-send-btn"
              aria-label="Send message"
              disabled={sending || !draft.trim()}
            >
              {sending ? (
                <Loader2 size={16} className="uppy-spin" />
              ) : (
                <Send size={16} />
              )}
            </button>
          </form>
        </section>
      )}
    </>
  )
}
