import React from 'react'
import {
  ImageIcon,
  FileAudioIcon,
  FileArchiveIcon,
  FileTextIcon,
  VideoIcon,
  FileIcon,
} from 'lucide-react'

const FileTypeIcon = ({ type = '' }) => {
  if (type === 'application/pdf') {
    return <FileTextIcon size={24} color="#F87171" />
  } else if (type.startsWith('image/')) {
    return <ImageIcon size={24} color="#60A5FA" />
  } else if (type.startsWith('video/')) {
    return <VideoIcon size={24} color="#C084FC" />
  } else if (type.startsWith('audio/')) {
    return <FileAudioIcon size={24} color="#F472B6" />
  } else if (
    ['application/zip', 'application/x-zip-compressed'].includes(type)
  ) {
    return <FileArchiveIcon size={24} color="#FBBF24" />
  } else if (type === 'text/plain') {
    return <FileTextIcon size={24} color="var(--text-secondary)" />
  } else {
    return <FileIcon size={24} color="var(--text-secondary)" />
  }
}

export default FileTypeIcon
