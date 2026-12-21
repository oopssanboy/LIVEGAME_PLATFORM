import { useCallback, useEffect, useState, type FormEvent } from 'react'
import api, { getApiErrorMessage } from '../lib/api'

type GameVersion = {
  id: number
  game_id: number
  version: string
  image_ref: string
  status: string
  config?: Record<string, unknown> | null
}

type Game = {
  id: number
  code: string
  name: string
  engine_type: string
  status: string
  versions: GameVersion[]
}

export default function GamesPage() {
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [showGameForm, setShowGameForm] = useState(false)
  const [editingGame, setEditingGame] = useState<Game | null>(null)
  const [gameForm, setGameForm] = useState({
    code: '',
    name: '',
    engine_type: '',
    status: 'active',
  })

  const [versionTarget, setVersionTarget] = useState<Game | null>(null)
  const [editingVersion, setEditingVersion] = useState<GameVersion | null>(null)
  const [versionForm, setVersionForm] = useState({
    version: '',
    image_ref: '',
    status: 'active',
    config: '',
  })

  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/api/v1/games')
      setGames(res.data.data ?? [])
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách game.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openCreateGame = () => {
    setEditingGame(null)
    setGameForm({ code: '', name: '', engine_type: '', status: 'active' })
    setShowGameForm(true)
  }

  const openEditGame = (g: Game) => {
    setEditingGame(g)
    setGameForm({
      code: g.code,
      name: g.name,
      engine_type: g.engine_type,
      status: g.status,
    })
    setShowGameForm(true)
  }

  const handleSaveGame = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setMsg('')
    try {
      if (editingGame) {
        await api.patch(`/api/v1/games/${editingGame.id}`, gameForm)
        setMsg(`Đã cập nhật game ${gameForm.code}.`)
      } else {
        await api.post('/api/v1/games', gameForm)
        setMsg(`Đã tạo game ${gameForm.code}.`)
      }
      setShowGameForm(false)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu game.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteGame = async (g: Game) => {
    if (!window.confirm(`Xóa game "${g.name}" và toàn bộ phiên bản?`)) return
    setError('')
    setMsg('')
    try {
      await api.delete(`/api/v1/games/${g.id}`)
      setMsg(`Đã xóa game ${g.code}.`)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể xóa game.'))
    }
  }

  const openAddVersion = (g: Game) => {
    setVersionTarget(g)
    setEditingVersion(null)
    setVersionForm({
      version: '',
      image_ref: '',
      status: 'active',
      config: '',
    })
  }

  const openEditVersion = (g: Game, v: GameVersion) => {
    setVersionTarget(g)
    setEditingVersion(v)
    setVersionForm({
      version: v.version,
      image_ref: v.image_ref,
      status: v.status,
      config: v.config ? JSON.stringify(v.config) : '',
    })
  }

  const handleSaveVersion = async (e: FormEvent) => {
    e.preventDefault()
    if (!versionTarget) return
    setSaving(true)
    setError('')
    setMsg('')
    try {
      let parsedConfig: Record<string, unknown> | null = null
      if (versionForm.config.trim()) {
        parsedConfig = JSON.parse(versionForm.config)
      }

      const payload = {
        version: versionForm.version.trim(),
        image_ref: versionForm.image_ref.trim(),
        status: versionForm.status,
        config: parsedConfig,
      }

      if (editingVersion) {
        await api.patch(`/api/v1/game-versions/${editingVersion.id}`, payload)
        setMsg(`Đã cập nhật phiên bản v${payload.version}.`)
      } else {
        await api.post(`/api/v1/games/${versionTarget.id}/versions`, payload)
        setMsg(`Đã thêm phiên bản v${payload.version}.`)
      }

      setVersionTarget(null)
      setEditingVersion(null)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu phiên bản.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteVersion = async (v: GameVersion) => {
    if (!window.confirm(`Xóa phiên bản v${v.version}?`)) return
    setError('')
    setMsg('')
    try {
      await api.delete(`/api/v1/game-versions/${v.id}`)
      setMsg(`Đã xóa phiên bản v${v.version}.`)
      await load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể xóa phiên bản.'))
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Games & Versions</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý danh mục game và các phiên bản runtime.
          </p>
        </div>
        <button
          onClick={openCreateGame}
          className="rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052cc]"
        >
          + Thêm Game
        </button>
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

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải...
        </div>
      )}

      {!loading && games.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Chưa có game nào.
        </div>
      )}

      <div className="space-y-4">
        {games.map((g) => (
          <div key={g.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-base font-bold text-slate-900">
                  {g.name}{' '}
                  <span className="text-xs font-mono text-slate-400">({g.code})</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Engine: {g.engine_type} · Status: {g.status}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => openAddVersion(g)}
                  className="rounded-lg bg-[#0066ff] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0052cc]"
                >
                  + Version
                </button>
                <button
                  onClick={() => openEditGame(g)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                >
                  Sửa
                </button>
                <button
                  onClick={() => handleDeleteGame(g)}
                  className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  Xóa
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Version</th>
                    <th className="px-3 py-2">Image Ref</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {g.versions.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                        Chưa có phiên bản nào.
                      </td>
                    </tr>
                  )}
                  {g.versions.map((v) => (
                    <tr key={v.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        v{v.version}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {v.image_ref}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            v.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => openEditVersion(g, v)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                          >
                            Sửa
                          </button>
                          <button
                            onClick={() => handleDeleteVersion(v)}
                            className="rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {showGameForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {editingGame ? `Sửa Game: ${editingGame.code}` : 'Thêm Game'}
            </h3>
            <form onSubmit={handleSaveGame} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Code
                </label>
                <input
                  required
                  value={gameForm.code}
                  onChange={(e) => setGameForm({ ...gameForm, code: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Tên game
                </label>
                <input
                  required
                  value={gameForm.name}
                  onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Engine
                  </label>
                  <input
                    required
                    value={gameForm.engine_type}
                    onChange={(e) =>
                      setGameForm({ ...gameForm, engine_type: e.target.value })
                    }
                    placeholder="unity, unreal..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    value={gameForm.status}
                    onChange={(e) =>
                      setGameForm({ ...gameForm, status: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                  >
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGameForm(false)}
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

      {versionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {editingVersion
                ? `Sửa phiên bản v${editingVersion.version}`
                : `Thêm phiên bản cho ${versionTarget.name}`}
            </h3>
            <form onSubmit={handleSaveVersion} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Version
                </label>
                <input
                  required
                  value={versionForm.version}
                  onChange={(e) =>
                    setVersionForm({ ...versionForm, version: e.target.value })
                  }
                  placeholder="1.0.0"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Image Ref
                </label>
                <input
                  required
                  value={versionForm.image_ref}
                  onChange={(e) =>
                    setVersionForm({ ...versionForm, image_ref: e.target.value })
                  }
                  placeholder="registry/game:1.0.0"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Status
                </label>
                <select
                  value={versionForm.status}
                  onChange={(e) =>
                    setVersionForm({ ...versionForm, status: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0066ff]"
                >
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Config (JSON, tùy chọn)
                </label>
                <textarea
                  rows={3}
                  value={versionForm.config}
                  onChange={(e) =>
                    setVersionForm({ ...versionForm, config: e.target.value })
                  }
                  placeholder='{"resolution":"1920x1080"}'
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-[#0066ff]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setVersionTarget(null)
                    setEditingVersion(null)
                  }}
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