import React, { useEffect, useState } from 'react'

export interface TourStep {
  target: string
  title: string
  description: string
  placement?: 'right' | 'left' | 'top' | 'bottom'
}

interface SpotlightTourProps {
  open: boolean
  steps: TourStep[]
  stepIndex: number
  onNext: () => void
  onSkip: () => void
}

interface RectBox {
  top: number
  left: number
  width: number
  height: number
}

export const SpotlightTour: React.FC<SpotlightTourProps> = ({
  open,
  steps,
  stepIndex,
  onNext,
  onSkip,
}) => {
  const [rect, setRect] = useState<RectBox | null>(null)
  const step = steps[stepIndex]

  useEffect(() => {
    if (!open || !step) {
      setRect(null)
      return
    }
    const update = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null
      if (!el) {
        setRect(null)
        return
      }
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) {
        setRect(null)
        return
      }
      const pad = 5
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      })
    }
    update()
    const timer = window.setTimeout(update, 120)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, step, stepIndex])

  if (!open || !step) return null

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 760
  const cardW = 310
  const cardH = 158
  const gap = 14

  let placement = step.placement || 'right'
  if (rect) {
    if (placement === 'right' && rect.left + rect.width + gap + cardW > vw - 12) {
      placement = 'bottom'
    }
    if (placement === 'bottom' && rect.top + rect.height + gap + cardH > vh - 12) {
      placement = 'top'
    }
    if (placement === 'top' && rect.top - gap - cardH < 12) {
      placement = 'left'
    }
  }

  let cardTop = Math.round((vh - cardH) / 2)
  let cardLeft = Math.round((vw - cardW) / 2)

  if (rect) {
    if (placement === 'right') {
      cardLeft = Math.min(vw - cardW - 14, rect.left + rect.width + gap)
      cardTop = Math.max(14, Math.min(vh - cardH - 14, rect.top))
    } else if (placement === 'left') {
      cardLeft = Math.max(14, rect.left - cardW - gap)
      cardTop = Math.max(14, Math.min(vh - cardH - 14, rect.top))
    } else if (placement === 'bottom') {
      cardTop = Math.min(vh - cardH - 14, rect.top + rect.height + gap)
      cardLeft = Math.max(14, Math.min(vw - cardW - 14, rect.left + rect.width / 2 - cardW / 2))
    } else {
      cardTop = Math.max(14, rect.top - cardH - gap)
      cardLeft = Math.max(14, Math.min(vw - cardW - 14, rect.left + rect.width / 2 - cardW / 2))
    }
  }

  const isLast = stepIndex >= steps.length - 1

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step.title}
      style={{ position: 'fixed', inset: 0, zIndex: 95 }}
    >
      {/* Dimmed backdrop if target isn't mounted */}
      {!rect && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(8, 10, 16, 0.72)',
          }}
        />
      )}

      {/* Spotlight cutout around the real UI element */}
      {rect && (
        <div
          style={{
            position: 'fixed',
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderRadius: 10,
            border: '2px solid var(--accent)',
            boxShadow: '0 0 0 9999px rgba(8, 10, 16, 0.72), 0 0 18px rgba(109, 94, 252, 0.45)',
            pointerEvents: 'none',
            transition: 'all 0.2s ease',
          }}
        />
      )}

      {/* Pointing coachmark popover */}
      <div
        className="card"
        style={{
          position: 'fixed',
          top: cardTop,
          left: cardLeft,
          width: cardW,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
          border: '1px solid var(--accent)',
          transition: 'all 0.2s ease',
        }}
      >
        {/* Pointer arrow */}
        {rect && placement === 'right' && (
          <div
            style={{
              position: 'absolute',
              left: -8,
              top: Math.max(16, Math.min(cardH - 24, rect.top + rect.height / 2 - cardTop - 6)),
              width: 0,
              height: 0,
              borderTop: '7px solid transparent',
              borderBottom: '7px solid transparent',
              borderRight: '8px solid var(--accent)',
            }}
          />
        )}
        {rect && placement === 'left' && (
          <div
            style={{
              position: 'absolute',
              right: -8,
              top: Math.max(16, Math.min(cardH - 24, rect.top + rect.height / 2 - cardTop - 6)),
              width: 0,
              height: 0,
              borderTop: '7px solid transparent',
              borderBottom: '7px solid transparent',
              borderLeft: '8px solid var(--accent)',
            }}
          />
        )}
        {rect && placement === 'bottom' && (
          <div
            style={{
              position: 'absolute',
              top: -8,
              left: Math.max(18, Math.min(cardW - 26, rect.left + rect.width / 2 - cardLeft - 6)),
              width: 0,
              height: 0,
              borderLeft: '7px solid transparent',
              borderRight: '7px solid transparent',
              borderBottom: '8px solid var(--accent)',
            }}
          />
        )}
        {rect && placement === 'top' && (
          <div
            style={{
              position: 'absolute',
              bottom: -8,
              left: Math.max(18, Math.min(cardW - 26, rect.left + rect.width / 2 - cardLeft - 6)),
              width: 0,
              height: 0,
              borderLeft: '7px solid transparent',
              borderRight: '7px solid transparent',
              borderTop: '8px solid var(--accent)',
            }}
          />
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="cap" style={{ color: 'var(--accent)', fontSize: 10.5 }}>
            STEP {stepIndex + 1} OF {steps.length}
          </span>
        </div>

        <div>
          <h4 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
            {step.title}
          </h4>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
            {step.description}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <button
            type="button"
            className="btn"
            onClick={onSkip}
            style={{ padding: '5px 12px', fontSize: 12 }}
          >
            Skip
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={onNext}
            style={{ padding: '5px 14px', fontSize: 12 }}
          >
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
