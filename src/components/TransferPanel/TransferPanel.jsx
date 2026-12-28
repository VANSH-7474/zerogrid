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
  const lan = import.meta.env.MODE === 'lan'
  const [offline, setOffline] = useState(!lan && !code && !navigator.onLine)
  const [cache, setCache] = useState('Preparing offline access…')
  useEffect(() => {
    if (lan) return
    if (!import.meta.env.PROD || !navigator.serviceWorker) {
      setCache('Offline reopening requires the HTTPS production app')
      return
    }
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
      .then(() => setCache('Ready offline')).catch(() => setCache('Offline cache unavailable'))
  }, [lan])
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
        setOffline(false)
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
      {!lan && !session && <div className={s.network}>
        <div><button aria-pressed={!offline} onClick={()=>setOffline(false)}>Online</button>
        <button aria-pressed={offline} onClick={()=>setOffline(true)}>Offline</button></div>
        <small>{cache}</small>
        {offline && <p>Open ZeroGrid on both devices on the same Wi-Fi or hotspot. Exchange two QR codes only with your intended peer.</p>}
      </div>}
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
            setSession({ direction: 'send', offline, code: createRoomCode() })
          }
        />
      ) : offline ? (
        <div className={s.session}>
          <h2>Pair nearby</h2>
          <p>Scan the sender’s QR here, then show them your reply.</p>
          <button className="primary" onClick={()=>setSession({ direction:'receive', offline:true })}>Start offline receive</button>
        </div>
      ) : (
        <ReceivePanel
          code={code}
          setCode={setCode}
          onJoin={(room) => setSession({ direction: 'receive', code: room })}
        />
      )}
      <p className={s.note}>
        <FlaskConical size={15} />
        {offline ? 'Offline · Direct WebRTC, no cloud relay. Keep both screens open.' : lan
          ? location.pathname.startsWith('/local/')
            ? 'Compatibility mode · Unencrypted via laptop. Non-sensitive files only.'
            : 'Direct WebRTC · Keep both devices on the same private network.'
          : 'Transfers may use a relay. Shared relay quota: 500 MB/month (upload + download).'}
      </p>
    </section>
  )
}

