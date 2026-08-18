import React, { useEffect, useRef, useState } from 'react'
import { drawPortrait, PW, PH } from './pixelPortrait.js'

// Portrait pixel « hi-bit » rendu sur un petit canvas PW×PH, mis à l'échelle
// en nearest-neighbor (image-rendering: pixelated). Clignement discret quand
// le portrait est grand (bulle de dialogue).
export default function Portrait({ spec, size = 56, expression = 'neutre', blink = false, className = '' }) {
  const canvasRef = useRef(null)
  const [wink, setWink] = useState(false)

  // Clignement occasionnel (seulement sur les grands portraits).
  useEffect(() => {
    if (!blink || !spec || spec.style === 'serpent') return undefined
    let alive = true
    let t
    const loop = () => {
      const delay = 2600 + Math.random() * 3200
      t = setTimeout(() => {
        if (!alive) return
        setWink(true)
        setTimeout(() => alive && setWink(false), 130)
        loop()
      }, delay)
    }
    loop()
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [blink, spec])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !spec) return
    const buf = drawPortrait(spec, wink ? 'cligne' : expression)
    const ctx = canvas.getContext('2d')
    const img = ctx.createImageData(PW, PH)
    img.data.set(buf.px)
    ctx.putImageData(img, 0, 0)
  }, [spec, expression, wink])

  if (!spec) return null
  return (
    <canvas
      ref={canvasRef}
      width={PW}
      height={PH}
      className={`portrait ${className}`}
      style={{ width: size, height: (size * PH) / PW, imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  )
}
