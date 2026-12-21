import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api from '../lib/api'

type Region = {
  id: number
  code: string
  name: string
}

type WarMatch = {
  id: string
  session_id: string
  status: string
  mode: string
  region_a_id: number
  region_b_id: number
  region_a_name?: string
  region_b_name?: string
  rope_final?: number | null
  winner_side?: string | null
  end_reason?: string | null
  version: number
  started_at?: string | null
  ended_at?: string | null
  created_at?: string
}

const STATUSES = ['', 'LOBBY', 'COUNTDOWN', 'FIGHTING', 'OVERTIME', 'PAUSED', 'RESULT', 'INTERMISSION', 'CANCELLED']

const statusColors: Record<string, string> = {
  LOBBY: 'bg-slate-100 text-slate-700',
  COUNTDOWN: 'bg-amber-100 text-amber-700',
  FIGHTING: 'bg-emerald-100 text-emerald-700',
  OVERTIME: 'bg-orange-100 text-orange-700',
  PAUSED: 'bg-purple-100 text-purple-700',
  RESULT: 'bg-blue-100 text-blue-700',
  INTERMISSION: 'bg-slate-200 text-slate-600',
  CANCELLED: 'bg-red-100 text-red-700',
}

export default function WarPage() {
  const [matches, setMatches] = useState<WarMatch[]>([])
  const [regions, setRegions] = useState<Region[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMsg, setActionMsg] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ session_id: '', region_a_id: '', region_b_id: '' })
  const [creating, setCreating] = useState(false)

  const loadMatches = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string | number> = { per_page: 20 }
      if (statusFilter) params.status = statusFilter
      const res = await api.get('/api/v1/war/matches', { params })
      const paginator = res.data.data
      setMatches(paginator.data ?? [])
    } catch {
      setError('Không thể tải danh sách trận đấu.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    loadMatches()
  }, [loadMatches])

  useEffect(() => {
    api
      .get('/api/v1/war/regions')
      .then((res) => setRegions(res.data.data ?? []))
      .catch(() => setRegions([]))
  }, [])

  const sendCommand = async (id: string, type: string, payload?: Record<string, unknown>) => {
    setBusyId(id)
    setError('')
    setActionMsg('')
    try {
      const res = await api.post(`/api/v1/war/matches/${id}/command`, { type, payload })
      setActionMsg(res.data.message ?? 'Đã gửi lệnh.')
      await loadMatches()
    } catch {
      setError('Không gửi được lệnh điều khiển trận.')
    } finally {
      setBusyId(null)
    }
  }

  const handleBan = async (match: WarMatch) => {
    const viewerId = window.prompt('Nhập platform_user_id của viewer cần chặn:')
    if (!viewerId) return
    setBusyId(match.id)
    setError('')
    setActionMsg('')
    try {
      const res = await api.post(`/api/v1/war/matches/${match.id}/viewers/ban`, {
        viewer_id: viewerId,
      })
      setActionMsg(res.data.message ?? 'Đã gửi yêu cầu chặn viewer.')
    } catch {
      setError('Không chặn được viewer.')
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
      const res = await api.post('/api/v1/war/matches', {
        session_id: form.session_id.trim(),
        region_a_id: Number(form.region_a_id),
        region_b_id: Number(form.region_b_id),
        mode: 'manual',
      })
      setActionMsg(res.data.message ?? 'Đã tạo trận đấu.')
      setShowCreate(false)
      setForm({ session_id: '', region_a_id: '', region_b_id: '' })
      await loadMatches()
    } catch {
      setError('Không tạo được trận đấu. Kiểm tra session_id và tỉnh thành.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Province War</h1>
          <p className="text-sm text-slate-500">Quản lý trận đấu Đại Chiến Tỉnh Thành</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s || 'Tất cả trạng thái'}
              </option>
            ))}
          </select>
          <button
            onClick={() => loadMatches()}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Làm mới
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {showCreate ? 'Đóng' : 'Tạo trận'}
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {actionMsg && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{actionMsg}</div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-3">
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Session ID (UUID)</label>
            <input
              value={form.session_id}
              onChange={(e) => setForm({ ...form, session_id: e.target.value })}
              required
              placeholder="00000000-0000-0000-0000-000000000000"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tỉnh phe A</label>
            <select
              value={form.region_a_id}
              onChange={(e) => setForm({ ...form, region_a_id: e.target.value })}
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Chọn tỉnh</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tỉnh phe B</label>
            <select
              value={form.region_b_id}
              onChange={(e) => setForm({ ...form, region_b_id: e.target.value })}
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Chọn tỉnh</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {creating ? 'Đang tạo...' : 'Tạo trận thủ công'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Trận đấu</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Session</th>
              <th className="px-4 py-3">Kết quả</th>
              <th className="px-4 py-3">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Đang tải...
                </td>
              </tr>
            ) : matches.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Chưa có trận đấu nào.
                </td>
              </tr>
            ) : (
              matches.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800">
                      {m.region_a_name} vs {m.region_b_name}
                    </div>
                    <div className="text-xs text-slate-400">{m.id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        statusColors[m.status] ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{m.session_id}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {m.winner_side ? `${m.winner_side} thắng` : '—'}
                    {m.end_reason ? ` (${m.end_reason})` : ''}
                    {m.rope_final != null ? ` · dây ${Number(m.rope_final).toFixed(0)}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        disabled={busyId === m.id}
                        onClick={() => sendCommand(m.id, 'war.match.start')}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                      >
                        Bắt đầu
                      </button>
                      <button
                        disabled={busyId === m.id}
                        onClick={() => sendCommand(m.id, 'war.match.pause')}
                        className="rounded-lg bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-60"
                      >
                        Tạm dừng
                      </button>
                      <button
                        disabled={busyId === m.id}
                        onClick={() => sendCommand(m.id, 'war.match.resume')}
                        className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                      >
                        Tiếp tục
                      </button>
                      <button
                        disabled={busyId === m.id}
                        onClick={() => sendCommand(m.id, 'war.match.cancel')}
                        className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        Hủy
                      </button>
                      <button
                        disabled={busyId === m.id}
                        onClick={() => handleBan(m)}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                      >
                        Chặn viewer
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
