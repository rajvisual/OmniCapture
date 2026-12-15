import React, { useEffect, useState } from 'react'

interface RecordingTimerProps {
  startedAt: number | null
  pausedAt?: number | null
  totalPausedMs?: number
  compact?: boolean
}

function formatTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

export const RecordingTimer: React.FC<RecordingTimerProps> = React.memo(
  ({ startedAt, pausedAt = null, totalPausedMs = 0, compact = false }) => {
    const [elapsedSec, setElapsedSec] = useState(0)

    useEffect(() => {
      if (!startedAt) {
        setElapsedSec(0)
        return
      }
      const tick = () => {
        const effectiveNow = pausedAt ?? Date.now()
        const activeMs = Math.max(0, effectiveNow - startedAt - totalPausedMs)
        setElapsedSec(Math.floor(activeMs / 1000))
      }
      tick()
      if (pausedAt) return
      const id = window.setInterval(tick, 1000)
      return () => window.clearInterval(id)
    }, [startedAt, pausedAt, totalPausedMs])

    return (
      <span
        style={{
          fontSize: compact ? 11.5 : 22,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          letterSpacing: compact ? '0.02em' : '-0.02em',
          color: compact ? '#fff' : startedAt ? 'var(--accent)' : 'var(--text)',
          lineHeight: 1,
        }}
      >
        {formatTime(elapsedSec)}
      </span>
    )
  }
)
