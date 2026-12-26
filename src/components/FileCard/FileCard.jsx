import React from 'react'
import formatFileSize from '../../utils/formatFileSize'
import { X } from 'lucide-react'
import style from './FileCard.module.css'
import FileTypeIcon from './FileTypeIcon'

const FileCard = ({ file, onRemove }) => {
  return (
    <div className={style.fileCard}>
      <FileTypeIcon type={file.type} />
      <div className={style.fileDetails}>
        <p title={file.name}>{file.name}</p>
        <p>{formatFileSize(file.size)}</p>
      </div>
      <button
        className={style.removeButton}
        aria-label={`Remove ${file.name}`}
        onClick={onRemove}
      >
        <X size={20} />
      </button>
    </div>
  )
}

export default FileCard
