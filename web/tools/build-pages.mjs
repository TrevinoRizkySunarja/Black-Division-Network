/** Static test build for GitHub Pages (`npm run build:pages`): site and portal on example data, no server. */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import { CONTENT } from '../src/worlds/content.ts'
import { WORLDS } from '../src/worlds/worlds.ts'

process.env.VITE_STATIC_DEMO = '1'
const base = process.env.PAGES_BASE ?? '/Black-Division-Network/'
await build({ base })

const index = new URL('../dist/index.html', import.meta.url)
const source = await readFile(index, 'utf8')
// A test version with example data does not belong in search results.
const html = source.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />')
await writeFile(index, html)
// Pages has no rewrites: the 404 page is the app itself, so a deep link or a refresh still opens the right screen.
await copyFile(index, new URL('../dist/404.html', import.meta.url))

// The addresses people share answer 200 and carry their own title and description.
const text = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const put = (page, pattern, value) => {
  if (!pattern.test(page)) throw new Error(`index.html has no ${pattern}`)
  return page.replace(pattern, (_, before, after) => before + text(value) + after)
}
const folder = new URL('../dist/diensten/', import.meta.url)
await mkdir(folder, { recursive: true })
for (const { key, name } of WORLDS) {
  let page = put(html, /(<title>)[^<]*(<\/title>)/, `${name} | Black Division`)
  page = put(page, /(<meta name="description" content=")[^"]*(")/, CONTENT[key].line)
  page = put(page, /(<meta property="og:title" content=")[^"]*(")/, name)
  page = put(page, /(<meta property="og:description" content=")[^"]*(")/, CONTENT[key].line)
  await writeFile(new URL(`${key}.html`, folder), page)
}
await copyFile(index, new URL('../dist/portal.html', import.meta.url))
