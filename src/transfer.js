import { encodeSignal } from './signal.js'
﻿// WebRTC carries file bytes; the server only exchanges session descriptions.
export function createRoomCode() {
  const values = new Uint32Array(1)
  crypto.getRandomValues(values)
  return String(values[0] % 1000000).padStart(6, '0')
}
export function startTransfer({ direction, code, files, pair, onStatus, onReady, onProgress, onFile, onComplete, onError }) {
  let cancelled = false, finished = false, token = '', pc, channel
  let connectionTimer
  let transferred = 0, total = 0, started = 0, current = null
  const lan = import.meta.env.MODE === "lan"
  const room = `/api/rooms/${code}`
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  async function api(path, method = 'GET', body) {
    const response = await fetch(lan ? "." + path : path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { 'x-room-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || `Server error ${response.status}`)
    return data
  }
  function cleanup() {
    if (cancelled) return
    cancelled = true
    clearTimeout(connectionTimer)
    if (channel) channel.close()
    if (pc) pc.close()
    if (token) api(room, 'DELETE').catch(() => {})
  }
  function fail(error) {
    if (cancelled || finished) return
    onError(error?.message || String(error))
    cleanup()
  }
  function progress(done = false) {
    const secondsElapsed = Math.max((Date.now() - started) / 1000, 0.001)
    const speed = transferred / secondsElapsed
    onProgress({ fraction: done ? 1 : total ? Math.min(transferred / total, 1) : 0, speed, seconds: speed ? Math.ceil((total - transferred) / speed) : 0 })
  }
  async function sendFiles() {
  started = Date.now()
  channel.send(JSON.stringify({ type: 'meta', total, count: files.length }))
    for (const { file } of files) {
      channel.send(JSON.stringify({ type: 'file', name: file.name, size: file.size, mime: file.type }))
      for (let offset = 0; offset < file.size; offset += 16384) {
        while (channel.bufferedAmount > 1048576) {
          if (cancelled || (channel.readyState !== 'open' && channel.readyState !== 1)) return
          await pause(50)
        }
        const chunk = await file.slice(offset, offset + 16384).arrayBuffer()
        if (cancelled || (channel.readyState !== 'open' && channel.readyState !== 1)) return
        channel.send(chunk)
        transferred += chunk.byteLength
        progress()
      }
      channel.send(JSON.stringify({ type: 'end' }))
    }
    channel.send(JSON.stringify({ type: 'done' }))
    onStatus('Waiting for receiver confirmation')
  }
  let expectedCount = 0, receivedCount = 0, announced = false
  function receive(data) {
    if (typeof data !== 'string') {
      if (!current || !(data instanceof ArrayBuffer)) throw new Error('Unexpected file data')
      current.parts.push(data)
      current.received += data.byteLength
      transferred += data.byteLength
      if (current.received > current.size || transferred > total) throw new Error('File size mismatch')
      progress()
          return
    }
    const message = JSON.parse(data)
    if (message.type === 'meta') {
      if (announced || !Number.isSafeInteger(message.total) || message.total < 0 || message.total > 536870912 || !Number.isInteger(message.count) || message.count < 1 || message.count > 100) throw new Error('Invalid transfer metadata')
            announced = true; total = message.total; expectedCount = message.count; started = Date.now()
    } else if (message.type === 'file') {
      if (!announced || current || receivedCount >= expectedCount || typeof message.name !== 'string' || !Number.isSafeInteger(message.size) || message.size < 0 || message.size > total - transferred) throw new Error('Invalid file metadata')
      current = { name: message.name, size: message.size, mime: typeof message.mime === 'string' ? message.mime : '', received: 0, parts: [] }
    } else if (message.type === 'end') {
      if (!current || current.received !== current.size) throw new Error('Incomplete file')
      onFile({ name: current.name, blob: new Blob(current.parts, { type: current.mime }) })
      current = null; receivedCount++
    } else if (message.type === 'done') {
      if (!announced || current || receivedCount !== expectedCount || transferred !== total) throw new Error('Incomplete transfer')
      channel.send(JSON.stringify({ type: 'ack' }))
      progress(true); finished = true; onComplete()
    } else throw new Error('Unknown transfer message')
  }
  function bindChannel(ch) {
    channel = ch
    channel.binaryType = 'arraybuffer'
    channel.onopen = () => {
      if (cancelled) return
      clearTimeout(connectionTimer)
      pair?.(null)
      onStatus('Connected')
      if (direction === 'send') sendFiles().catch(fail)
    }
    channel.onmessage = event => {
      try {
        if (direction === 'receive') receive(event.data)
        else if (typeof event.data === 'string' && JSON.parse(event.data).type === 'ack') {
          progress(true); finished = true; onComplete()
        } else throw new Error('Unexpected response')
      } catch (error) { fail(error) }
    }
    channel.onerror = () => fail(new Error('Data channel error'))
    channel.onclose = () => { if (!finished && !cancelled) fail(new Error('Connection closed before completion')) }
  }
  async function gather() {
    if (pc.iceGatheringState === 'complete') return
    await new Promise(resolve => {
      const timer = setTimeout(done, 5000)
      function done() { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve() }
      function check() { if (pc.iceGatheringState === 'complete') done() }
      pc.addEventListener('icegatheringstatechange', check)
      check()
    })
  }
  async function waitSignal() {
    const deadline = Date.now() + 540000
    while (!cancelled && Date.now() < deadline) {
      const { signal } = await api(`${room}/signal`)
      if (signal) return signal
      await pause(lan ? 500 : 2000)
    }
    if (!cancelled) throw new Error('Session timed out')
    return null
  }
  async function run() {
    if (direction === 'send') {
      if (!files?.length || files.length > 100) throw new Error('Choose 1 to 100 files')
      total = files.reduce((sum, item) => sum + item.file.size, 0)
      if (total > 536870912) throw new Error('Transfer limit is 512 MiB')
    }
    if (pair) {
      const send = direction === 'send'
      pc = new RTCPeerConnection({ iceServers: [] })
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') fail(new Error('Direct connection failed. Try a private hotspot without client isolation.'))
      }
      if (send) bindChannel(pc.createDataChannel('files'))
      else {
        pc.ondatachannel = event => bindChannel(event.channel)
        onStatus('Scan the sender’s QR')
        const offer = await new Promise(resolve => pair({resolve}))
        if (cancelled) return
        await pc.setRemoteDescription(offer)
      }
      onStatus('Preparing offline pairing')
      await pc.setLocalDescription(send ? await pc.createOffer() : await pc.createAnswer())
      await gather()
      if (cancelled) return
      if (!pc.localDescription.sdp.includes('a=candidate:')) throw Error('No local route found. Check Wi-Fi and browser permissions.')
      const value = await encodeSignal(pc.localDescription)
      if (cancelled) return
      if (send) {
        onStatus('Show this QR to the receiver')
        const answer = await new Promise(resolve => pair({value,resolve}))
        if (cancelled) return
        pair(null)
        onStatus('Connecting')
        await pc.setRemoteDescription(answer)
      } else {
        onStatus('Show this reply QR to the sender')
        pair({value})
      }
      if (!cancelled && channel?.readyState !== 'open') {
        connectionTimer = setTimeout(() => fail(Error('Pairing timed out. Retry on the same private hotspot.')), 120000)
      }
      return
    }
    onStatus(direction === 'send' ? 'Creating room' : 'Joining room')
    const result = direction === 'send' ? await api('/api/rooms', 'POST', { code }) : await api(`${room}/join`, 'POST')
    token = result.token
    if (cancelled) { api(room, 'DELETE').catch(() => {}); return }
    if(lan && location.pathname.startsWith('/local/')){
      const ws=new WebSocket('ws://'+location.host+location.pathname+'pipe')
      bindChannel(ws)
      const begin=ws.onopen, handle=ws.onmessage
      ws.onopen=()=>{
        ws.send(JSON.stringify({code,token}))
        if(direction==='send')onReady(code)
        onStatus('Waiting for peer · Local host mode')
      }
      ws.onmessage=e=>{
        if(e.data==='ready'){ ws.onmessage=handle; begin() }
        else fail(new Error('Unexpected handshake'))
      }
      return
    }
    if (lan) onStatus('Finding your peer on the local network')
    let iceServers = lan ? [] : [{ urls: 'stun:stun.l.google.com:19302' }]
    if (!lan && import.meta.env.PROD) {
      onStatus('Preparing relay (about 2 minutes)')
      const relay = await api(`${room}/ice`, 'POST')
      if (!Array.isArray(relay.iceServers) || !Number.isFinite(relay.waitMs)) throw new Error('Relay unavailable')
      const ready = performance.now() + Math.min(130000, Math.max(0, relay.waitMs))
      while (!cancelled && performance.now() < ready) await pause(Math.min(1000, ready - performance.now()))
      if (cancelled) return
      iceServers = relay.iceServers
    }
    pc = new RTCPeerConnection({ iceServers })
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') fail(new Error('Peer connection failed')) }
    if (direction === 'send') {
      bindChannel(pc.createDataChannel('files'))
      await pc.setLocalDescription(await pc.createOffer())
      await gather()
      if (cancelled) return
      await api(`${room}/signal`, 'POST', { signal: pc.localDescription.toJSON() })
      if (cancelled) return
      onReady(code)
      onStatus('Waiting for receiver')
      const answer = await waitSignal()
     if (!cancelled && answer) { onStatus('Connecting'); await pc.setRemoteDescription(answer) }
    } else {
      pc.ondatachannel = event => bindChannel(event.channel)
      onStatus('Waiting for sender')
      const offer = await waitSignal()
      if (cancelled || !offer) return
      await pc.setRemoteDescription(offer)
      await pc.setLocalDescription(await pc.createAnswer())
      await gather()
      if (cancelled) return
      await api(`${room}/signal`, 'POST', { signal: pc.localDescription.toJSON() })
      if (!cancelled) onStatus('Connecting')
    }
  }
  run().catch(fail)
  return cleanup
}

