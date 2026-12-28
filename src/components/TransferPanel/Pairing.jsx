import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { decodeSignal } from '../../signal'
import s from './TransferPanel.module.css'

prepareZXingModule({overrides:{ locateFile: () => wasm }})
async function detect(input) {
  const [code] = await readBarcodes(input,{formats:['QRCode'], maxNumberOfSymbols:1})
  return code?.text
}

export default function Pairing({ pair: {value, resolve} }) {
  const video = useRef(null)
  const image = useRef(null)
  const [scan, setScan] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const expected = value ? 'answer' : 'offer'
  async function read(raw) {
    try {
      const signal = await decodeSignal(raw.trim(), expected)
      setScan(false)
      resolve(signal)
    } catch {
      setError(value ? 'Use the reply QR from the receiver.' : 'Use the original QR from the sender.')
    }
  }
  useEffect(() => {
    if (!scan) return
    let active = true
    let stream, timer
    const stop = () => stream?.getTracks().forEach(track => track.stop())
    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
      if (!active) return stop()
      const v = video.current
      v.srcObject = stream
      await v.play()
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d',{willReadFrequently:true})
      while (active) {
        canvas.width = v.videoWidth
        canvas.height = v.videoHeight
        if (canvas.width && canvas.height) {
          ctx.drawImage(v,0,0)
          const text = await detect(ctx.getImageData(0,0,canvas.width,canvas.height))
          if (active && text) await read(text)
        }
        if (active) await new Promise(r=>{ timer=setTimeout(r,250) })
      }
    }
    start().catch(() => {
      stop()
      if (active) {
        setError('Camera unavailable. Import a QR image or paste the pairing text.')
        setScan(false)
      }
    })
    return () => { active = false; clearTimeout(timer); stop() }
  }, [scan])
  async function upload(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const text=await detect(file)
      if (!text) throw Error()
      await read(text)
    } catch { setError('Could not read the QR. Try a clear, uncropped screenshot.') }
  }
  return <div className={s.pair}>
    {value && !scan && (value.length < 2250
      ? <QRCodeSVG value={value} size={420} marginSize={4} level="L" title="Offline pairing QR"/>
      : <p>Too much pairing data for one QR. Use pairing text below.</p>)}
    {value && <p>{resolve ? 'Once they scan it, scan their reply here.' : 'Keep this screen open until the sender scans it.'}</p>}
    {resolve && <>
      {scan && <video ref={video} muted playsInline/>}
      <button className="primary" onClick={()=>{setError('');setScan(!scan)}}>{scan ? 'Stop camera' : value ? 'Scan reply QR' : 'Scan sender QR'}</button>
      <input hidden type="file" accept="image/*" ref={image} onChange={upload}/>
      <button onClick={()=>image.current.click()}>Import QR image</button>
    </>}
    <details>
      <summary>Use pairing text</summary>
      {value && <textarea readOnly aria-label="My pairing text" value={value} onFocus={e=>e.target.select()}/>}
      {resolve && <>
        <textarea aria-label="Other device pairing text" placeholder={'Paste '+expected+' here'} value={text} onChange={e=>setText(e.target.value)}/>
        <button onClick={()=>read(text)}>Use code</button>
      </>}
    </details>
    {error && <p role="alert">{error}</p>}
  </div>
}
