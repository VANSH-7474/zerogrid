import {
  ArrowUpRight,
  ArrowDownLeft,
  Check,
  Copy,
  FlaskConical,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import s from './TransferPanel.module.css'
import DropZone from '../DropZone/DropZone'
import ReceivePanel, { readCode } from '../ReceivePanel/ReceivePanel'
import formatFileSize from '../../utils/formatFileSize'
import { createRoomCode } from '../../transfer'
import Session from './Session'

export default function TransferPanel() {
  const [code, setCode] = useState(() => readCode(location.hash))
  const [mode, setMode] = useState(code ? 'receive' : 'send')
  const [files, setFiles] = useState([])
  const [session, setSession] = useState(null)
  useEffect(() => {
    const prevent = (e) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const openLink = () => {
      const next = readCode(location.hash)
      if (next) {
        setCode(next)
        setMode('receive')
        setSession(null)
      }
    }
    window.addEventListener('hashchange', openLink)
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', prevent)
    return () => {
      window.removeEventListener('hashchange', openLink)
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', prevent)
    }
  }, [])
  return (
    <section className={s.transferPanel} aria-label="File transfer">
      {!session && (
        <div className={s.modeSwitcher}>
          <button
            aria-pressed={mode === 'send'}
            onClick={() => setMode('send')}
          >
            <ArrowUpRight size={20} />
            Send
          </button>
          <button
            aria-pressed={mode === 'receive'}
            onClick={() => setMode('receive')}
          >
            <ArrowDownLeft size={20} />
            Receive
          </button>
        </div>
      )}
      {session ? (
        <Session
          session={session}
          files={files}
          close={() => setSession(null)}
        />
      ) : mode === 'send' ? (
        <DropZone
          files={files}
          setFiles={setFiles}
          onSend={() =>
            setSession({ direction: 'send', code: createRoomCode() })
          }
        />
      ) : (
        <ReceivePanel
          code={code}
          setCode={setCode}
          onJoin={(room) => setSession({ direction: 'receive', code: room })}
        />
      )}
      <p className={s.note}>
        <FlaskConical size={15} />
        {import.meta.env.MODE === 'lan'
          ? location.pathname.startsWith('/local/')
            ? 'Compatibility mode · Unencrypted via laptop. Non-sensitive files only.'
            : 'Direct WebRTC · Keep both devices on the same private network.'
          : 'Transfers may use a relay. Shared relay quota: 500 MB/month (upload + download).'}
      </p>
    </section>
  )
}

