import { useEffect, useState } from 'react'
import api from '../lib/api'

export default function DashboardPage() {
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get('/api/v1/sessions')
      .then((res) => setSessions(res.data.data?.data ?? []))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold text-gray-900">
        Livestream Sessions
      </h2>

      {loading ? (
        <div className="text-sm text-gray-500">Đang tải...</div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">UUID</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-3">{s.id}</td>
                  <td className="px-4 py-3">{s.state}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.uuid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}