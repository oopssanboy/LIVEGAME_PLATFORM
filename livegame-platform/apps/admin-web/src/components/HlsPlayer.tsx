import { useEffect, useRef } from 'react'
import Hls from 'hls.js'

type Props = {
  src: string
}

export default function HlsPlayer({ src }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let hls: Hls | null = null

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari native HLS
      video.src = src
    } else if (Hls.isSupported()) {
      hls = new Hls({
        lowLatencyMode: true,
        backBufferLength: 30,
      })
      hls.loadSource(src)
      hls.attachMedia(video)
    } else {
      console.error('Trình duyệt không hỗ trợ HLS')
    }

    return () => {
      if (hls) hls.destroy()
    }
  }, [src])

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      muted
      playsInline
      className="aspect-video w-full rounded-xl bg-black"
    />
  )
}