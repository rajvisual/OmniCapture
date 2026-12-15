import React, { useEffect, useState } from 'react'
import { MicIcon } from './FigmaIcons'

interface MicMeterProps {
  enabled: boolean
  onToggle: () => void
}

export const MicMeter: React.FC<MicMeterProps> = React.memo(({ enabled, onToggle }) => {
  const [micLevelPct, setMicLevelPct] = useState(0)
  const [micDbText, setMicDbText] = useState('—')
  const [micReady, setMicReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    let audioCtx: AudioContext | null = null
    let micStream: MediaStream | null = null
    let rafId = 0

    const initMic = async () => {
      if (!enabled) {
        setMicLevelPct(0)
        setMicDbText('Off')
        return
      }
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
        if (cancelled) {
          micStream.getTracks().forEach((t) => t.stop())
          return
        }
        audioCtx = new AudioContext()
        const source = audioCtx.createMediaStreamSource(micStream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 512
        source.connect(analyser)
        setMicReady(true)

        const buf = new Float32Array(analyser.fftSize)
        let lastUpdate = 0
        const sample = (now: number) => {
          if (cancelled) return
          if (now - lastUpdate >= 66) {
            lastUpdate = now
            analyser.getFloatTimeDomainData(buf)
            let sum = 0
            for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
            const rms = Math.sqrt(sum / buf.length)
            const db = rms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60
            const pct = Math.max(0, Math.min(100, Math.round(((db + 60) / 60) * 100)))
            setMicLevelPct(pct)
            setMicDbText(db <= -59 ? '−∞ dB' : `${Math.round(db)} dB`)
          }
          rafId = window.requestAnimationFrame(sample)
        }
        rafId = window.requestAnimationFrame(sample)
      } catch {
        if (!cancelled) {
          setMicReady(false)
          setMicLevelPct(0)
          setMicDbText('No mic')
        }
      }
    }

    initMic()
    return () => {
      cancelled = true
      if (rafId) window.cancelAnimationFrame(rafId)
      micStream?.getTracks().forEach((t) => t.stop())
      audioCtx?.close().catch(() => {})
    }
  }, [enabled])

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
            PC microphone
          </span>
          <span style={{ fontSize: 11, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
            {micDbText}
          </span>
        </div>
        <div className="meter">
          <div
            className="lvl"
            style={{
              clipPath: `inset(0 ${!enabled || !micReady ? 100 : 100 - micLevelPct}% 0 0)`,
            }}
          />
        </div>
      </div>

      <button
        type="button"
        className={`audio-toggle-sq ${enabled ? 'active' : ''}`}
        onClick={onToggle}
        aria-pressed={enabled}
        aria-label={enabled ? 'Disable PC microphone' : 'Enable PC microphone'}
        title={enabled ? 'PC microphone enabled' : 'PC microphone muted'}
      >
        <MicIcon size={14} />
      </button>
    </div>
  )
})
