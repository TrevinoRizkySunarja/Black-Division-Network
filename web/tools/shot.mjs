/** Screenshots and frame rate in a headless Edge with the real GPU, for checking a page while you work.
 * node tools/shot.mjs <url> <width> <height> <output prefix> <stops> [mobile] [reduced]
 * stops, with commas: 0.5 (of the film), 1200 (px), #id, or @chatbots+0.3 (screens after the start of a world in the film;
 * also @city, @together and @dawn; without a number the moment its word is read) */
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { globSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [url, w, h, prefix, stops, ...flags] = process.argv.slice(2)
const exe = [...globSync('C:/Program Files (x86)/Microsoft/EdgeCore/*/msedge.exe'), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'][0]
const port = 9300 + Math.floor(Math.random() * 500)
const edge = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shot-'))}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
// lengths of worlds/film/timeline.ts, in screens
const FILM = ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'].reduce((at, key, i) => ({ ...at, [key]: 1.9 + i * 3.3 }), { city: 0, together: 31.6, dawn: 34.5 })
const unitOf = (stop) => { const [key, plus] = stop.slice(1).split('+'); return FILM[key] + Number(plus ?? (key === 'city' ? 0 : 0.3)) }
const nameOf = (stop, i) => stop.startsWith('@') ? stop.slice(1).replace('+', '-') : i
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) { await wait(250); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null) }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const open = new Map(); const errors = []
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) open.get(d.id)?.(d.result ?? d.error); else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ')) ; else if (d.method==='Network.responseReceived' && d.params.response.status>=400) errors.push(d.params.response.status+' '+d.params.response.url) }
const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable')
const mobile = flags.includes('mobile')
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: mobile ? 2 : 1, mobile })
if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
// Always set: headless Edge otherwise follows the animation setting of this PC.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: flags.includes('reduced') ? 'reduce' : 'no-preference' }] })
await send('Page.navigate', { url }); await wait(4500)
const shot = async (name) => writeFileSync(`${prefix}-${name}.jpg`, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).data, 'base64'))
for (const [i, stop] of stops.split(',').entries()) {
  if (stop.startsWith('@')) await run(`{ const t = document.querySelector('.w-film > div[style]'); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + ${unitOf(stop)} * t.offsetHeight / 34.5) }`)
  else if (stop.startsWith('#')) await run(`document.querySelector(${JSON.stringify(stop)}).scrollIntoView()`)
  else await run(`window.scrollTo(0, ${stop} < 1 ? (document.querySelector('#film')?.offsetHeight ?? document.body.scrollHeight) * ${stop} : ${stop})`)
  await wait(stop.startsWith('@') ? 2600 : 1800); await shot(nameOf(stop, i))
}
const info = await run(`(async()=>{const c=document.querySelector('canvas')?.getBoundingClientRect(); window.scrollTo(0,0); await new Promise(r=>setTimeout(r,500)); let n=0; const t=performance.now(); await new Promise(d=>{const f=()=>{n++; window.scrollBy(0,14); performance.now()-t<3000?requestAnimationFrame(f):d()}; requestAnimationFrame(f)}); const g=document.createElement('canvas').getContext('webgl'); const e=g?.getExtension('WEBGL_debug_renderer_info'); return JSON.stringify({canvas:c&&[c.width,c.height], inner:innerWidth, overflow:document.documentElement.scrollWidth-innerWidth, film:document.querySelector('#film')?.offsetHeight, fps:Math.round(n/3), gpu:e&&g.getParameter(e.UNMASKED_RENDERER_WEBGL)})})()`)
console.log(info, 'errors:', JSON.stringify([...new Set(errors)].slice(0, 5)))
ws.close(); edge.kill()
