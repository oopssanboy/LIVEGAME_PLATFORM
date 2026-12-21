import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api, { getApiErrorMessage } from '../lib/api'

type Account = {
  id: number
  account_name: string
  unique_id: string
  platform_user_id?: string | null
  status: string
  connection_status: string
}

export default function TikTokAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [form, setForm] = useState({
    account_name: '',
    unique_id: '',
    platform_user_id: '',
    status: 'active',
    connection_status: 'disconnected',
  })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/api/v1/accounts', {
        params: { per_page: 50, ...(search ? { search } : {}) },
      })
      setAccounts(res.data.data?.data ?? [])
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách tài khoản.'))
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm({
      account_name: '',
      unique_id: '',
      platform_user_id: '',
      status: 'active',
      connection_status: 'disconnected',
    })
    setShowForm(true)
  }

  const openEdit = (a: Account) => {
    setEditing(a)
    setForm({
      account_name: a.account_name,
      unique_id: a.unique_id,
      platform_user_id: a.platform_user_id ?? '',
      status: a.status,
      connection_status: a.connection_status,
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
        account_name: form.account_name.trim(),
        unique_id: form.unique_id.trim(),
        platform_user_id: form.platform_user_id.trim() || null,
        status: form.status,
        connection_status: form.connection_status,
      }
      if (editing) {
        await api.patch(`/api/v1/accounts/${editing.id}`, payload)
        setMsg(`Đã cập nhật tài khoản ${payload.unique_id}.`)
      } else {
        await api.post('/api/v1/accounts', payload)
        setMsg(`Đã tạo tài khoản ${payload.unique_id}.`)
      }
      setShowForm(false)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu tài khoản.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (a: Account) => {
    if (!window.confirm(`Xóa tài khoản "${a.account_name}"?`)) return
    setError('')
    setMsg('')
    try {
      await api.delete(`/api/v1/accounts/${a.id}`)
      setMsg(`Đã xóa tài khoản ${a.unique_id}.`)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể xóa tài khoản.'))
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">TikTok Accounts</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý tài khoản TikTok dùng cho livestream.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên / unique_id..."
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
          />
          <button
            onClick={openCreate}
            className="rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052cc]"
          >
            + Thêm Account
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

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Tên tài khoản</th>
                <th className="px-4 py-3">Unique ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Kết nối</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    Đang tải...
                  </td>
                </tr>
              )}
              {!loading &&
                accounts.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold text-slate-800">#{a.id}</td>
                    <td className="px-4 py-3 text-slate-800">{a.account_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {a.unique_id}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          a.connection_status === 'connected'
                            ? 'bg-emerald-100 text-emerald-700'
                            : a.connection_status === 'error'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {a.connection_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEdit(a)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                        >
                          Sửa
                        </button>
                        <button
                          onClick={() => handleDelete(a)}
                          className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && accounts.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    Chưa có tài khoản TikTok nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {editing ? `Sửa Account #${editing.id}` : 'Thêm TikTok Account'}
            </h3>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Tên tài khoản
                </label>
                <input
                  required
                  value={form.account_name}
                  onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Unique ID
                </label>
                <input
                  required
                  value={form.unique_id}
                  onChange={(e) => setForm({ ...form, unique_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Platform User ID (tùy chọn)
                </label>
                <input
                  value={form.platform_user_id}
                  onChange={(e) =>
                    setForm({ ...form, platform_user_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  >
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                    <option value="banned">banned</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Kết nối
                  </label>
                  <select
                    value={form.connection_status}
                    onChange={(e) =>
                      setForm({ ...form, connection_status: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  >
                    <option value="disconnected">disconnected</option>
                    <option value="connected">connected</option>
                    <option value="error">error</option>
                  </select>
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