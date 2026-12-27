/** Captures the short film about the Pilot frame by frame, in a headless Edge with the real GPU. Start `npm run dev` first.
 * node tools/adfilm.mjs <base url> <output folder> <tall|wide> [frames | part/parts]
 * tall = 1080x1920, wide = 1920x1080, both at 30 frames a second. With [frames] it takes that many, spread over the whole
 * film, to look at; without it takes all of them. 1/4, 2/4, 3/4 and 4/4 at the same time split the work over four windows. It prints the ffmpeg command for the video and does not run it.
 * Frames that are already in the folder are taken again. */
import { spawn } from 'node:child_process'
import { globSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [base, out, shape, how] = process.argv.slice(2)
const [, part, parts] = (/^(\d+)\/(\d+)$/.exec(how ?? '') ?? []).map(Number)
const few = parts ? undefined : how
const SIZES = { tall: [1080, 1920], wide: [1920, 1080] }
if (!base || !out || !SIZES[shape] || (few !== undefined && !(Number(few) > 0)) || (parts !== undefined && !(part >= 1 && part <= parts))) {
  console.error('node tools/adfilm.mjs <base url> <output folder> <tall|wide> [frames | part/parts]')
  process.exit(1)
}
const [width, height] = SIZES[shape]
const folder = resolve(out)
mkdirSync(folder, { recursive: true })
const exe = [...globSync('C:/Program Files (x86)/Microsoft/EdgeCore/*/msedge.exe'), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'][0]
const port = 9300 + Math.floor(Math.random() * 500)
const edge = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'film-'))}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  let page
  for (let i = 0; i < 40 && !page; i++) { await wait(250); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null) }
  if (!page) throw new Error('Edge did not start')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const open = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); open.delete(d.id) }
  const send = (method, params = {}) => new Promise((done, fail) => { open.set(++id, (d) => (d.error ? fail(new Error(d.error.message)) : done(d.result))); ws.send(JSON.stringify({ id, method, params })) })
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await send('Page.navigate', { url: `${base.replace(/\/$/, '')}/diensten/trading?adfilm&hold` })
  let film
  for (let i = 0; i < 120 && !film; i++) { await wait(250); film = await run('window.adfilm && { fps: adfilm.fps, frames: adfilm.frames }').catch(() => null) }
  if (!film) throw new Error('The film did not get ready. Is this a dev server? The film is not in a build.')
  const all = few ? Array.from({ length: Number(few) }, (_, i) => Math.round(((i + 0.5) / Number(few)) * (film.frames - 1))) : Array.from({ length: film.frames }, (_, i) => i)
  const list = parts ? all.slice(Math.floor(((part - 1) * all.length) / parts), Math.floor((part * all.length) / parts)) : all
  const start = Date.now()
  for (const [i, frame] of list.entries()) {
    await run(`adfilm.seek(${frame})`)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(folder, `${shape}-${String(frame).padStart(4, '0')}.png`), Buffer.from(data, 'base64'))
    if (i % 30 === 29) console.log(`${i + 1} of ${list.length}`)
  }
  const per = (Date.now() - start) / list.length
  console.log(`${list.length} frames of ${width}x${height} in ${folder}, ${Math.round(per)} ms each; the whole film has ${film.frames}, about ${Math.ceil((per * film.frames) / 60000)} min.`)
  console.log('The video, once every frame is there:')
  console.log(`ffmpeg -framerate ${film.fps} -i "${join(folder, `${shape}-%04d.png`)}" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -movflags +faststart "${join(folder, `pilot-${shape}.mp4`)}"`)
  ws.close()
} finally {
  edge.kill()
}
