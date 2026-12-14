import { useEffect, useId, useMemo, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Loader2, RefreshCw, Send } from 'lucide-react'
import { ApiClientError } from '../api/client'
import {
  fetchEcosystemCatalog,
  fetchLiveProjectTracks,
  PREFILL_INQUIRY_EVENT,
  submitPublicInquiry,
} from '../api/inquiries'
import type {
  AudienceRole,
  EcosystemInitiativeDto,
  InquiryCreatePayload,
  InquiryPrefillDetail,
  InquirySubmissionResponse,
  InquiryType,
  LiveProjectTrackDto,
  OrganizationType,
  SourceSection,
} from '../api/types'
import { initiatives as staticInitiatives } from '../data/initiatives'
import './inquiry.css'

const FALLBACK_INITIATIVES: EcosystemInitiativeDto[] = staticInitiatives.map(
  (item, idx) => ({
    slug: item.id,
    name: item.name,
    pillar: item.pillar,
    description: item.description,
    access_note: item.access,
    audiences: item.audiences,
    sort_order: idx + 1,
  }),
)

const FALLBACK_TRACKS: LiveProjectTrackDto[] = [
  {
    slug: 'mystery-audit',
    category_tag: 'AUDIT',
    title: 'Mystery Audit',
    summary: 'Understand customer experiences through structured store and branch audits.',
    detail_description: '',
    is_featured: true,
    sort_order: 1,
  },
  {
    slug: 'fixed-asset-audit',
    category_tag: 'VERIFICATION',
    title: 'Fixed Asset Audit',
    summary: 'Physical asset verification, tagging and reconciliation.',
    detail_description: '',
    is_featured: false,
    sort_order: 2,
  },
  {
    slug: 'stock-audit',
    category_tag: 'INVENTORY',
    title: 'Stock Audit',
    summary: 'Warehouse and inventory verification through on-ground teams.',
    detail_description: '',
    is_featured: false,
    sort_order: 3,
  },
  {
    slug: 'market-youth-research',
    category_tag: 'RESEARCH',
    title: 'Pan-India Market & Youth Research',
    summary: 'Primary research, field surveys and insights into youth markets.',
    detail_description: '',
    is_featured: true,
    sort_order: 4,
  },
  {
    slug: 'campus-activation',
    category_tag: 'ACTIVATION',
    title: 'Campus Activation & Youth Awareness',
    summary: 'Campus brand launches, engagement and awareness campaigns.',
    detail_description: '',
    is_featured: false,
    sort_order: 5,
  },
  {
    slug: 'corporate-collaborations',
    category_tag: 'COLLABORATION',
    title: 'Corporate Collaborations & Competitions',
    summary: 'Managed corporate competitions, case leagues and collaborations.',
    detail_description: '',
    is_featured: false,
    sort_order: 6,
  },
]

const INQUIRY_TABS: { value: InquiryType; label: string }[] = [
  { value: 'general', label: 'General Connect' },
  { value: 'initiative', label: 'Initiative' },
  { value: 'brand_collaboration', label: 'Brand Collaboration' },
  { value: 'live_project', label: 'Live Project' },
  { value: 'immersion', label: 'University Immersion' },
]

const IMMERSION_RATE_INR = 500

