import React, { useEffect, useRef, useState } from 'react'

interface H264StreamCanvasProps {
  streamId: string | null
  objectFit?: 'contain' | 'cover'
  rotation?: 0 | 90 | 180 | 270
  label?: string
  style?: React.CSSProperties
  onFirstFrame?: (w: number, h: number) => void
  onTapScaled?: (normX: number, normY: number) => void
  onSwipeScaled?: (x1: number, y1: number, x2: number, y2: number) => void
  onRetry?: () => void
}

function extractAvcCodec(annexB: Uint8Array): string {
  for (let i = 0; i < annexB.length - 6; i++) {
    let startLen = 0
    if (annexB[i] === 0 && annexB[i + 1] === 0 && annexB[i + 2] === 1) {
      startLen = 3
    } else if (
      annexB[i] === 0 &&
      annexB[i + 1] === 0 &&
      annexB[i + 2] === 0 &&
      annexB[i + 3] === 1
    ) {
      startLen = 4
    }
    if (startLen > 0) {
      const nalIdx = i + startLen
      const nalType = annexB[nalIdx] & 0x1f
      if (nalType === 7 && nalIdx + 3 < annexB.length) {
        const hex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase()
        return `avc1.${hex(annexB[nalIdx + 1])}${hex(annexB[nalIdx + 2])}${hex(annexB[nalIdx + 3])}`
      }
    }
  }
  return 'avc1.42E01E'
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length)
  out.set(a, 0)
  out.set(b, a.length)
  return out
}

const codecConfigCache = new Map<string, VideoDecoderConfig>()

async function pickDecoderConfig(
  detectedCodec: string,
  preferSoftwareOnly: boolean
): Promise<VideoDecoderConfig | null> {
  const cacheKey = `${detectedCodec}|${preferSoftwareOnly ? 'sw' : 'hw'}`
  const cached = codecConfigCache.get(cacheKey)
  if (cached) return cached

  const codecs = Array.from(
    new Set([detectedCodec, 'avc1.640028', 'avc1.4D401F', 'avc1.42E01E'])
  )
  const modes: HardwareAcceleration[] = preferSoftwareOnly
    ? ['prefer-software']
    : ['prefer-hardware', 'no-preference', 'prefer-software']

  for (const hw of modes) {
    for (const codec of codecs) {
      try {
        const cfg: VideoDecoderConfig = {
          codec,
          optimizeForLatency: true,
          hardwareAcceleration: hw,
        }
        const support = await VideoDecoder.isConfigSupported(cfg)
        if (support.supported) {
          codecConfigCache.set(cacheKey, cfg)
          return cfg
        }
      } catch {
        // try next combination
      }
    }
  }
  return null
}

