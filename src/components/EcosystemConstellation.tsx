
import { useState, useRef, useEffect } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { dispatchInquiryPrefill } from '../api/inquiries'
import { initiatives, type Initiative } from '../data/initiatives'

type AudienceFilter = 'all' | 'student' | 'college' | 'brand' | 'professional' | 'founder'

const filters: { label: string; value: AudienceFilter }[] = [
    { label: 'Everyone', value: 'all' },
    { label: 'Students', value: 'student' },
    { label: 'Colleges', value: 'college' },
    { label: 'Brands', value: 'brand' },
    { label: 'Professionals', value: 'professional' },
    { label: 'Founders', value: 'founder' },
]

const pillars = [
    'Soft Skills & Stage',
    'Hard Skills & Careers',
    'Execution & Startups',
    'Wellness & Global',
]

function EcosystemConstellation() {
    const [activeFilter, setActiveFilter] = useState<AudienceFilter>('all')
    const [selectedInitiative, setSelectedInitiative] =
        useState<Initiative | null>(null)
    const [recommendedIds, setRecommendedIds] = useState<string[]>([])

    const sectionRef = useRef<HTMLElement | null>(null)

    useEffect(() => {
        const cards = sectionRef.current?.querySelectorAll('.pillar-card')

        if (!cards) return

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible')
                        observer.unobserve(entry.target)
                    }
                })
            },
            { threshold: 0.15 }
        )

        cards.forEach((card) => {
            card.classList.remove('is-visible')
            observer.observe(card)
        })

        return () => observer.disconnect()
    }, [activeFilter])

    useEffect(() => {
        const loadRecommendations = () => {
            try {
                const saved = localStorage.getItem('interactup-pathway')

                if (!saved) {
                    setRecommendedIds([])
                    return
                }

                const parsed = JSON.parse(saved)

                setRecommendedIds(
                    Array.isArray(parsed.recommendationIds)
                        ? parsed.recommendationIds
                        : []
                )
            } catch {
                setRecommendedIds([])
            }
        }

        const handleOpenInitiative = (event: Event) => {
            const customEvent = event as CustomEvent<{ id: string }>
            const initiative = initiatives.find(
                (item) => item.id === customEvent.detail.id
            )

            if (!initiative) return

            setActiveFilter('all')
            setSelectedInitiative(initiative)

            document.getElementById('ecosystem')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            })
        }

        window.addEventListener(
            'interactup:pathway-updated',
            loadRecommendations
        )

        window.addEventListener(
            'interactup:open-initiative',
            handleOpenInitiative
        )

        return () => {
            window.removeEventListener(
                'interactup:pathway-updated',
                loadRecommendations
            )

            window.removeEventListener(
                'interactup:open-initiative',
                handleOpenInitiative
            )
        }
    }, [])

    const filteredInitiatives = initiatives.filter((initiative) => {
        return (
            activeFilter === 'all' ||
            initiative.audiences.includes(activeFilter)
        )
    })

    return (
        <section
            className="ecosystem-section"
            id="ecosystem"
            ref={sectionRef}>
            <div className="ecosystem-heading">
                <div>
                    <span className="section-kicker">THE ECOSYSTEM</span>
                    <h2>
                        One ecosystem.
                        <br />
                        <span>Many ways to grow.</span>
                    </h2>
                </div>

                <p>
                    Explore the initiatives, communities and experiences
                    that bring the InteractUp ecosystem together.
                    Select any initiative to discover more.
                </p>
            </div>

            <div className="ecosystem-filter">
                <span>EXPLORE AS</span>

                <div className="ecosystem-filter-options">
                    {filters.map((filter) => (
                        <button
                            key={filter.value}
                            type="button"
                            className={
                                activeFilter === filter.value ? 'filter-active' : ''
                            }
                            onClick={() => {
                                setActiveFilter(filter.value)
                                setSelectedInitiative(null)
                            }}
                            aria-pressed={activeFilter === filter.value}
                        >
                            {filter.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="pillar-grid">
                {pillars.map((pillar) => {
                    const pillarInitiatives = filteredInitiatives.filter(
                        (initiative) => initiative.pillar === pillar
                    )

                    return (
                        <div className="pillar-card" key={pillar}>
                            <div className="pillar-card-heading">
                                <span className="pillar-count">
                                    {pillarInitiatives.length} {pillarInitiatives.length === 1 ? 'initiative' : 'initiatives'}
                                </span>
                            </div>

                            <h3>{pillar}</h3>

                            <div className="initiative-list">
                                {pillarInitiatives.length > 0 ? (
                                    pillarInitiatives.map((initiative) => (
                                        <button
                                            type="button"
                                            key={initiative.id}
                                            className={`initiative-node ${selectedInitiative?.id === initiative.id
                                                ? 'initiative-selected'
                                                : ''
                                                } ${recommendedIds.includes(initiative.id)
                                                    ? 'initiative-recommended'
                                                    : ''
                                                }${recommendedIds.length > 0 &&
                                                    !recommendedIds.includes(initiative.id)
                                                    ? 'initiative-muted'
                                                    : ''
                                                }`}
                                            disabled={
                                                recommendedIds.length > 0 &&
                                                !recommendedIds.includes(initiative.id)
                                            }
                                            onClick={() =>
                                                setSelectedInitiative(initiative)
                                            }
                                        >
                                            <span>{initiative.name}</span>
                                            <ArrowUpRight size={16} />
                                        </button>
                                    ))
                                ) : (
                                    <p className="empty-pillar">
                                        No initiatives in this audience filter.
                                    </p>
                                )}
                            </div>
                        </div>
                    )
                })}
            </div>

            {selectedInitiative && (
                <div className="initiative-detail" aria-live="polite">
                    <button
                        type="button"
                        className="detail-close"
                        onClick={() => setSelectedInitiative(null)}
                        aria-label="Close initiative details"
                    >
                        <X size={19} />
                    </button>

                    <span className="section-kicker">
                        {selectedInitiative.pillar}
                    </span>

                    <h3>{selectedInitiative.name}</h3>

                    <div className="detail-description">
                        <span>ABOUT THIS INITIATIVE</span>
                        <p>{selectedInitiative.description}</p>
                    </div>

                    <div className="detail-meta">
                        <div>
                            <span>RELEVANT TO</span>
                            <p>{selectedInitiative.audiences.join(' · ')}</p>
                        </div>

                        <div>
                            <span>ACCESS INFORMATION</span>
                            <p>{selectedInitiative.access}</p>
                        </div>
                    </div>

                    <div className="detail-action">
                        <div>
                            <span>INTERESTED IN THIS INITIATIVE?</span>
                            <p>Get in touch to learn more about participation.</p>
                        </div>

                        <a
                            href="#contact"
                            className="initiative-cta"
                            onClick={() =>
                                dispatchInquiryPrefill({
                                    inquiryType: 'initiative',
                                    audienceRole:
                                        activeFilter === 'all' ? 'student' : activeFilter,
                                    initiativeSlug: selectedInitiative.id,
                                    sourceSection: 'ecosystem',
                                    subject: `Initiative enquiry: ${selectedInitiative.name}`,
                                })
                            }
                        >
                            Enquire about this initiative
                            <ArrowUpRight size={18} />
                        </a>
                    </div>
                </div>
            )}

            <div className="ecosystem-bottom-note">
                <span>INTERACTUP / ECOSYSTEM MAP</span>
                <span>{filteredInitiatives.length} INITIATIVES SHOWN</span>
            </div>
        </section>
    )
}

export default EcosystemConstellation
