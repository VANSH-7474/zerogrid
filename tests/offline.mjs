import {preview} from 'vite'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const host=await preview({preview:{host:'127.0.0.1',port:4237,strictPort:true}})
const url='http://127.0.0.1:4237/'
let browser
try {
  browser=await chromium.launch({channel:'chrome',args:['--disable-features=WebRtcHideLocalIpsWithMdns']})
  const pages=await Promise.all([900,390].map(async width=>{
    const page=await browser.newPage({viewport:{width,height:850}})
    page.setDefaultTimeout(18000)
    page.on('console', msg=>console.log(msg.text()))
    page.on('requestfailed',r=>console.log(r.url().slice(-60)))
    page.on('pageerror',console.error)
    page.on('request',req=>assert(!req.url().includes('/api/')))
    await page.goto(url)
    await page.getByText('Ready offline',{exact:true}).waitFor()
    return page
  }))
  await host.close()
  console.log('Server stopped')
  const [a,b]=pages
  try{
    for(const p of pages){
      await p.reload()
      await p.getByRole('button',{name:'Offline',exact:true}).click()
    }
    const data=Buffer.alloc(165111,123)
    await a.locator('input[type=file]').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:data})
    await a.getByText('Start send').click()
    await b.getByRole('button',{name:'Receive',exact:true}).click()
    await b.getByText('Start offline receive').click()
    for(const [from,to] of [[a,b],[b,a]]){
      const buffer=await from.locator('svg:has(title:text("Offline pairing QR"))').screenshot()
      if (process.argv.includes('--camera')) {
        await to.evaluate(async src=>{
          const image=new Image()
          image.src=src
          await image.decode()
          const canvas=document.createElement('canvas')
          canvas.width=canvas.height=800
          navigator.mediaDevices.getUserMedia=async()=>{
            const stream=canvas.captureStream(10)
            const ctx=canvas.getContext('2d')
            const timer=setInterval(()=>{
              if (!stream.active) return clearInterval(timer)
              ctx.fillStyle='white'
              ctx.fillRect(0,0,800,800)
              ctx.drawImage(image,100,100,600,600)
            },100)
            return stream
          }
        }, 'data:image/png;base64,'+buffer.toString('base64'))
        await to.getByRole('button',{name:/Scan (sender|reply) QR/}).click()
        continue
      }
      await to.locator('input[type=file]').setInputFiles({name:'qr.png',mimeType:'image/png',buffer})
    }
    await b.getByText('Transfer complete',{exact:true}).waitFor()
    const [download]=await Promise.all([b.waitForEvent('download'),b.getByText('Download',{exact:true}).click()])
    assert(data.equals(await readFile(await download.path())))
    console.log('Offline reload, two QR scans and byte comparison passed')
  }catch(error){
    for(const p of pages)console.log((await p.locator('body').innerText()).slice(-450))
    throw error
  }
}finally{
  await browser?.close()
  if(host.httpServer.listening) await host.close()
}