export const H264StreamCanvas: React.FC<H264StreamCanvasProps> = React.memo(
  ({
    streamId,
    objectFit = 'contain',
    rotation = 0,
    label = 'Connecting phone video…',
    style,
    onFirstFrame,
    onTapScaled,
    onSwipeScaled,
    onRetry,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const swipeStartRef = useRef<{ rx: number; ry: number } | null>(null)
    const suppressClickRef = useRef<boolean>(false)
    const onFirstFrameRef = useRef(onFirstFrame)
    onFirstFrameRef.current = onFirstFrame
    const rotationRef = useRef<0 | 90 | 180 | 270>(rotation)
    rotationRef.current = rotation
    const [hasFrame, setHasFrame] = useState(false)
    const [decoderErr, setDecoderErr] = useState<string | null>(null)

    useEffect(() => {
      setHasFrame(false)
      setDecoderErr(null)
      if (!streamId) return
      if (typeof VideoDecoder === 'undefined') {
        setDecoderErr('WebCodecs VideoDecoder is unavailable in this environment.')
        return
      }

      let disposed = false
      let decoder: VideoDecoder | null = null
      let configured = false
      let gotKeyFrame = false
      let configData: Uint8Array | null = null
      let lastKeyData: Uint8Array | null = null
      let lastKeyTimestampUs = 0
      let notifiedDims = false
      let useSoftware = false
      let configureInFlight: Promise<void> | null = null
      let cachedCtx: CanvasRenderingContext2D | null = null
      let cachedCanvasEl: HTMLCanvasElement | null = null

      const drawFrame = (frame: VideoFrame) => {
        try {
          const canvas = canvasRef.current
          if (!canvas) return
          const deg = rotationRef.current || 0
          const swap = deg === 90 || deg === 270
          const outW = swap ? frame.displayHeight : frame.displayWidth
          const outH = swap ? frame.displayWidth : frame.displayHeight
          if (canvas.width !== outW || canvas.height !== outH) {
            canvas.width = outW
            canvas.height = outH
            cachedCtx = null
          }
          if (!cachedCtx || cachedCanvasEl !== canvas) {
            cachedCanvasEl = canvas
            cachedCtx = canvas.getContext('2d', { alpha: false })
          }
          if (cachedCtx) {
            if (deg === 0) {
              cachedCtx.drawImage(frame, 0, 0, outW, outH)
            } else {
              cachedCtx.imageSmoothingEnabled = true
              cachedCtx.imageSmoothingQuality = 'medium'
              cachedCtx.save()
              cachedCtx.translate(outW / 2, outH / 2)
              cachedCtx.rotate((deg * Math.PI) / 180)
              cachedCtx.drawImage(
                frame,
                -frame.displayWidth / 2,
                -frame.displayHeight / 2,
                frame.displayWidth,
                frame.displayHeight
              )
              cachedCtx.restore()
            }
          }
          if (!notifiedDims) {
            notifiedDims = true
            setHasFrame(true)
            setDecoderErr(null)
            onFirstFrameRef.current?.(outW, outH)
          }
        } finally {
          frame.close()
        }
      }

      const initDecoder = () => {
        if (decoder && decoder.state !== 'closed') {
          try {
            decoder.close()
          } catch {
            // ignore
          }
        }
        decoder = new VideoDecoder({
          output: (frame) => {
            if (disposed) {
              frame.close()
              return
            }
            drawFrame(frame)
          },
          error: (err) => {
            configured = false
            gotKeyFrame = false
            if (!useSoftware && configData && !disposed) {
              useSoftware = true
              void configureFromBytes(configData)
            } else if (!disposed) {
              setDecoderErr(err?.message || 'H.264 decode error')
            }
          },
        })
      }

      const configureFromBytes = async (spsBytes: Uint8Array) => {
        if (disposed) return
        if (configureInFlight) {
          await configureInFlight
          return
        }
        configureInFlight = (async () => {
          const detected = extractAvcCodec(spsBytes)
          const cfg = await pickDecoderConfig(detected, useSoftware)
          if (disposed) return
          if (!cfg) {
            setDecoderErr(`Codec ${detected} unsupported by VideoDecoder.`)
            configured = false
            return
          }
          initDecoder()
          if (!decoder || decoder.state === 'closed') return
          try {
            decoder.configure(cfg)
            configured = true
            gotKeyFrame = false
            setDecoderErr(null)
            // If a keyframe was already buffered before async configure finished, decode it immediately
            if (lastKeyData && configData) {
              const combined = concatBytes(configData, lastKeyData)
              gotKeyFrame = true
              decoder.decode(
                new EncodedVideoChunk({
                  type: 'key',
                  timestamp: lastKeyTimestampUs || performance.now() * 1000,
                  data: combined,
                })
              )
            }
          } catch (e) {
            configured = false
            setDecoderErr(e instanceof Error ? e.message : 'Failed to configure decoder')
          }
        })().finally(() => {
          configureInFlight = null
        })
        await configureInFlight
      }

      initDecoder()

      const off = window.omniApi.onStreamPacket((pkt) => {
        if (disposed || pkt.streamId !== streamId) return

        const bytes =
          pkt.data instanceof Uint8Array ? pkt.data : new Uint8Array(pkt.data as ArrayBuffer)

        if (pkt.isConfig) {
          configData = bytes
          void configureFromBytes(bytes)
          return
        }

        if (pkt.isKeyFrame) {
          lastKeyData = bytes
          lastKeyTimestampUs = pkt.timestampUs
        }

        if (!configured || !decoder || decoder.state !== 'configured') return

        if (decoder.decodeQueueSize > 8 && !pkt.isKeyFrame) {
          return
        }

        if (!gotKeyFrame) {
          if (!pkt.isKeyFrame) return
          gotKeyFrame = true
        }

        const chunkBytes =
          pkt.isKeyFrame && configData ? concatBytes(configData, bytes) : bytes

        try {
          decoder.decode(
            new EncodedVideoChunk({
              type: pkt.isKeyFrame ? 'key' : 'delta',
              timestamp: pkt.timestampUs || performance.now() * 1000,
              data: chunkBytes,
            })
          )
        } catch {
          gotKeyFrame = false
        }
      })

      // Replay cached SPS/PPS + latest keyframe in case packets arrived before React effect attached
      window.omniApi.replayInAppStream(streamId).catch(() => {})

      return () => {
        disposed = true
        off()
        try {
          if (decoder && decoder.state !== 'closed') {
            decoder.close()
          }
        } catch {
          // ignore
        }
        decoder = null
      }
    }, [streamId])

    const getNormalizedPoint = (clientX: number, clientY: number): { rx: number; ry: number } | null => {
      const canvas = canvasRef.current
      if (!canvas || !canvas.width || !canvas.height) return null
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return null

      const videoRatio = canvas.width / canvas.height
      const boxRatio = rect.width / rect.height
      let drawW = rect.width
      let drawH = rect.height
      let offsetX = 0
      let offsetY = 0

      if (objectFit === 'contain') {
        if (boxRatio > videoRatio) {
          drawW = rect.height * videoRatio
          offsetX = (rect.width - drawW) / 2
        } else {
          drawH = rect.width / videoRatio
          offsetY = (rect.height - drawH) / 2
        }
      }

      const relX = (clientX - rect.left - offsetX) / drawW
      const relY = (clientY - rect.top - offsetY) / drawH
      if (relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1) {
        return { rx: relX, ry: relY }
      }
      return null
    }

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!onSwipeScaled || !hasFrame || e.button !== 0) return
      const pt = getNormalizedPoint(e.clientX, e.clientY)
      if (pt) swipeStartRef.current = pt
    }

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!onSwipeScaled || !swipeStartRef.current) return
      const start = swipeStartRef.current
      swipeStartRef.current = null
      const end = getNormalizedPoint(e.clientX, e.clientY)
      if (!end) return
      if (Math.hypot(end.rx - start.rx, end.ry - start.ry) > 0.025) {
        suppressClickRef.current = true
        onSwipeScaled(start.rx, start.ry, end.rx, end.ry)
      }
    }

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false
        return
      }
      if (!onTapScaled || !hasFrame) return
      const pt = getNormalizedPoint(e.clientX, e.clientY)
      if (pt) {
        onTapScaled(pt.rx, pt.ry)
      }
    }

    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...style,
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onClick={handleCanvasClick}
          style={{
            width: '100%',
            height: '100%',
            objectFit,
            background: hasFrame ? '#000' : 'transparent',
            display: 'block',
            cursor: onTapScaled && hasFrame ? 'pointer' : 'default',
          }}
        />

        {!hasFrame && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 16,
              textAlign: 'center',
              color: 'var(--muted)',
              pointerEvents: decoderErr && onRetry ? 'auto' : 'none',
            }}
          >
            <span style={{ fontSize: 12.5 }}>{decoderErr || label}</span>
            {decoderErr && onRetry && (
              <button type="button" className="btn primary" onClick={onRetry}>
                Retry stream
              </button>
            )}
          </div>
        )}
      </div>
    )
  }
)
