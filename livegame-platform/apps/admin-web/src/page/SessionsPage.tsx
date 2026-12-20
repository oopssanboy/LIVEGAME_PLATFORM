import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api from '../lib/api'

type Session = {
  id: number
  uuid: string
  state: string
  stream_url?: string | null
  runtime_container_id?: string | null
  gpu_worker_id?: number | null
  tiktok_account_id: number
  game_version_id: number
  created_at?: string
  gpu_worker?: { id: number; code: string } | null
  tiktok_account?: { id: number; account_name?: string; unique_id?: string } | null
  game_version?: {
    id: number
    version: string
    game?: { id: number; name?: string; code?: string } | null
  } | null
}

const stateColors: Record<string, string> = {
  CREATED: 'bg-slate-100 text-slate-700',
  STARTING: 'bg-amber-100 text-amber-700',
  READY: 'bg-blue-100 text-blue-700',
  LIVE: 'bg-emerald-100 text-emerald-700',
  STOPPING: 'bg-orange-100 text-orange-700',
  ENDED: 'bg-slate-200 text-slate-600',
  FAILED: 'bg-red-100 text-red-700',
}

const STATES = ['', 'CREATED', 'STARTING', 'READY', 'LIVE', 'STOPPING', 'ENDED', 'FAILED']

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [total, setTotal] = useState(0)
  const [stateFilter, setStateFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMsg, setActionMsg] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({
    tiktok_account_id: '',
    game_version_id: '',
    gpu_worker_id: '',
  })
  const [creating, setCreating] = useState(false)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string | number> = { per_page: 20 }
      if (stateFilter) params.state = stateFilter
      const res = await api.get('/api/v1/sessions', { params })
      const paginator = res.data.data
      setSessions(paginator.data ?? [])
      setTotal(paginator.total ?? 0)
    } catch {
      setError('Không thể tải danh sách session.')
    } finally {
      setLoading(false)
    }
  }, [stateFilter])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  const handleAction = async (id: number, action: 'start' | 'stop') => {
    setBusyId(id)
    setError('')
    setActionMsg('')
    try {
      const res = await api.post(`/api/v1/sessions/${id}/${action}`)
      setActionMsg(res.data.message ?? 'Thao tác thành công.')
      await loadSessions()
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } }
      setError(axiosErr?.response?.data?.message ?? 'Thao tác thất bại.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm(`Xóa session #${id}?`)) return
    setBusyId(id)
    setError('')
    setActionMsg('')
    try {
      await api.delete(`/api/v1/sessions/${id}`)
      setActionMsg(`Đã xóa session #${id}.`)
      await loadSessions()
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } }
      setError(axiosErr?.response?.data?.message ?? 'Không thể xóa session.')
    } finally {
      setBusyId(null)
    }
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setCreating(true)
    setError('')
    setActionMsg('')
    try {
      await api.post('/api/v1/sessions', {
        tiktok_account_id: Number(form.tiktok_account_id),
        game_version_id: Number(form.game_version_id),
        gpu_worker_id: form.gpu_worker_id ? Number(form.gpu_worker_id) : null,
      })
      setShowCreate(false)
      setForm({ tiktok_account_id: '', game_version_id: '', gpu_worker_id: '' })
      setActionMsg('Tạo session thành công.')
      await loadSessions()
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { message?: string; errors?: Record<string, string[]> } }
      }
      const firstError = axiosErr?.response?.data?.errors
        ? Object.values(axiosErr.response.data.errors)[0]?.[0]
        : undefined
      setError(
        firstError ??
          axiosErr?.response?.data?.message ??
          'Tạo session thất bại.',
      )
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Livestream Sessions</h1>
          <p className="mt-1 text-sm text-slate-500">Tổng cộng {total} session</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm outline-none focus:border-[#0066ff]"
          >
            {STATES.map((s) => (
              <option key={s} value={s}>
                {s || 'Tất cả trạng thái'}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-xl bg-[#0066ff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0052cc]"
          >
            + Tạo Session
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {actionMsg}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              TikTok Account ID
            </label>
            <input
              type="number"
              required
              min={1}
              value={form.tiktok_account_id}
              onChange={(e) =>
                setForm({ ...form, tiktok_account_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Game Version ID
            </label>
            <input
              type="number"
              required
              min={1}
              value={form.game_version_id}
              onChange={(e) =>
                setForm({ ...form, game_version_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              GPU Worker ID (tùy chọn)
            </label>
            <input
              type="number"
              min={1}
              value={form.gpu_worker_id}
              onChange={(e) =>
                setForm({ ...form, gpu_worker_id: e.target.value })
              }
              placeholder="Để trống = tự động"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0052cc] disabled:opacity-60"
            >
              {creating ? 'Đang tạo...' : 'Tạo'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">TikTok Account</th>
                <th className="px-4 py-3">Game Version</th>
                <th className="px-4 py-3">GPU Worker</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Runtime / Stream</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                    Đang tải...
                  </td>
                </tr>
              )}

              {!loading &&
                sessions.map((s) => {
                  const canStart = s.state === 'CREATED'
                  const canStop = s.state === 'READY' || s.state === 'LIVE'
                  const canDelete = s.state === 'CREATED' || s.state === 'FAILED'
                  const busy = busyId === s.id

                  return (
                    <tr key={s.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        #{s.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {s.tiktok_account?.account_name || `ID ${s.tiktok_account_id}`}
                        </div>
                        <div className="text-xs text-slate-400">
                          {s.tiktok_account?.unique_id || s.uuid.slice(0, 8)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {s.game_version?.game?.name || `Game ver #${s.game_version_id}`}
                        </div>
                        <div className="text-xs text-slate-400">
                          {s.game_version?.version ? `v${s.game_version.version}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {s.gpu_worker?.code ||
                          (s.gpu_worker_id ? `#${s.gpu_worker_id}` : 'Chưa gán')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            stateColors[s.state] ?? 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {s.state}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {s.stream_url ? (
                          <a
                            href={s.stream_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#0066ff] hover:underline"
                          >
                            Stream URL
                          </a>
                        ) : (
                          s.runtime_container_id || '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {canStart && (
                            <button
                              disabled={busy}
                              onClick={() => handleAction(s.id, 'start')}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {busy ? '...' : 'Start'}
                            </button>
                          )}
                          {canStop && (
                            <button
                              disabled={busy}
                              onClick={() => handleAction(s.id, 'stop')}
                              className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                            >
                              {busy ? '...' : 'Stop'}
                            </button>
                          )}
                          {canDelete && (
                            <button
                              disabled={busy}
                              onClick={() => handleDelete(s.id)}
                              className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              Xóa
                            </button>
                          )}
                          {!canStart && !canStop && !canDelete && (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}

              {!loading && sessions.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Không có session nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}