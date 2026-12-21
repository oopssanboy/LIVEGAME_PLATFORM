import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api, { getApiErrorMessage } from '../lib/api'

type Worker = {
  id: number
  code: string
  hostname: string
  status: string
  max_sessions: number
  active_sessions: number
  last_heartbeat_at?: string | null
}

export default function WorkersPage() {
  const [workers, setWorkers] = useState<Worker[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Worker | null>(null)
  const [form, setForm] = useState({
    code: '',
    hostname: '',
    status: 'online',
    max_sessions: '4',
  })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/api/v1/workers', {
        params: { per_page: 50, ...(statusFilter ? { status: statusFilter } : {}) },
      })
      setWorkers(res.data.data?.data ?? [])
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách GPU Worker.'))
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm({ code: '', hostname: '', status: 'online', max_sessions: '4' })
    setShowForm(true)
  }

  const openEdit = (w: Worker) => {
    setEditing(w)
    setForm({
      code: w.code,
      hostname: w.hostname,
      status: w.status,
      max_sessions: String(w.max_sessions),
    })
    setShowForm(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setMsg('')
    try {
      const payload = {
        code: form.code.trim(),
        hostname: form.hostname.trim(),
        status: form.status,
        max_sessions: Number(form.max_sessions),
      }
      if (editing) {
        await api.patch(`/api/v1/workers/${editing.id}`, payload)
        setMsg(`Đã cập nhật worker ${payload.code}.`)
      } else {
        await api.post('/api/v1/workers', payload)
        setMsg(`Đã tạo worker ${payload.code}.`)
      }
      setShowForm(false)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu GPU Worker.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (w: Worker) => {
    if (!window.confirm(`Xóa GPU Worker "${w.code}"?`)) return
    setError('')
    setMsg('')
    try {
      await api.delete(`/api/v1/workers/${w.id}`)
      setMsg(`Đã xóa worker ${w.code}.`)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể xóa GPU Worker.'))
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">GPU Workers</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý máy chủ GPU và theo dõi công suất phiên.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0066ff]"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="online">online</option>
            <option value="offline">offline</option>
            <option value="maintenance">maintenance</option>
          </select>
          <button
            onClick={openCreate}
            className="rounded-xl bg-[#0066ff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0052cc]"
          >
            + Thêm Worker
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {msg}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {loading && (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Đang tải...
          </div>
        )}

        {!loading &&
          workers.map((w) => {
            const percent =
              w.max_sessions > 0
                ? Math.min(100, (w.active_sessions / w.max_sessions) * 100)
                : 0
            const statusCls =
              w.status === 'online'
                ? 'bg-emerald-100 text-emerald-700'
                : w.status === 'maintenance'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-red-100 text-red-700'

            return (
              <div
                key={w.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-slate-900">{w.code}</div>
                    <div className="text-xs text-slate-500">{w.hostname}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCls}`}
                  >
                    {w.status}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-slate-500">
                    <span>Công suất phiên</span>
                    <span className="font-semibold text-slate-700">
                      {w.active_sessions} / {w.max_sessions}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        percent >= 90
                          ? 'bg-red-500'
                          : percent >= 70
                            ? 'bg-amber-500'
                            : 'bg-[#0066ff]'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <div className="text-xs text-slate-500">
                    Heartbeat:{' '}
                    {w.last_heartbeat_at
                      ? new Date(w.last_heartbeat_at).toLocaleString()
                      : 'Chưa có'}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEdit(w)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                    >
                      Sửa
                    </button>
                    <button
                      onClick={() => handleDelete(w)}
                      disabled={w.active_sessions > 0}
                      title={
                        w.active_sessions > 0
                          ? 'Không thể xóa khi đang có session hoạt động'
                          : ''
                      }
                      className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            )
          })}

        {!loading && workers.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            Chưa có GPU Worker nào.
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {editing ? `Sửa Worker: ${editing.code}` : 'Thêm GPU Worker'}
            </h3>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Code
                </label>
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="VD: worker-02"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Hostname
                </label>
                <input
                  required
                  value={form.hostname}
                  onChange={(e) => setForm({ ...form, hostname: e.target.value })}
                  placeholder="VD: gpu-node-2.local"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Trạng thái
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  >
                    <option value="online">online</option>
                    <option value="offline">offline</option>
                    <option value="maintenance">maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Max sessions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    required
                    value={form.max_sessions}
                    onChange={(e) =>
                      setForm({ ...form, max_sessions: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052cc] disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}