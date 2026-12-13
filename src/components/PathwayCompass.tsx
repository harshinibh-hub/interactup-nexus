
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, RotateCcw } from 'lucide-react'
import { initiatives } from '../data/initiatives'
import type { Initiative } from '../data/initiatives'

type Role = 'student' | 'professional' | 'college' | 'brand' | 'founder'
type Goal = 'communication' | 'career' | 'experience' | 'entrepreneurship' | 'networking'
type Bandwidth = 'low' | 'medium' | 'high'

type Answers = {
    role: Role
    goal: Goal
    bandwidth: Bandwidth
}

const STORAGE_KEY = 'interactup-pathway'

const questions = [
    {
        number: '01',
        label: 'YOUR ROLE',
        title: 'Where do you belong?',
        description: 'Tell us a little about yourself.',
        options: [
            { label: 'Student', value: 'student' },
            { label: 'Professional', value: 'professional' },
            { label: 'College', value: 'college' },
            { label: 'Brand / Company', value: 'brand' },
            { label: 'Founder', value: 'founder' },
        ],
    },
    {
        number: '02',
        label: 'YOUR GOAL',
        title: 'What are you working towards?',
        description: 'Choose the outcome that matters most to you.',
        options: [
            { label: 'Improve communication', value: 'communication' },
            { label: 'Grow professionally', value: 'career' },
            { label: 'Gain practical experience', value: 'experience' },
            { label: 'Explore entrepreneurship', value: 'entrepreneurship' },
            { label: 'Build meaningful connections', value: 'networking' },
        ],
    },
    {
        number: '03',
        label: 'YOUR AVAILABILITY',
        title: 'How much time can you commit?',
        description: 'Choose your approximate weekly availability.',
        options: [
            { label: '1–2 hours / week', value: 'low' },
            { label: '3–5 hours / week', value: 'medium' },
            { label: '6+ hours / week', value: 'high' },
        ],
    },
]

const goalMatches: Record<Goal, string[]> = {
    communication: [
        'fluency-sessions',
        'core-community',
        'inspiretalk',
        'theatre',
        'linkedin-branding',
    ],
    career: [
        'mind-nutrients',
        'linkedin-branding',
        'professionals',
        'inspiretalk',
        'live-projects',
    ],
    experience: [
        'mind-nutrients',
        'live-projects',
        'university-immersion',
        'inspiretalk',
    ],
    entrepreneurship: [
        'mind-nutrients',
        'live-projects',
        'blueprint-syndicate',
        'startup-launchpad',
        'inspiretalk',
    ],
    networking: [
        'core-community',
        'inspiretalk',
        'professionals',
        'connect-circle',
        'interactup-social',
        'international',
    ],
}

const roleLabels: Record<Role, string> = {
    student: 'Student',
    professional: 'Professional',
    college: 'College',
    brand: 'Brand / Company',
    founder: 'Founder',
}

const goalLabels: Record<Goal, string> = {
    communication: 'Improve communication',
    career: 'Grow professionally',
    experience: 'Gain practical experience',
    entrepreneurship: 'Explore entrepreneurship',
    networking: 'Build meaningful connections',
}

const bandwidthLabels: Record<Bandwidth, string> = {
    low: '1–2 hours per week',
    medium: '3–5 hours per week',
    high: '6+ hours per week',
}

function getRecommendations(answers: Answers): Initiative[] {
    const goalOrder = goalMatches[answers.goal]

    return initiatives
        .filter((initiative) => initiative.audiences.includes(answers.role))
        .sort((a, b) => {
            const aScore = goalOrder.indexOf(a.id)
            const bScore = goalOrder.indexOf(b.id)

            const aRank = aScore === -1 ? 999 : aScore
            const bRank = bScore === -1 ? 999 : bScore

            return aRank - bRank
        })
        .slice(0, 3)
}

