import { useState, type FormEvent } from 'react'
import HlsPlayer from './HlsPlayer'

export default function LocalStreamPreview() {
  const [inputUrl, setInputUrl] = useState('')
  const [activeUrl, setActiveUrl] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const value = inputUrl.trim()

    try {
      const parsed = new URL(value)

      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('URL phải sử dụng HTTP hoặc HTTPS.')
      }

      if (!parsed.pathname.toLowerCase().endsWith('.m3u8')) {
        throw new Error('URL phải trỏ tới file playlist .m3u8.')
      }

      setError('')
      setActiveUrl(value)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'URL HLS không hợp lệ.',
      )
      setActiveUrl('')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Local Stream Preview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Xem video game từ Worker / MediaMTX mà không cần tạo TikTok LIVE.
          </p>
        </div>

        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          LOCAL TEST
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 md:flex-row"
      >
        <input
          type="url"
          required
          value={inputUrl}
          onChange={(event) => setInputUrl(event.target.value)}
          placeholder="http://localhost:8888/live/{session_uuid}/index.m3u8"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
        />

        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Phát preview
        </button>

        {activeUrl && (
          <button
            type="button"
            onClick={() => setActiveUrl('')}
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Dừng preview
          </button>
        )}
      </form>

      {error && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {activeUrl ? (
        <div className="mt-5">
          <div className="mb-3 text-sm font-medium text-emerald-700">
            Đang mở luồng HLS
          </div>

          <div className="mx-auto w-full max-w-sm">
            <HlsPlayer src={activeUrl} orientation="portrait" />
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-600">
            Chưa có luồng preview
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Nhập HLS URL của Worker để xem video game tại đây.
          </p>
        </div>
      )}
    </section>
  )
}