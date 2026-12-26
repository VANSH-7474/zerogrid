import { Plus, ArrowUpRight } from 'lucide-react'
import style from './DropZone.module.css'
import { useState, useRef } from 'react'
import formatFileSize from '../../utils/formatFileSize'
import FileCard from '../FileCard/FileCard'
import Cubes from './Cubes'

export default function DropZone({ files, setFiles, onSend }) {
  const fileInputRef = useRef(null)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  function addFiles(list) {
    const items = Array.from(list, (file) => ({
      id:
        crypto.randomUUID?.() ??
        Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      file,
    }))
    if (!items.length) {
      setError(
        'Choose files from your device. Folders and links are unsupported.',
      )
      return
    }
    setError('')
    setFiles((prev) => [...items, ...prev])
  }
  function handleDrop(e) {
    e.preventDefault()
    setDrag(false)
    if (
      Array.from(e.dataTransfer.items || []).some(
        (item) => item.webkitGetAsEntry?.()?.isDirectory,
      )
    ) {
      setError(
        'Folders are unsupported. Drop individual files or a ZIP instead.',
      )
      return
    }
    addFiles(e.dataTransfer.files)
  }
  function handleRemoveFile(id) {
    setFiles((prev) => prev.filter((item) => item.id !== id))
  }
  const totalSize = files.reduce((sum, item) => sum + item.file.size, 0)
  const hasFiles = files.length > 0
  const choose = () => fileInputRef.current.click()
  return (
    <div
      className={style.dropZone}
      data-drag={drag}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false)
      }}
      onDrop={handleDrop}
    >
      <input
        type="file"
        multiple
        hidden
        ref={fileInputRef}
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />
      {!hasFiles ? (
        <>
          <Cubes />
          <h2>{drag ? 'Release to add files' : 'Drop files here'}</h2>
          <button className="primary" onClick={choose}>
            <Plus size={20} />
            Choose files
          </button>
        </>
      ) : (
        <div className={style.fileList}>
          <div className={style.row}>
            <strong aria-live="polite">
              {files.length} {files.length === 1 ? 'file' : 'files'} selected ·{' '}
              {formatFileSize(totalSize)}
            </strong>
            <button
              onClick={() => {
                setFiles([])
                setError('')
              }}
            >
              Clear all
            </button>
          </div>
          <div className={style.fileItems}>
            {files.map(({ id, file }) => (
              <FileCard
                key={id}
                file={file}
                onRemove={() => handleRemoveFile(id)}
              />
            ))}
          </div>
          <div className={style.row}>
            <button onClick={choose}>
              <Plus size={18} />
              Add files
            </button>
            <button className="primary" onClick={onSend}>
              Start send <ArrowUpRight size={18} />
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