export default function InquirySection() {
  const formId = useId()

  const [initiatives, setInitiatives] = useState<EcosystemInitiativeDto[]>(
    FALLBACK_INITIATIVES,
  )
  const [tracks, setTracks] = useState<LiveProjectTrackDto[]>(FALLBACK_TRACKS)
  const [catalogFallbackNote, setCatalogFallbackNote] = useState(false)

  const [inquiryType, setInquiryType] = useState<InquiryType>('general')
  const [audienceRole, setAudienceRole] = useState<AudienceRole>('student')
  const [sourceSection, setSourceSection] = useState<SourceSection>('contact')

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [city, setCity] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')

  const [initiativeSlug, setInitiativeSlug] = useState(
    FALLBACK_INITIATIVES[0]?.slug ?? '',
  )
  const [trackSlug, setTrackSlug] = useState(FALLBACK_TRACKS[0]?.slug ?? '')
  const [organizationType, setOrganizationType] =
    useState<OrganizationType>('brand')
  const [targetLocations, setTargetLocations] = useState('')
  const [estimatedTimeline, setEstimatedTimeline] = useState('')

  const [cohortStudents, setCohortStudents] = useState(20)
  const [programmeDays, setProgrammeDays] = useState(2)
  const [preferredStartMonth, setPreferredStartMonth] = useState('')

  const [consentAccepted, setConsentAccepted] = useState(false)
  const [websiteHoneypot, setWebsiteHoneypot] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submittedRecord, setSubmittedRecord] =
    useState<InquirySubmissionResponse | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.all([
      fetchEcosystemCatalog(controller.signal),
      fetchLiveProjectTracks(controller.signal),
    ])
      .then(([eco, proj]) => {
        if (!active) return
        if (eco.initiatives.length > 0) {
          setInitiatives(eco.initiatives)
        }
        if (proj.tracks.length > 0) {
          setTracks(proj.tracks)
        }
        setCatalogFallbackNote(false)
      })
      .catch((err) => {
        if (!active || (err instanceof ApiClientError && err.code === 'REQUEST_TIMEOUT')) {
          return
        }
        setCatalogFallbackNote(true)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  useEffect(() => {
    const handlePrefill = (event: Event) => {
      const detail = (event as CustomEvent<InquiryPrefillDetail>).detail
      if (!detail) return

      setSubmittedRecord(null)
      setSubmitError(null)
      setFieldErrors({})
      setInquiryType(detail.inquiryType)
      setSourceSection(detail.sourceSection)

      if (detail.audienceRole) setAudienceRole(detail.audienceRole)
      if (detail.initiativeSlug) setInitiativeSlug(detail.initiativeSlug)
      if (detail.trackSlug) setTrackSlug(detail.trackSlug)
      if (detail.cohortStudents) setCohortStudents(detail.cohortStudents)
      if (detail.programmeDays) setProgrammeDays(detail.programmeDays)
      if (detail.subject) setSubject(detail.subject)
    }

    window.addEventListener(PREFILL_INQUIRY_EVENT, handlePrefill)
    return () => window.removeEventListener(PREFILL_INQUIRY_EVENT, handlePrefill)
  }, [])

  const immersionIndicativeEstimate = useMemo(
    () => cohortStudents * programmeDays * IMMERSION_RATE_INR,
    [cohortStudents, programmeDays],
  )

  const requiresOrganization =
    inquiryType === 'brand_collaboration' ||
    inquiryType === 'live_project' ||
    inquiryType === 'immersion'

  const clearFieldError = (key: string) => {
    if (!fieldErrors[key]) return
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const validateClientForm = (): Record<string, string> => {
    const errors: Record<string, string> = {}
    if (fullName.trim().length < 2) {
      errors.full_name = 'Please enter your full name (at least 2 characters).'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.'
    }
    if (requiresOrganization && organizationName.trim().length < 2) {
      errors.organization_name =
        inquiryType === 'immersion'
          ? 'Please enter your university or institution name.'
          : 'Please enter your brand or organisation name.'
    }
    if (subject.trim().length < 3) {
      errors.subject = 'Please add a short subject (at least 3 characters).'
    }
    if (message.trim().length < 10) {
      errors.message = 'Please share at least 10 characters about your inquiry.'
    }
    if (inquiryType === 'initiative' && !initiativeSlug) {
      errors.initiative_slug = 'Please select an ecosystem initiative.'
    }
    if (inquiryType === 'live_project' && !trackSlug) {
      errors['project_details.track_slug'] = 'Please select a Live Project track.'
    }
    if (
      inquiryType === 'immersion' &&
      (cohortStudents < 20 || cohortStudents > 200)
    ) {
      errors['immersion_details.cohort_students'] =
        'Cohort size must be between 20 and 200 students.'
    }
    if (inquiryType === 'immersion' && (programmeDays < 2 || programmeDays > 7)) {
      errors['immersion_details.programme_days'] =
        'Programme duration must be between 2 and 7 days.'
    }
    if (!consentAccepted) {
      errors.consent_accepted =
        'Please confirm consent so our team can respond to your inquiry.'
    }
    return errors
  }

  const buildPayload = (): InquiryCreatePayload => {
    const base: InquiryCreatePayload = {
      inquiry_type: inquiryType,
      audience_role: audienceRole,
      full_name: fullName.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      organization_name: organizationName.trim() || undefined,
      city: city.trim() || undefined,
      subject: subject.trim(),
      message: message.trim(),
      source_section: sourceSection,
      consent_accepted: consentAccepted,
      website: websiteHoneypot || undefined,
    }

    if (inquiryType === 'initiative') {
      base.initiative_slug = initiativeSlug
    } else if (inquiryType === 'immersion') {
      base.immersion_details = {
        institution_name: organizationName.trim(),
        cohort_students: cohortStudents,
        programme_days: programmeDays,
        preferred_start_month: preferredStartMonth.trim() || undefined,
      }
    } else if (
      inquiryType === 'live_project' ||
      inquiryType === 'brand_collaboration'
    ) {
      base.project_details = {
        track_slug: inquiryType === 'live_project' ? trackSlug : undefined,
        organization_type: organizationType,
        target_locations: targetLocations.trim() || undefined,
        estimated_timeline: estimatedTimeline.trim() || undefined,
      }
    }

    return base
  }

  const executeSubmit = async () => {
    const clientErrors = validateClientForm()
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors)
      setSubmitError('Please review the highlighted fields before submitting.')
      setCanRetry(false)
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    setCanRetry(false)
    setFieldErrors({})

    try {
      const response = await submitPublicInquiry(buildPayload())
      setSubmittedRecord(response)
      setSubject('')
      setMessage('')
      setConsentAccepted(false)
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (Object.keys(error.fieldErrors).length > 0) {
          setFieldErrors(error.fieldErrors)
        }
        setSubmitError(error.message)
        setCanRetry(error.isNetworkError || error.status >= 500)
      } else {
        setSubmitError('Unable to submit your inquiry right now. Please try again.')
        setCanRetry(true)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void executeSubmit()
  }

  const resetForNewInquiry = () => {
    setSubmittedRecord(null)
    setSubmitError(null)
    setFieldErrors({})
  }

  return (
    <section className="destination-section inquiry-section" id="contact">
      <div className="inquiry-shell">
        <div className="inquiry-intro">
          <span className="section-kicker">CONNECT & ENQUIRE</span>
          <h2>
            Start a real
            <br />
            <span>conversation.</span>
          </h2>
          <p>
            Whether you are exploring an ecosystem initiative, planning a
            University Immersion cohort, discussing a Live Project track, or
            collaborating as a brand, send your brief directly to our team.
          </p>

          <div className="inquiry-context-notes">
            <div className="inquiry-note-card">
              <span>DIRECT TRACKING</span>
              <p>
                Every submitted inquiry receives a unique reference code and is
                stored securely for review by the InteractUp coordination team.
              </p>
            </div>
            <div className="inquiry-note-card">
              <span>PREFER DIRECT CHAT?</span>
              <p>
                Community WhatsApp and Live Project quick links remain available
                above and in the footer below.
              </p>
            </div>
          </div>
        </div>

        <div className="inquiry-card">
          {submittedRecord ? (
            <div className="inquiry-success-card" role="status" aria-live="polite">
              <span className="inquiry-success-badge">
                <CheckCircle2 size={15} />
                INQUIRY RECORDED
              </span>

              <h3>We have received your brief.</h3>
              <p>{submittedRecord.message}</p>

              <div className="inquiry-reference-box">
                <span>REFERENCE CODE</span>
                <strong>{submittedRecord.reference_code}</strong>
                {submittedRecord.indicative_estimate_inr !== null && (
                  <>
                    <span>INDICATIVE COHORT ESTIMATE (SERVER VERIFIED)</span>
                    <strong>
                      ₹
                      {Number(submittedRecord.indicative_estimate_inr).toLocaleString(
                        'en-IN',
                      )}
                    </strong>
                    {submittedRecord.estimate_disclaimer && (
                      <p>{submittedRecord.estimate_disclaimer}</p>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                className="inquiry-secondary-btn"
                onClick={resetForNewInquiry}
              >
                Submit another inquiry
                <ArrowUpRight size={15} />
              </button>
            </div>
          ) : (
            <>
              <div
                className="inquiry-type-tabs"
                role="tablist"
                aria-label="Inquiry category"
              >
                {INQUIRY_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={inquiryType === tab.value}
                    className={`inquiry-type-tab ${
                      inquiryType === tab.value ? 'active' : ''
                    }`}
                    onClick={() => {
                      setInquiryType(tab.value)
                      setSourceSection('contact')
                      setSubmitError(null)
                      setFieldErrors({})
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {catalogFallbackNote && (
                <div className="inquiry-alert inquiry-alert-info" role="status">
                  <span>
                    Showing built-in initiative and track lists while live API
                    metadata is offline.
                  </span>
                </div>
              )}

              <form className="inquiry-form" onSubmit={handleSubmit} noValidate>
                <div className="inquiry-honeypot" aria-hidden="true">
                  <label htmlFor={`${formId}-website`}>Website</label>
                  <input
                    id={`${formId}-website`}
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHoneypot}
                    onChange={(e) => setWebsiteHoneypot(e.target.value)}
                  />
                </div>

                <div className="inquiry-grid-two">
                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-full-name`}>Full Name *</label>
                    <input
                      id={`${formId}-full-name`}
                      name="full_name"
                      type="text"
                      required
                      maxLength={120}
                      value={fullName}
                      aria-invalid={Boolean(fieldErrors.full_name)}
                      onChange={(e) => {
                        setFullName(e.target.value)
                        clearFieldError('full_name')
                      }}
                      placeholder="Your name"
                    />
                    {fieldErrors.full_name && (
                      <span className="inquiry-field-error">
                        {fieldErrors.full_name}
                      </span>
                    )}
                  </div>

                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-email`}>Email Address *</label>
                    <input
                      id={`${formId}-email`}
                      name="email"
                      type="email"
                      required
                      maxLength={255}
                      value={email}
                      aria-invalid={Boolean(fieldErrors.email)}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        clearFieldError('email')
                      }}
                      placeholder="you@example.com"
                    />
                    {fieldErrors.email && (
                      <span className="inquiry-field-error">
                        {fieldErrors.email}
                      </span>
                    )}
                  </div>
                </div>

                <div className="inquiry-grid-two">
                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-role`}>I am reaching out as *</label>
                    <select
                      id={`${formId}-role`}
                      name="audience_role"
                      value={audienceRole}
                      onChange={(e) =>
                        setAudienceRole(e.target.value as AudienceRole)
                      }
                    >
                      <option value="student">Student</option>
                      <option value="college">College / University</option>
                      <option value="brand">Brand / Company</option>
                      <option value="professional">Working Professional</option>
                      <option value="founder">Founder</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-phone`}>Phone (Optional)</label>
                    <input
                      id={`${formId}-phone`}
                      name="phone"
                      type="tel"
                      maxLength={24}
                      value={phone}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      onChange={(e) => {
                        setPhone(e.target.value)
                        clearFieldError('phone')
                      }}
                      placeholder="+91 98XXXXXXXX"
                    />
                    {fieldErrors.phone && (
                      <span className="inquiry-field-error">
                        {fieldErrors.phone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="inquiry-grid-two">
                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-org`}>
                      {inquiryType === 'immersion'
                        ? 'University / Institution *'
                        : requiresOrganization
                          ? 'Organisation / Brand *'
                          : 'Organisation / Campus (Optional)'}
                    </label>
                    <input
                      id={`${formId}-org`}
                      name="organization_name"
                      type="text"
                      maxLength={160}
                      required={requiresOrganization}
                      value={organizationName}
                      aria-invalid={Boolean(fieldErrors.organization_name)}
                      onChange={(e) => {
                        setOrganizationName(e.target.value)
                        clearFieldError('organization_name')
                      }}
                      placeholder={
                        inquiryType === 'immersion'
                          ? 'Institution name'
                          : 'Organisation or campus'
                      }
                    />
                    {fieldErrors.organization_name && (
                      <span className="inquiry-field-error">
                        {fieldErrors.organization_name}
                      </span>
                    )}
                  </div>

                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-city`}>City (Optional)</label>
                    <input
                      id={`${formId}-city`}
                      name="city"
                      type="text"
                      maxLength={100}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. New Delhi, Bengaluru"
                    />
                  </div>
                </div>

                {inquiryType === 'initiative' && (
                  <div className="inquiry-field">
                    <label htmlFor={`${formId}-initiative`}>
                      Ecosystem Initiative *
                    </label>
                    <select
                      id={`${formId}-initiative`}
                      name="initiative_slug"
                      value={initiativeSlug}
                      aria-invalid={Boolean(fieldErrors.initiative_slug)}
                      onChange={(e) => {
                        setInitiativeSlug(e.target.value)
                        clearFieldError('initiative_slug')
                      }}
                    >
                      {initiatives.map((item) => (
                        <option key={item.slug} value={item.slug}>
                          {item.name} ({item.pillar})
                        </option>
                      ))}
                    </select>
                    {fieldErrors.initiative_slug && (
                      <span className="inquiry-field-error">
                        {fieldErrors.initiative_slug}
                      </span>
                    )}
                  </div>
                )}

                {(inquiryType === 'live_project' ||
                  inquiryType === 'brand_collaboration') && (
                  <>
                    <div className="inquiry-grid-two">
                      {inquiryType === 'live_project' && (
                        <div className="inquiry-field">
                          <label htmlFor={`${formId}-track`}>
                            Live Project Track *
                          </label>
                          <select
                            id={`${formId}-track`}
                            name="track_slug"
                            value={trackSlug}
                            aria-invalid={Boolean(
                              fieldErrors['project_details.track_slug'],
                            )}
                            onChange={(e) => {
                              setTrackSlug(e.target.value)
                              clearFieldError('project_details.track_slug')
                            }}
                          >
                            {tracks.map((track) => (
                              <option key={track.slug} value={track.slug}>
                                {track.title}
                              </option>
                            ))}
                          </select>
                          {fieldErrors['project_details.track_slug'] && (
                            <span className="inquiry-field-error">
                              {fieldErrors['project_details.track_slug']}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="inquiry-field">
                        <label htmlFor={`${formId}-org-type`}>
                          Organisation Type
                        </label>
                        <select
                          id={`${formId}-org-type`}
                          name="organization_type"
                          value={organizationType}
                          onChange={(e) =>
                            setOrganizationType(
                              e.target.value as OrganizationType,
                            )
                          }
                        >
                          <option value="brand">Brand</option>
                          <option value="corporate">Corporate</option>
                          <option value="startup">Startup</option>
                          <option value="agency">Agency</option>
                          <option value="institution">Institution</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="inquiry-grid-two">
                      <div className="inquiry-field">
                        <label htmlFor={`${formId}-locations`}>
                          Target Cities / Regions (Optional)
                        </label>
                        <input
                          id={`${formId}-locations`}
                          name="target_locations"
                          type="text"
                          maxLength={200}
                          value={targetLocations}
                          onChange={(e) => setTargetLocations(e.target.value)}
                          placeholder="e.g. Delhi NCR, Mumbai, Pan-India"
                        />
                      </div>

                      <div className="inquiry-field">
                        <label htmlFor={`${formId}-timeline`}>
                          Target Timeline (Optional)
                        </label>
                        <input
                          id={`${formId}-timeline`}
                          name="estimated_timeline"
                          type="text"
                          maxLength={120}
                          value={estimatedTimeline}
                          onChange={(e) => setEstimatedTimeline(e.target.value)}
                          placeholder="e.g. Next 4 weeks"
                        />
                      </div>
                    </div>
                  </>
                )}

                {inquiryType === 'immersion' && (
                  <>
                    <div className="inquiry-grid-two">
                      <div className="inquiry-field">
                        <label htmlFor={`${formId}-cohort-students`}>
                          Cohort Students (20–200) *
                        </label>
                        <input
                          id={`${formId}-cohort-students`}
                          name="cohort_students"
                          type="number"
                          min={20}
                          max={200}
                          value={cohortStudents}
                          aria-invalid={Boolean(
                            fieldErrors['immersion_details.cohort_students'],
                          )}
                          onChange={(e) => {
                            setCohortStudents(Number(e.target.value) || 20)
                            clearFieldError('immersion_details.cohort_students')
                          }}
                        />
                        {fieldErrors['immersion_details.cohort_students'] && (
                          <span className="inquiry-field-error">
                            {fieldErrors['immersion_details.cohort_students']}
                          </span>
                        )}
                      </div>

                      <div className="inquiry-field">
                        <label htmlFor={`${formId}-programme-days`}>
                          Programme Days (2–7) *
                        </label>
                        <input
                          id={`${formId}-programme-days`}
                          name="programme_days"
                          type="number"
                          min={2}
                          max={7}
                          value={programmeDays}
                          aria-invalid={Boolean(
                            fieldErrors['immersion_details.programme_days'],
                          )}
                          onChange={(e) => {
                            setProgrammeDays(Number(e.target.value) || 2)
                            clearFieldError('immersion_details.programme_days')
                          }}
                        />
                        {fieldErrors['immersion_details.programme_days'] && (
                          <span className="inquiry-field-error">
                            {fieldErrors['immersion_details.programme_days']}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="inquiry-field">
                      <label htmlFor={`${formId}-start-month`}>
                        Preferred Month (Optional)
                      </label>
                      <input
                        id={`${formId}-start-month`}
                        name="preferred_start_month"
                        type="text"
                        maxLength={32}
                        value={preferredStartMonth}
                        onChange={(e) => setPreferredStartMonth(e.target.value)}
                        placeholder="e.g. February 2027"
                      />
                    </div>

                    <div className="inquiry-estimate-preview">
                      <div>
                        <span>INDICATIVE STARTING ESTIMATE</span>
                        <small>
                          {cohortStudents} students × {programmeDays} days × ₹500
                          (verified server-side)
                        </small>
                      </div>
                      <strong>
                        ₹{immersionIndicativeEstimate.toLocaleString('en-IN')}
                      </strong>
                    </div>
                  </>
                )}

                <div className="inquiry-field">
                  <label htmlFor={`${formId}-subject`}>Subject *</label>
                  <input
                    id={`${formId}-subject`}
                    name="subject"
                    type="text"
                    required
                    maxLength={180}
                    value={subject}
                    aria-invalid={Boolean(fieldErrors.subject)}
                    onChange={(e) => {
                      setSubject(e.target.value)
                      clearFieldError('subject')
                    }}
                    placeholder="Brief headline for your inquiry"
                  />
                  {fieldErrors.subject && (
                    <span className="inquiry-field-error">
                      {fieldErrors.subject}
                    </span>
                  )}
                </div>

                <div className="inquiry-field">
                  <label htmlFor={`${formId}-message`}>Message / Brief *</label>
                  <textarea
                    id={`${formId}-message`}
                    name="message"
                    rows={4}
                    required
                    maxLength={4000}
                    value={message}
                    aria-invalid={Boolean(fieldErrors.message)}
                    onChange={(e) => {
                      setMessage(e.target.value)
                      clearFieldError('message')
                    }}
                    placeholder="Share your goals, questions, cohort context, or collaboration idea."
                  />
                  {fieldErrors.message && (
                    <span className="inquiry-field-error">
                      {fieldErrors.message}
                    </span>
                  )}
                </div>

                <label className="inquiry-consent">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => {
                      setConsentAccepted(e.target.checked)
                      clearFieldError('consent_accepted')
                    }}
                  />
                  <span>
                    I consent to InteractUp storing these contact details to
                    respond to this inquiry.
                  </span>
                </label>
                {fieldErrors.consent_accepted && (
                  <span className="inquiry-field-error">
                    {fieldErrors.consent_accepted}
                  </span>
                )}

                {submitError && (
                  <div className="inquiry-alert inquiry-alert-error" role="alert">
                    <span>{submitError}</span>
                    {canRetry && (
                      <button
                        type="button"
                        className="inquiry-retry-btn"
                        onClick={() => void executeSubmit()}
                      >
                        <RefreshCw size={12} /> Retry
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  className="inquiry-submit-btn"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Submitting inquiry...
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      Send inquiry
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