function PathwayCompass() {
    const [step, setStep] = useState(0)
    const [role, setRole] = useState<Role | ''>('')
    const [goal, setGoal] = useState<Goal | ''>('')
    const [bandwidth, setBandwidth] = useState<Bandwidth | ''>('')
    const [completed, setCompleted] = useState(false)
    const [copied, setCopied] = useState(false)

    const answers: (Role | Goal | Bandwidth | '')[] = [
        role,
        goal,
        bandwidth,
    ]

    const setters = [setRole, setGoal, setBandwidth]

    const currentQuestion = questions[step]
    const selectedValue = answers[step]

    const recommendations =
        completed && role && goal && bandwidth
            ? getRecommendations({ role, goal, bandwidth })
            : []

    // Restore a previously saved or shared pathway.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search)

        const sharedRole = params.get('role')
        const sharedGoal = params.get('goal')
        const sharedBandwidth = params.get('bandwidth')

        const validRoles = ['student', 'professional', 'college', 'brand', 'founder']
        const validGoals = ['communication', 'career', 'experience', 'entrepreneurship', 'networking']
        const validBandwidths = ['low', 'medium', 'high']

        if (
            sharedRole && validRoles.includes(sharedRole) &&
            sharedGoal && validGoals.includes(sharedGoal) &&
            sharedBandwidth && validBandwidths.includes(sharedBandwidth)
        ) {
            setRole(sharedRole as Role)
            setGoal(sharedGoal as Goal)
            setBandwidth(sharedBandwidth as Bandwidth)
            setCompleted(true)
            return
        }

        try {
            const saved = localStorage.getItem(STORAGE_KEY)
            if (!saved) return

            const parsed = JSON.parse(saved) as Answers

            if (
                validRoles.includes(parsed.role) &&
                validGoals.includes(parsed.goal) &&
                validBandwidths.includes(parsed.bandwidth)
            ) {
                setRole(parsed.role)
                setGoal(parsed.goal)
                setBandwidth(parsed.bandwidth)
                setCompleted(true)
            }
        } catch {
            localStorage.removeItem(STORAGE_KEY)
        }
    }, [])

    const handleContinue = () => {
        if (!selectedValue) return

        if (step < 2) {
            setStep(step + 1)
        } else if (role && goal && bandwidth) {
            const result: Answers = { role, goal, bandwidth }

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    ...result,
                    recommendationIds: getRecommendations(result).map(
                        (initiative) => initiative.id
                    ),
                })
            )

            window.dispatchEvent(new Event('interactup:pathway-updated'))

            setCompleted(true)

        }
    }

    const handleBack = () => {
        if (completed) {
            setCompleted(false)
            return
        }

        if (step > 0) {
            setStep(step - 1)
        }
    }

    const handleReset = () => {
        setStep(0)
        setRole('')
        setGoal('')
        setBandwidth('')
        setCompleted(false)
        setCopied(false)

        localStorage.removeItem(STORAGE_KEY)

        const cleanUrl = window.location.pathname + window.location.hash
        window.history.replaceState({}, '', cleanUrl)
    }

    const handleShare = async () => {
        if (!role || !goal || !bandwidth) return

        const url = new URL(window.location.href)
        url.search = ''
        url.searchParams.set('role', role)
        url.searchParams.set('goal', goal)
        url.searchParams.set('bandwidth', bandwidth)

        try {
            await navigator.clipboard.writeText(url.toString())
            setCopied(true)
        } catch {
            setCopied(false)
        }
    }

    const stageTitles = [
        'Start with your foundation',
        'Put your learning into action',
        'Build your next opportunity',
    ]

    const stageDescriptions = [
        'Begin by exploring the initiative that best matches your current goal.',
        'Take the next step by participating, practising or collaborating.',
        'Use what you learn to build your experience and professional growth.',
    ]

    const paceMessage: Record<Bandwidth, string> = {
        low: 'Keep your first steps manageable. Start with one small activity each week.',
        medium: 'You have room for regular participation and gradual skill development.',
        high: 'You can explore more activities and take on additional opportunities at your own pace.',
    }

    return (
        <section className="pathway-section" id="pathway-compass">
            <div className="pathway-heading">
                <span className="section-kicker">
                    02 — FIND YOUR DIRECTION
                </span>

                <h2>
                    Your next step.
                    <br />
                    <span>Your own pathway.</span>
                </h2>

                <p>
                    Answer three simple questions and discover a pathway
                    through the InteractUp ecosystem.
                </p>
            </div>

            <div className="pathway-card">
                {!completed ? (
                    <>
                        <div className="pathway-progress">
                            {questions.map((question, index) => (
                                <div
                                    key={question.number}
                                    className={`pathway-progress-item ${index <= step ? 'progress-active' : ''
                                        }`}
                                >
                                    <span>{question.number}</span>
                                    <div />
                                </div>
                            ))}
                        </div>

                        <div className="pathway-question">
                            <span className="section-kicker">
                                {currentQuestion.label}
                            </span>

                            <h3>{currentQuestion.title}</h3>
                            <p>{currentQuestion.description}</p>

                            <div className="pathway-options">
                                {currentQuestion.options.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        className={
                                            selectedValue === option.value
                                                ? 'pathway-option option-selected'
                                                : 'pathway-option'
                                        }
                                        onClick={() =>
                                            setters[step](option.value as never)
                                        }
                                    >
                                        <span>{option.label}</span>
                                        <span className="option-indicator">
                                            {selectedValue === option.value ? '✓' : '+'}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="pathway-navigation">
                            <button
                                type="button"
                                className="pathway-back"
                                onClick={handleBack}
                                disabled={step === 0}
                            >
                                <ArrowLeft size={17} />
                                Back
                            </button>

                            <button
                                type="button"
                                className="pathway-next"
                                onClick={handleContinue}
                                disabled={!selectedValue}
                            >
                                {step === 2 ? 'Discover my pathway' : 'Continue'}
                                <ArrowRight size={17} />
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="pathway-complete">
                        <span className="section-kicker">
                            YOUR PERSONAL PATHWAY
                        </span>

                        <h3>Your direction is taking shape.</h3>

                        <div className="pathway-summary">
                            <p><strong>Your role:</strong> {role && roleLabels[role]}</p>
                            <p><strong>Your goal:</strong> {goal && goalLabels[goal]}</p>
                            <p><strong>Your availability:</strong> {bandwidth && bandwidthLabels[bandwidth]}</p>
                        </div>

                        <div className="pathway-pace">
                            <strong>Your suggested pace</strong>
                            <p>{bandwidth && paceMessage[bandwidth]}</p>
                        </div>

                        <h3 className="pathway-roadmap-title">
                            Your three-stage roadmap
                        </h3>

                        <div className="pathway-roadmap">
                            {stageTitles.map((title, index) => {
                                const initiative = recommendations[index]

                                return (
                                    <div className="pathway-stage" key={title}>
                                        <span className="pathway-stage-number">
                                            0{index + 1}
                                        </span>

                                        <div>
                                            <h4>{title}</h4>
                                            <p>{stageDescriptions[index]}</p>

                                            {initiative ? (
                                                <button
                                                    type="button"
                                                    className="pathway-recommendation"
                                                    onClick={() => {
                                                        window.dispatchEvent(
                                                            new CustomEvent('interactup:open-initiative', {
                                                                detail: { id: initiative.id },
                                                            })
                                                        )
                                                    }}
                                                >
                                                    <span>EXPLORE THIS INITIATIVE ↗</span>
                                                    <strong>{initiative.name}</strong>
                                                    <p>{initiative.description}</p>
                                                </button>
                                            ) : (
                                                <div className="pathway-recommendation">
                                                    <span>YOUR NEXT ACTION</span>
                                                    <strong>
                                                        {index === 1
                                                            ? 'Review available opportunities'
                                                            : 'Plan your next step'}
                                                    </strong>
                                                    <p>
                                                        Explore the ecosystem and check which
                                                        activities are currently available to you.
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {recommendations.length === 0 && (
                            <p>
                                We couldn't find a direct audience match yet.
                                Explore the ecosystem to discover relevant initiatives.
                            </p>
                        )}

                        <div className="pathway-actions">
                            <button
                                type="button"
                                className="pathway-next"
                                onClick={handleShare}
                            >
                                <Copy size={16} />
                                {copied ? 'Link copied!' : 'Share my pathway'}
                            </button>

                            <button
                                type="button"
                                className="pathway-back"
                                onClick={handleReset}
                            >
                                <RotateCcw size={16} />
                                Start again
                            </button>
                        </div>

                        <p className="pathway-disclaimer">
                            These are suggested initiatives based on your answers.
                            Availability and access requirements need confirmation.
                        </p>
                    </div>
                )}
            </div>
        </section>
    )
}

export default PathwayCompass
