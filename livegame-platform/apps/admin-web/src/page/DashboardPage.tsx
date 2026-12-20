import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'

type Session = {
  id: number
  uuid: string
  state: string
  stream_url?: string | null
  created_at?: string
  gpu_worker?: { code?: string } | null
}

type Paginated<T> = {
  data: T[]
  total: number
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

export default function DashboardPage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [totalSessions, setTotalSessions] = useState(0)
  const [workersTotal, setWorkersTotal] = useState(0)
  const [workersOnline, setWorkersOnline] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const [sessRes, workerRes] = await Promise.all([
          api.get('/api/v1/sessions', { params: { per_page: 5 } }),
          api.get('/api/v1/workers', { params: { per_page: 100 } }),
        ])

        const sessPaginator: Paginated<Session> = sessRes.data.data
        setSessions(sessPaginator.data ?? [])
        setTotalSessions(sessPaginator.total ?? 0)

        const workerList: Array<{ status: string }> = workerRes.data.data?.data ?? []
        setWorkersTotal(workerList.length)
        setWorkersOnline(workerList.filter((w) => w.status === 'online').length)
      } catch {
        setError('Không thể tải dữ liệu tổng quan.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const activeCount = sessions.filter((s) =>
    ['STARTING', 'READY', 'LIVE', 'STOPPING'].includes(s.state),
  ).length

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tổng quan hệ thống</h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi trạng thái livestream và GPU Worker.
          </p>
        </div>
        <Link
          to="/sessions"
          className="rounded-xl bg-[#0066ff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0052cc]"
        >
          Quản lý Sessions
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-medium text-slate-500">Tổng Sessions</div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {loading ? '—' : totalSessions}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-medium text-slate-500">Đang hoạt động (5 gần nhất)</div>
          <div className="mt-2 text-3xl font-bold text-emerald-600">
            {loading ? '—' : activeCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-medium text-slate-500">GPU Workers Online</div>
          <div className="mt-2 text-3xl font-bold text-[#0066ff]">
            {loading ? '—' : `${workersOnline}/${workersTotal}`}
          </div>
        </div>
      </div>

      {/* Recent sessions */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Livestream Sessions gần đây
          </h2>
          <Link
            to="/sessions"
            className="text-sm font-medium text-[#0066ff] hover:underline"
          >
            Xem tất cả
          </Link>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-slate-500">Đang tải...</div>
        ) : sessions.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">Chưa có session nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">ID</th>
                  <th className="px-6 py-3">UUID</th>
                  <th className="px-6 py-3">Trạng thái</th>
                  <th className="px-6 py-3">GPU Worker</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100">
                    <td className="px-6 py-3.5 font-medium text-slate-900">#{s.id}</td>
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600">{s.uuid}</td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          stateColors[s.state] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {s.state}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">
                      {s.gpu_worker?.code ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}