import { useEffect, useRef } from 'react'
import Hls from 'hls.js'

type Props = {
  src: string
  orientation?: 'portrait' | 'landscape'
}

export default function HlsPlayer({
  src,
  orientation = 'landscape',
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let hls: Hls | null = null

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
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
      hls?.destroy()
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [src])

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      muted
      playsInline
      className={`${
        orientation === 'portrait'
          ? 'aspect-[9/16] max-h-[70vh]'
          : 'aspect-video'
      } w-full rounded-xl bg-black object-contain`}
    />
  )
}