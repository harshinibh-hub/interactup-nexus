
import { useMemo, useState } from 'react'
import { Printer, Copy, Check, ArrowUpRight } from 'lucide-react'
import { dispatchInquiryPrefill } from '../api/inquiries'

export default function ImmersionEstimator() {
    const [students, setStudents] = useState(20)
    const [days, setDays] = useState(2)
    const [copied, setCopied] = useState(false)

    const rate = 500

    const total = useMemo(
        () => students * days * rate,
        [students, days]
    )
    const perStudentTotal = days * rate
    const brief = `INTERACTUP — UNIVERSITY IMMERSION PROGRAM

Location: New Delhi
Cohort size: ${students} students
Duration: ${days} days
Starting estimate: ₹${total.toLocaleString('en-IN')}

Rate: ₹500 per student per day.

This is an indicative starting estimate, not a final quotation.
Final programme scope, inclusions and pricing are subject to confirmation by InteractUp.`

    const copyBrief = async () => {
        try {
            await navigator.clipboard.writeText(brief)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
        } catch {
            alert('Copy was unavailable. Please select and copy the brief manually.')
        }
    }

    return (
        <section className="immersion-estimator">
            <div className="estimator-intro">
                <span className="section-kicker">PLAN YOUR IMMERSION</span>
                <h3>Build your cohort estimate.</h3>
                <p>
                    Adjust your cohort size and programme duration
                    to generate an indicative starting budget.
                </p>
            </div>

            <div className="estimator-layout">
                <div className="estimator-controls">

                    <div className="estimator-field">
                        <label htmlFor="student-count">
                            Number of students
                        </label>
                        <div className="estimator-value">
                            {students} students
                        </div>
                        <input
                            id="student-count"
                            type="range"
                            min="20"
                            max="200"
                            step="5"
                            value={students}
                            onChange={(e) => setStudents(Number(e.target.value))}
                        />
                        <div className="estimator-range">
                            <span>20 students</span>
                            <span>200 students</span>
                        </div>
                    </div>

                    <div className="estimator-field">
                        <label htmlFor="programme-days">
                            Programme duration
                        </label>
                        <div className="estimator-value">
                            {days} {days === 1 ? 'day' : 'days'}
                        </div>
                        <input
                            id="programme-days"
                            type="range"
                            min="2"
                            max="7"
                            value={days}
                            onChange={(e) => setDays(Number(e.target.value))}
                        />
                        <div className="estimator-range">
                            <span>2 days</span>
                            <span>7 days</span>
                        </div>
                    </div>

                    <p className="estimator-note">
                        Starting rate: ₹500 per student per day.
                    </p>
                </div>

                <div className="estimator-result">
                    <span className="section-kicker">YOUR STARTING ESTIMATE</span>
                    <div className="estimator-total">
                        ₹{total.toLocaleString('en-IN')}
                    </div>

                    <p>
                        {students} students × {days} days × ₹500
                    </p>

                    <div className="estimator-divider" />
                    <div className="estimator-summary">
                        <span>Cost per student</span>
                        <strong>₹{perStudentTotal.toLocaleString('en-IN')}</strong>
                    </div>

                    <div className="estimator-summary">
                        <span>Cohort size</span>
                        <strong>{students} students</strong>
                    </div>

                    <div className="estimator-summary">
                        <span>Duration</span>
                        <strong>{days} days</strong>
                    </div>

                    <div className="estimator-summary">
                        <span>Location</span>
                        <strong>New Delhi</strong>
                    </div>

                    <div className="estimator-actions">
                        <button type="button" onClick={copyBrief}>
                            {copied ? <Check size={16} /> : <Copy size={16} />}
                            {copied ? 'Copied' : 'Copy proposal brief'}
                        </button>

                        <button type="button" onClick={() => window.print()}>
                            <Printer size={16} />
                            Print estimate
                        </button>

                        <a
                            href="#contact"
                            className="estimator-enquire-link"
                            onClick={() =>
                                dispatchInquiryPrefill({
                                    inquiryType: 'immersion',
                                    audienceRole: 'college',
                                    cohortStudents: students,
                                    programmeDays: days,
                                    sourceSection: 'immersion',
                                    subject: `University Immersion enquiry (${students} students, ${days} days)`,
                                })
                            }
                        >
                            Enquire for cohort
                            <ArrowUpRight size={16} />
                        </a>
                    </div>

                    <p className="estimator-disclaimer">
                        Indicative starting estimate only. Final pricing and
                        programme inclusions require confirmation.
                    </p>
                </div>
            </div>
        </section>
    )
}
