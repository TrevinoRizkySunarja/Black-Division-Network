import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { FILMS } from '../src/worlds/films'
import { WORLDS } from '../src/worlds/worlds'

test('a page asks for a film exactly when both its files are there', () => {
  const there = (key: string, end: string) => existsSync(`public/worlds/${key}/loop.${end}`)
  for (const { key } of WORLDS) {
    expect([key, there(key, 'webm'), there(key, 'mp4')]).toEqual([key, FILMS.includes(key), FILMS.includes(key)])
  }
})
