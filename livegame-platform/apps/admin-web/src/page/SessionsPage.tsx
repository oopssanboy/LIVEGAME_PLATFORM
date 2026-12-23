import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api, { getApiErrorMessage } from '../lib/api'
import HlsPlayer from '../components/HlsPlayer'
import LocalStreamPreview from '../components/LocalStreamPreview'

type SessionEvent = {
  id: number
  event_id?: string
  type: string
  payload?: Record<string, unknown> | null
  occurred_at?: string
}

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
  meta?: Record<string, unknown> | null
  gpu_worker?: { id: number; code: string } | null
  tiktok_account?: { id: number; account_name?: string; unique_id?: string } | null
  game_version?: {
    id: number
    version: string
    game?: { id: number; name?: string; code?: string } | null
  } | null
  events?: SessionEvent[]
}

type Options = {
  tik_tok_accounts: {
    id: number
    account_name: string
    unique_id?: string
    status?: string
  }[]
  games: {
    id: number
    name: string
    code: string
    versions: { id: number; version: string }[]
  }[]
  gpu_workers: { id: number; code: string; status: string }[]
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

const STATES = [
  '',
  'CREATED',
  'STARTING',
  'READY',
  'LIVE',
  'STOPPING',
  'ENDED',
  'FAILED',
]
const PER_PAGE = 15

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [stateFilter, setStateFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMsg, setActionMsg] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const [options, setOptions] = useState<Options>({
    tik_tok_accounts: [],
    games: [],
    gpu_workers: [],
  })

  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({
    tiktok_account_id: '',
    game_version_id: '',
    gpu_worker_id: '',
  })
  const [creating, setCreating] = useState(false)

  const [detail, setDetail] = useState<Session | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [editing, setEditing] = useState<Session | null>(null)
  const [editForm, setEditForm] = useState({
    tiktok_account_id: '',
    game_version_id: '',
    gpu_worker_id: '',
  })
  const [savingEdit, setSavingEdit] = useState(false)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string | number> = {
        page,
        per_page: PER_PAGE,
      }
      if (stateFilter) params.state = stateFilter
      const res = await api.get('/api/v1/sessions', { params })
      setSessions(res.data.data?.data ?? [])
      setTotal(res.data.data?.total ?? 0)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách session.'))
    } finally {
      setLoading(false)
    }
  }, [page, stateFilter])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  useEffect(() => {
    const hasPending = sessions.some((s) =>
      ['STARTING', 'READY', 'STOPPING'].includes(s.state),
    )
    if (!hasPending) return

    const timer = window.setInterval(() => {
      loadSessions()
    }, 3000)

    return () => window.clearInterval(timer)
  }, [sessions, loadSessions])

  useEffect(() => {
    api
      .get('/api/v1/options')
      .then((res) => setOptions(res.data.data))
      .catch(() => { })
  }, [])

  const openDetail = async (s: Session) => {
    setDetail(s)
    setDetailLoading(true)
    try {
      const res = await api.get(`/api/v1/sessions/${s.id}`)
      setDetail(res.data.data)
    } catch {
      // Giữ bản hiện có nếu gọi API lỗi
    } finally {
      setDetailLoading(false)
    }
  }

  const runAction = async (id: number, action: 'start' | 'stop') => {
    setBusyId(id)
    setError('')
    setActionMsg('')
    try {
      const res = await api.post(`/api/v1/sessions/${id}/${action}`)
      setActionMsg(res.data.message ?? 'Thao tác thành công.')
      await loadSessions()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Thao tác thất bại.'))
    } finally {
      setBusyId(null)
    }
  }
  const goLive = async (id: number) => {
    setBusyId(id)
    setError('')
    setActionMsg('')
    try {
      const res = await api.post(`/api/v1/sessions/${id}/go-live`)
      setActionMsg(res.data.message ?? 'Đã chuyển LIVE.')
      await loadSessions()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể Go Live.'))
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
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể xóa session.'))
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
      setPage(1)
      await loadSessions()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Tạo session thất bại.'))
    } finally {
      setCreating(false)
    }
  }

  const openEdit = (s: Session) => {
    setEditing(s)
    setEditForm({
      tiktok_account_id: String(s.tiktok_account_id),
      game_version_id: String(s.game_version_id),
      gpu_worker_id: s.gpu_worker_id ? String(s.gpu_worker_id) : '',
    })
  }

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSavingEdit(true)
    setError('')
    try {
      await api.patch(`/api/v1/sessions/${editing.id}`, {
        tiktok_account_id: Number(editForm.tiktok_account_id),
        game_version_id: Number(editForm.game_version_id),
        gpu_worker_id: editForm.gpu_worker_id
          ? Number(editForm.gpu_worker_id)
          : null,
      })
      setEditing(null)
      setActionMsg(`Cập nhật session #${editing.id} thành công.`)
      await loadSessions()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Cập nhật thất bại.'))
    } finally {
      setSavingEdit(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE))

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <LocalStreamPreview />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Livestream Sessions</h1>
          <p className="mt-1 text-sm text-slate-500">Tổng cộng {total} session</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={stateFilter}
            onChange={(e) => {
              setPage(1)
              setStateFilter(e.target.value)
            }}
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
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              TikTok Account
            </label>
            <select
              required
              value={form.tiktok_account_id}
              onChange={(e) =>
                setForm({ ...form, tiktok_account_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            >
              <option value="">-- Chọn tài khoản --</option>
              {options.tik_tok_accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name} ({a.unique_id || `#${a.id}`})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Game / Version
            </label>
            <select
              required
              value={form.game_version_id}
              onChange={(e) =>
                setForm({ ...form, game_version_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            >
              <option value="">-- Chọn game & phiên bản --</option>
              {options.games.flatMap((g) =>
                g.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {g.name} — v{v.version}
                  </option>
                )),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              GPU Worker
            </label>
            <select
              value={form.gpu_worker_id}
              onChange={(e) =>
                setForm({ ...form, gpu_worker_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
            >
              <option value="">Tự động phân bổ</option>
              {options.gpu_workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} ({w.status})
                </option>
              ))}
            </select>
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
                <th className="px-4 py-3">Game / Version</th>
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Runtime / Stream</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    Đang tải...
                  </td>
                </tr>
              )}

              {!loading &&
                sessions.map((s) => {
                  const canStart = s.state === 'CREATED'
                  const canStop = s.state === 'READY' || s.state === 'LIVE'
                  const canDelete =
                    s.state === 'CREATED' || s.state === 'FAILED'
                  const canEdit = s.state === 'CREATED'
                  const busy = busyId === s.id

                  return (
                    <tr key={s.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        #{s.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {s.tiktok_account?.account_name ||
                            `ID ${s.tiktok_account_id}`}
                        </div>
                        <div className="text-xs text-slate-400">
                          {s.tiktok_account?.unique_id || s.uuid.slice(0, 8)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {s.game_version?.game?.name ||
                            `Game ver #${s.game_version_id}`}
                        </div>
                        <div className="text-xs text-slate-400">
                          {s.game_version?.version
                            ? `v${s.game_version.version}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {s.gpu_worker?.code ||
                          (s.gpu_worker_id ? `#${s.gpu_worker_id}` : 'Chưa gán')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${stateColors[s.state] ?? 'bg-slate-100 text-slate-700'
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
                          <button
                            onClick={() => openDetail(s)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Chi tiết
                          </button>
                          {canEdit && (
                            <button
                              onClick={() => openEdit(s)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                            >
                              Sửa
                            </button>
                          )}
                          {canStart && (
                            <button
                              disabled={busy}
                              onClick={() => runAction(s.id, 'start')}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {busy ? '...' : 'Start'}
                            </button>
                          )}
                          {canStop && (
                            <button
                              disabled={busy}
                              onClick={() => runAction(s.id, 'stop')}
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
                          {s.state === 'READY' && (
                            <button
                              disabled={busy}
                              onClick={() => goLive(s.id)}
                              className="rounded-lg bg-[#0066ff] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0052cc] disabled:opacity-50"
                            >
                              {busy ? '...' : 'Go Live'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}

              {!loading && sessions.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Không có session nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>
            Trang {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Trước
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* Modal chi tiết */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Session #{detail.id}
              </h3>
              <button
                onClick={() => setDetail(null)}
                className="text-sm text-slate-500 hover:text-slate-800"
              >
                Đóng
              </button>
            </div>

            <div className="mt-4 space-y-2 text-sm text-slate-700">
              <div>
                <span className="font-semibold">UUID:</span>{' '}
                <span className="font-mono text-xs">{detail.uuid}</span>
              </div>
              <div>
                <span className="font-semibold">State:</span> {detail.state}
              </div>
              <div>
                <span className="font-semibold">TikTok Account:</span>{' '}
                {detail.tiktok_account?.account_name ||
                  `ID ${detail.tiktok_account_id}`}
              </div>
              <div>
                <span className="font-semibold">Game:</span>{' '}
                {detail.game_version?.game?.name ||
                  `Version #${detail.game_version_id}`}{' '}
                {detail.game_version?.version
                  ? `(v${detail.game_version.version})`
                  : ''}
              </div>
              <div>
                <span className="font-semibold">GPU Worker:</span>{' '}
                {detail.gpu_worker?.code ||
                  (detail.gpu_worker_id
                    ? `#${detail.gpu_worker_id}`
                    : 'Chưa gán')}
              </div>
              <div>
                <span className="font-semibold">Runtime ID:</span>{' '}
                {detail.runtime_container_id || '—'}
              </div>
              <div>
                <span className="font-semibold">Stream URL:</span>{' '}
                {detail.stream_url || '—'}
              </div>
              <div>
                <span className="font-semibold">Created:</span>{' '}
                {detail.created_at
                  ? new Date(detail.created_at).toLocaleString()
                  : '—'}
              </div>
            </div>
            {detail.stream_url && detail.stream_url.endsWith('.m3u8') && (
  <div className="mt-4">
    <div className="mb-2 text-sm font-semibold text-slate-800">Livestream</div>
    <HlsPlayer src={detail.stream_url} />
    <div className="mt-2">
      <a
        href={detail.stream_url}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-medium text-[#0066ff] hover:underline"
      >
        Mở .m3u8 trực tiếp (VLC / tab mới)
      </a>
    </div>
  </div>
)}

            <div className="mt-4 border-t border-slate-100 pt-4">
              <div className="mb-2 text-sm font-semibold text-slate-800">
                Lịch sử sự kiện
              </div>
              {detailLoading && (
                <div className="text-xs text-slate-500">
                  Đang tải sự kiện...
                </div>
              )}
              {!detailLoading && detail.events && detail.events.length > 0 && (
                <ul className="max-h-56 space-y-1.5 overflow-auto pr-1 text-xs">
                  {detail.events.map((ev) => (
                    <li key={ev.id} className="rounded-lg bg-slate-50 px-3 py-2">
                      <div className="font-semibold text-slate-700">
                        {ev.type}
                      </div>
                      <div className="text-slate-500">
                        {ev.occurred_at
                          ? new Date(ev.occurred_at).toLocaleString()
                          : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!detailLoading &&
                (!detail.events || detail.events.length === 0) && (
                  <div className="text-xs text-slate-400">
                    Chưa có sự kiện.
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Modal sửa */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Sửa Session #{editing.id}
            </h3>
            <form onSubmit={handleEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  TikTok Account
                </label>
                <select
                  required
                  value={editForm.tiktok_account_id}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      tiktok_account_id: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                >
                  {options.tik_tok_accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name} ({a.unique_id || `#${a.id}`})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Game / Version
                </label>
                <select
                  required
                  value={editForm.game_version_id}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      game_version_id: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                >
                  {options.games.flatMap((g) =>
                    g.versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {g.name} — v{v.version}
                      </option>
                    )),
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  GPU Worker
                </label>
                <select
                  value={editForm.gpu_worker_id}
                  onChange={(e) =>
                    setEditForm({ ...editForm, gpu_worker_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                >
                  <option value="">Tự động phân bổ</option>
                  {options.gpu_workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} ({w.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052cc] disabled:opacity-60"
                >
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}