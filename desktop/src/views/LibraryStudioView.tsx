import React, { useEffect, useMemo, useState } from 'react'
import {
  FolderLavenderIcon,
  GridIcon,
  ListIcon,
  PcMonitorIcon,
  PhoneOutlineIcon,
  PlayBadgeIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/FigmaIcons'
import { ActionResult, RecordingItem } from '../types'

interface LibraryStudioViewProps {
  recordings: RecordingItem[]
  recordingsDir: string
  diskFreeBytes: number
  sidebarOpen: boolean
  viewMode: 'list' | 'grid'
  selectedPath: string
  onSelectPath: (path: string) => void
  onChangeViewMode: (mode: 'list' | 'grid') => void
  onRefresh: () => void
  onOpenFolder: () => void
  onGoToCapture: () => void
  onAction: (promise: Promise<ActionResult<unknown>>) => Promise<ActionResult<unknown>>
}

function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  for (const u of units) {
    if (val < 1024) return `${val.toFixed(u === 'B' ? 0 : 1)} ${u}`
    val /= 1024
  }
  return `${val.toFixed(1)} PB`
}

function formatGb(bytes: number): string {
  if (!bytes) return '—'
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function formatFolderShort(dirPath: string): string {
  if (!dirPath) return 'Videos / OmniCapture'
  const normalized = dirPath.replace(/\\/g, '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 2) return parts.join(' / ')
  return `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
}

function toMediaUrl(filePath: string): string {
  return `omni-media://local?path=${encodeURIComponent(filePath)}`
}

function formatRecordingTitle(item: RecordingItem): string {
  const m = item.name.match(
    /^REC_(MOBILE_CAMERA_BACK|MOBILE_CAMERA_FRONT|MOBILE_SCREEN|PC_SCREEN|PHONE_DUAL|DUAL)_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/i
  )
  if (!m) {
    return item.name.replace(/\.[^.]+$/, '')
  }
  const kindMap: Record<string, string> = {
    MOBILE_CAMERA_BACK: 'Mobile Back Camera',
    MOBILE_CAMERA_FRONT: 'Mobile Front Camera',
    MOBILE_SCREEN: 'Mobile Screen',
    PC_SCREEN: 'PC Screen',
    PHONE_DUAL: 'Phone Screen & Camera',
    DUAL: 'PC & Mobile Camera',
  }
  const label = kindMap[m[1].toUpperCase()] || item.category
  const dt = new Date(
    Number(m[2]),
    Number(m[3]) - 1,
    Number(m[4]),
    Number(m[5]),
    Number(m[6]),
    Number(m[7])
  )
  const timeStr = dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${label} · ${timeStr}`
}

export const LibraryStudioView: React.FC<LibraryStudioViewProps> = ({
  recordings,
  recordingsDir,
  diskFreeBytes,
  sidebarOpen,
  viewMode,
  selectedPath,
  onSelectPath,
  onChangeViewMode,
  onRefresh,
  onOpenFolder,
  onGoToCapture,
  onAction,
}) => {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('All recordings')
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'largest'>('newest')

  const [playerItem, setPlayerItem] = useState<RecordingItem | null>(null)
  const [playerError, setPlayerError] = useState<string | null>(null)
  const [rowMenuPath, setRowMenuPath] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<RecordingItem | null>(null)
  const [renameInput, setRenameInput] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RecordingItem | null>(null)

  const counts = useMemo(() => {
    const pc = recordings.filter((r) => r.category === 'PC Screen').length
    const cam = recordings.filter((r) => r.category === 'Mobile Camera').length
    const mob = recordings.filter((r) => r.category === 'Mobile Screen').length
    return { all: recordings.length, pc, cam, mob }
  }, [recordings])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = recordings.filter((item) => {
      if (categoryFilter !== 'All recordings' && item.category !== categoryFilter) return false
      if (q && !item.name.toLowerCase().includes(q)) return false
      return true
    })

    list.sort((a, b) => {
      if (sortOrder === 'oldest') return a.createdAt - b.createdAt
      if (sortOrder === 'largest') return b.sizeBytes - a.sizeBytes
      return b.createdAt - a.createdAt
    })
    return list
  }, [recordings, search, categoryFilter, sortOrder])

  const selected = filtered.find((r) => r.path === selectedPath) || filtered[0] || null

  const openRenameDialog = (item: RecordingItem) => {
    setRenameTarget(item)
    setRenameInput(item.name.replace(/\.(mp4|mkv)$/i, ''))
    setRenameError(null)
  }

  useEffect(() => {
    const onMenuRename = () => {
      if (selected) openRenameDialog(selected)
    }
    const onMenuDelete = () => {
      if (selected) setDeleteTarget(selected)
    }
    window.addEventListener('omni:library-rename', onMenuRename)
    window.addEventListener('omni:library-delete', onMenuDelete)
    return () => {
      window.removeEventListener('omni:library-rename', onMenuRename)
      window.removeEventListener('omni:library-delete', onMenuDelete)
    }
  }, [selected])

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!renameTarget) return
    const cleaned = renameInput.trim()
    if (!cleaned) {
      setRenameError('Enter a valid file name.')
      return
    }
    const ext = `.${renameTarget.ext}`
    const finalName = cleaned.toLowerCase().endsWith(ext) ? cleaned : `${cleaned}${ext}`
    const conflict = recordings.some(
      (r) => r.path !== renameTarget.path && r.name.toLowerCase() === finalName.toLowerCase()
    )
    if (conflict) {
      setRenameError('A file already uses this name. Choose a different name.')
      return
    }

    const res = await onAction(window.omniApi.renameRecording(renameTarget.path, cleaned))
    if (res.ok) {
      setRenameTarget(null)
      setRenameError(null)
      onRefresh()
    } else {
      setRenameError(res.message || 'Could not rename recording.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    await onAction(window.omniApi.deleteRecording(deleteTarget.path))
    setDeleteTarget(null)
    onRefresh()
  }

  const sourceList = [
    { id: 'All recordings', label: 'All recordings', count: counts.all, icon: 'folder' },
    { id: 'PC Screen', label: 'PC screen', count: counts.pc, icon: 'pc' },
    { id: 'Mobile Camera', label: 'Mobile camera', count: counts.cam, icon: 'phone' },
    ...(counts.mob > 0
      ? [{ id: 'Mobile Screen', label: 'Mobile screen', count: counts.mob, icon: 'phone' }]
      : []),
  ]

  const clearAllFilters = () => {
    setSearch('')
    setCategoryFilter('All recordings')
  }

  const mainTitle = search.trim()
    ? 'Search results'
    : categoryFilter === 'All recordings'
    ? 'All recordings'
    : categoryFilter

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
      {/* COLLAPSIBLE 380px LIBRARY SIDEBAR */}
      {sidebarOpen && (
        <aside className="context-sidebar">
          <div
            className="scroll"
            style={{
              flex: 1,
              padding: '16px 16px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em' }}>
              Library
            </h1>

            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <span
                style={{
                  position: 'absolute',
                  left: 13,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  display: 'inline-flex',
                  pointerEvents: 'none',
                }}
              >
                <SearchIcon />
              </span>
              <input
                type="search"
                className="input"
                placeholder="Search recordings"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: '100%', paddingLeft: 36 }}
              />
            </div>

            {/* Sources Filter */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="cap" style={{ marginBottom: 4 }}>
                Sources
              </span>
              {sourceList.map((src) => {
                const active = categoryFilter === src.id
                return (
                  <button
                    key={src.id}
                    type="button"
                    className="lib-source-btn"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => setCategoryFilter(src.id)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      {src.icon === 'folder' ? (
                        <FolderLavenderIcon size={16} />
                      ) : src.icon === 'pc' ? (
                        <PcMonitorIcon />
                      ) : (
                        <PhoneOutlineIcon width={11} height={16} />
                      )}
                      <span>{src.label}</span>
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: active ? 'var(--accent)' : 'var(--muted)',
                      }}
                    >
                      {src.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Bottom Local Storage Card */}
          <div style={{ padding: '0 16px 16px' }}>
            <div
              className="sidebar-card"
              style={{
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                Local storage
              </span>
              <span
                title={recordingsDir}
                style={{
                  fontSize: 11,
                  color: 'var(--muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {formatFolderShort(recordingsDir)} · {formatGb(diskFreeBytes)} free
              </span>
            </div>
          </div>
        </aside>
      )}

      {/* MAIN LIBRARY WORKSPACE */}
      <main
        id="library-page"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          padding: '14px 20px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          background: 'var(--bg)',
        }}
      >
        {!sidebarOpen && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 'none' }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
              Recording library
            </h2>
          </div>
        )}

        {/* 2-Column Content + Details Pane */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) 268px',
            gap: 14,
          }}
        >
          {/* Center List/Grid Card */}
          <section
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              minHeight: 0,
            }}
          >
            {/* Card Header */}
            <div
              style={{
                padding: '14px 18px 12px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {mainTitle}
                  </h2>
                  <span className="badge-pill accent">{filtered.length} total</span>
                </div>

                {/* Landscape Display Bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="sel"
                    aria-label="Sort recordings"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'largest')}
                    style={{ width: 'auto', minWidth: 126, height: 32 }}
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="largest">Largest first</option>
                  </select>

                  <div className="seg-track" style={{ width: 'auto', minWidth: 124 }}>
                    <button
                      type="button"
                      className={`sg ${viewMode === 'list' ? 'active' : ''}`}
                      onClick={() => onChangeViewMode('list')}
                      style={{ padding: '0 10px', height: 24 }}
                    >
                      <ListIcon />
                      <span>List</span>
                    </button>
                    <button
                      type="button"
                      className={`sg ${viewMode === 'grid' ? 'active' : ''}`}
                      onClick={() => onChangeViewMode('grid')}
                      style={{ padding: '0 10px', height: 24 }}
                    >
                      <GridIcon />
                      <span>Grid</span>
                    </button>
                  </div>

                  <button type="button" className="btn" onClick={onOpenFolder} style={{ height: 32 }}>
                    Open folder
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ width: 34, height: 32, padding: 0 }}
                    onClick={onRefresh}
                    aria-label="Refresh recordings"
                    title="Refresh recordings"
                  >
                    <RefreshIcon />
                  </button>
                </div>
              </div>

              {/* Inline search/source controls when sidebar is collapsed */}
              {!sidebarOpen && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        display: 'inline-flex',
                        pointerEvents: 'none',
                      }}
                    >
                      <SearchIcon />
                    </span>
                    <input
                      type="search"
                      className="input"
                      placeholder="Search recordings…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      style={{ width: '100%', paddingLeft: 34, height: 34 }}
                    />
                  </div>
                  <select
                    className="sel"
                    style={{ width: 'auto', minWidth: 140, height: 34 }}
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    {sourceList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.count})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Table Column Header in List View */}
            {viewMode === 'list' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 92px 80px 28px',
                  gap: 10,
                  padding: '10px 24px 6px',
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.07em',
                  color: 'var(--muted)',
                  textTransform: 'uppercase',
                  flex: 'none',
                }}
              >
                <span>Recording</span>
                <span>Captured</span>
                <span>Size</span>
                <span />
              </div>
            )}

            {/* Recordings List or Grid or Empty States */}
            <div className="scroll" style={{ flex: 1, padding: '8px 16px 16px' }}>
              {recordings.length === 0 ? (
                <div
                  style={{
                    height: '100%',
                    minHeight: 280,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: 24,
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 11,
                      background: 'var(--selected)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 14,
                    }}
                  >
                    <FolderLavenderIcon size={17} />
                  </div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 700 }}>
                    No recordings yet
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--muted)' }}>
                    Record a screen or camera to add the first item.
                  </p>
                  <button type="button" className="btn primary" onClick={onGoToCapture}>
                    Go to Capture
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div
                  style={{
                    height: '100%',
                    minHeight: 280,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: 24,
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 11,
                      background: 'var(--selected)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 14,
                    }}
                  >
                    <FolderLavenderIcon size={17} />
                  </div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 700 }}>
                    No matching recordings
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--muted)' }}>
                    Try a different search or clear your filters.
                  </p>
                  <button type="button" className="btn primary" onClick={clearAllFilters}>
                    Clear search
                  </button>
                </div>
              ) : viewMode === 'list' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {filtered.map((item) => {
                    const isSelected = selected?.path === item.path
                    return (
                      <div
                        key={item.path}
                        className={`lib-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectPath(item.path)}
                        onDoubleClick={() => {
                          setPlayerError(null)
                          setPlayerItem(item)
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          <div
                            style={{
                              width: 42,
                              height: 32,
                              borderRadius: 7,
                              background: 'var(--raised)',
                              border: '1px solid var(--border)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flex: 'none',
                              color: 'var(--muted)',
                            }}
                          >
                            {item.category === 'PC Screen' ? (
                              <PcMonitorIcon />
                            ) : (
                              <PhoneOutlineIcon width={10} height={15} />
                            )}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 13,
                                fontWeight: 700,
                                color: 'var(--text)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {formatRecordingTitle(item)}
                            </div>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: 'var(--muted)',
                                marginTop: 2,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.category} · {item.ext.toUpperCase()} · {item.name}
                            </div>
                          </div>
                        </div>

                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                          {formatBytes(item.sizeBytes)}
                        </span>
                        <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="ib"
                            aria-label="Open file options"
                            onClick={() =>
                              setRowMenuPath((prev) => (prev === item.path ? null : item.path))
                            }
                            style={{ width: 28, height: 28 }}
                          >
                            ···
                          </button>
                          {rowMenuPath === item.path && (
                            <div
                              className="menu-dropdown"
                              style={{ right: 0, top: 32, minWidth: 170, zIndex: 50 }}
                            >
                              <button
                                type="button"
                                className="menu-item"
                                onClick={() => {
                                  setRowMenuPath(null)
                                  onSelectPath(item.path)
                                  setPlayerError(null)
                                  setPlayerItem(item)
                                }}
                              >
                                <span>Play preview</span>
                              </button>
                              <button
                                type="button"
                                className="menu-item"
                                onClick={() => {
                                  setRowMenuPath(null)
                                  onSelectPath(item.path)
                                  setRenameInput(item.name.replace(/\.[^.]+$/, ''))
                                  setRenameError(null)
                                  setRenameTarget(item)
                                }}
                              >
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                className="menu-item"
                                onClick={() => {
                                  setRowMenuPath(null)
                                  window.omniApi.showInExplorer(item.path)
                                }}
                              >
                                <span>Show in folder</span>
                              </button>
                              <div className="menu-divider" />
                              <button
                                type="button"
                                className="menu-item"
                                onClick={() => {
                                  setRowMenuPath(null)
                                  onSelectPath(item.path)
                                  setDeleteTarget(item)
                                }}
                              >
                                <span style={{ color: 'var(--danger-text)' }}>Delete recording</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  {filtered.map((item) => {
                    const isSelected = selected?.path === item.path
                    return (
                      <div
                        key={item.path}
                        onClick={() => onSelectPath(item.path)}
                        onDoubleClick={() => {
                          setPlayerError(null)
                          setPlayerItem(item)
                        }}
                        style={{
                          background: isSelected ? 'var(--selected)' : 'var(--raised)',
                          border: `1px solid ${
                            isSelected ? 'var(--banner-border)' : 'var(--border)'
                          }`,
                          borderRadius: 10,
                          overflow: 'hidden',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          style={{
                            aspectRatio: '16 / 9',
                            background: 'var(--well)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            position: 'relative',
                          }}
                        >
                          <video
                            src={toMediaUrl(item.path)}
                            preload="metadata"
                            muted
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </div>
                        <div style={{ padding: '10px 12px' }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--text)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {item.name}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                            {item.category} · {formatBytes(item.sizeBytes)}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Right Recording Details Sidebar Card */}
          <aside
            className="card"
            style={{
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: 0,
            }}
          >
            <div>
              <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>
                Recording details
              </h3>

              {!selected ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  Select a recording to see its details.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Preview Thumb */}
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerError(null)
                      setPlayerItem(selected)
                    }}
                    style={{
                      width: '100%',
                      aspectRatio: '16 / 9',
                      background: 'var(--well)',
                      border: '1px solid var(--border)',
                      borderRadius: 9,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      position: 'relative',
                      overflow: 'hidden',
                      padding: 0,
                    }}
                    title="Play preview"
                  >
                    <PlayBadgeIcon />
                  </button>

                  <div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--text)',
                        lineHeight: 1.35,
                      }}
                    >
                      {formatRecordingTitle(selected)}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--muted)',
                        overflowWrap: 'anywhere',
                        marginTop: 4,
                      }}
                    >
                      {selected.name}
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--accent)',
                        marginTop: 6,
                      }}
                    >
                      <span>•</span>
                      <span>Saved on PC</span>
                    </div>
                  </div>

                  <div style={{ height: 1, background: 'var(--border)' }} />

                  <dl
                    style={{
                      margin: 0,
                      display: 'grid',
                      gridTemplateColumns: '1fr auto',
                      rowGap: 10,
                      columnGap: 12,
                      fontSize: 13,
                    }}
                  >
                    <dt style={{ color: 'var(--muted)' }}>Source</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                      {selected.category}
                    </dd>
                    <dt style={{ color: 'var(--muted)' }}>File size</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                      {formatBytes(selected.sizeBytes)}
                    </dd>
                    <dt style={{ color: 'var(--muted)' }}>Format</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                      {selected.ext.toUpperCase()}
                    </dd>
                    <dt style={{ color: 'var(--muted)' }}>Captured</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                      {new Date(selected.createdAt).toLocaleDateString()}
                    </dd>
                  </dl>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => {
                        setPlayerError(null)
                        setPlayerItem(selected)
                      }}
                    >
                      Play preview
                    </button>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => openRenameDialog(selected)}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => window.omniApi.showInExplorer(selected.path)}
                      >
                        File location
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {selected && (
              <div
                style={{
                  paddingTop: 14,
                  marginTop: 6,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'center',
                  width: '100%',
                }}
              >
                <button
                  type="button"
                  className="btn danger-outline"
                  onClick={() => setDeleteTarget(selected)}
                  style={{ minWidth: 160, padding: '0 16px' }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  </svg>
                  <span>Delete recording</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* VIDEO PLAYER MODAL */}
      {playerItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
            padding: 28,
          }}
          onClick={() => setPlayerItem(null)}
        >
          <div
            className="card"
            style={{
              width: 'min(920px, 100%)',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <b style={{ fontSize: 15, color: 'var(--text)' }}>{playerItem.name}</b>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.omniApi.openRecordingExternally(playerItem.path)}
                >
                  Open in default player
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPlayerItem(null)}
                >
                  Close
                </button>
              </div>
            </div>

            {playerError ? (
              <div
                style={{
                  padding: 32,
                  background: '#111216',
                  borderRadius: 10,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <b style={{ fontSize: 16 }}>This recording can’t be played</b>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  Open the file location or preview in an external player.
                </span>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => window.omniApi.openRecordingExternally(playerItem.path)}
                  >
                    Open externally
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => window.omniApi.showInExplorer(playerItem.path)}
                  >
                    File location
                  </button>
                </div>
              </div>
            ) : (
              <video
                src={toMediaUrl(playerItem.path)}
                controls
                autoPlay
                onError={() => setPlayerError('Format unsupported in embedded player.')}
                style={{
                  width: '100%',
                  maxHeight: '68vh',
                  background: '#0A0B0E',
                  borderRadius: 10,
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* RENAME DIALOG (7:1075) */}
      {renameTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
        >
          <form
            onSubmit={handleRenameSubmit}
            className="card"
            style={{ width: 460, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <span className="cap" style={{ color: 'var(--accent)' }}>
              Rename
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Rename recording</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Choose a unique name. The .{renameTarget.ext} file extension is kept.
            </p>
            <input
              type="text"
              className="input"
              value={renameInput}
              onChange={(e) => {
                setRenameInput(e.target.value)
                setRenameError(null)
              }}
              autoFocus
            />
            {renameError && (
              <span style={{ fontSize: 12, color: 'var(--danger-text)' }}>{renameError}</span>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button type="submit" className="btn primary">
                Save name
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG (7:1075) */}
      {deleteTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
        >
          <div
            className="card"
            style={{ width: 460, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <span className="cap" style={{ color: 'var(--danger-text)' }}>
              Delete confirmation
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Delete this recording?</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', wordBreak: 'break-all' }}>
              Remove {deleteTarget.name} from local storage.
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button type="button" className="btn danger-outline" onClick={handleConfirmDelete}>
                Delete recording
              </button>
              <button type="button" className="btn" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
