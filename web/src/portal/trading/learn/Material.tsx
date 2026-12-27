import { useState } from 'react'
import { day } from '../../lab/lab'
import { Tag, type Tone } from '../../ui'
import type { Service, Video, VideoTopic } from '../types'
import { Out, Points } from './Blocks'
import { Filter, Part } from './Page'

export function Courses() {
  return (
    <Part name="courses" title="Cursussen" sub="Waar een cursus of afkorting voor staat, wat je leert en wat het kost. Een papiertje zegt niet dat iemand winst maakt.">
      {({ items, fake }) => (
        <>
          <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3">
            {items.map((c) => (
              <li key={c.key}>
                <article className="p-card grid grid-cols-[minmax(0,1fr)] gap-4">
                  <header><h3 className="text-lg font-semibold">{c.name}</h3><p className="text-sm text-muted">{c.provider}. {c.level}</p><p className="mt-2 max-w-3xl text-pretty">{c.stands_for}</p></header>
                  <Points points={c.learn} />
                  <dl className="tr-facts">
                    <div><dt>Voor wie</dt><dd>{c.for}</dd></div><div><dt>Kosten</dt><dd>{c.cost}</dd></div>
                    {c.time && <div><dt>Tijd</dt><dd>{c.time}</dd></div>}{c.credential && <div><dt>Wat je krijgt</dt><dd>{c.credential}</dd></div>}
                  </dl>
                  <p className="text-[0.8125rem] text-muted"><Out href={c.url}>{`Naar ${c.provider}`}</Out>. Nagekeken op {day(c.checked_at)}</p>
                </article>
              </li>
            ))}
          </ul>
          <section aria-labelledby="fakecourse" className="p-card grid gap-3"><h3 id="fakecourse" className="text-lg font-semibold">Zo herken je een slechte cursus</h3><Points points={fake} /></section>
        </>
      )}
    </Part>
  )
}

const TOPIC: Record<VideoTopic, string> = { basics: 'Basis', candles: 'Candles', risk: 'Risico', scams: 'Oplichting', strategies: 'Strategieën', stocks: 'Aandelen', crypto: 'Crypto' }
const LANGUAGE: Record<string, string> = { nl: 'Nederlands', en: 'Engels' }

export function Videos() {
  const [topic, setTopic] = useState<VideoTopic | ''>('')
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Part name="videos" title="Video's" sub="Uitleg van anderen, uitgekozen om wat je ervan leert. Er laadt niets van YouTube tot je op afspelen drukt.">
      {({ items }) => (
        <>
          <Filter label="Onderwerp" value={topic} options={(Object.entries(TOPIC) as [VideoTopic, string][]).filter(([k]) => items.some((v) => v.topic === k))} onChange={setTopic} />
          <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
            {items.filter((v) => !topic || v.topic === topic).map((v) => <li key={v.id}><VideoCard video={v} open={open === v.id} onOpen={() => setOpen(v.id)} /></li>)}
          </ul>
        </>
      )}
    </Part>
  )
}

/** Before the click there is only our own text. The player then comes from the address of YouTube without cookies. */
function VideoCard({ video: v, open, onOpen }: { video: Video; open: boolean; onOpen: () => void }) {
  const playable = /^[\w-]{11}$/.test(v.id)
  return (
    <article className="p-card grid h-full grid-cols-[minmax(0,1fr)] content-start gap-4">
      {playable && (
        <div className="tr-video">
          {open ? <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1`} title={v.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            : <button type="button" onClick={onOpen} aria-label={`Speel af: ${v.title}`}><span aria-hidden="true" className="play" /><span>Afspelen via YouTube</span></button>}
        </div>
      )}
      <header><h3 className="font-semibold text-pretty" lang={v.language}>{v.title}</h3><p className="text-[0.8125rem] text-muted">{v.channel}, {LANGUAGE[v.language] ?? v.language}, {TOPIC[v.topic]?.toLowerCase()}</p></header>
      <p className="text-[0.9375rem] text-pretty text-soft">{v.why}</p>
      <p className="text-[0.9375rem] text-pretty"><span className="text-muted">Let op: </span>{v.watch_for}</p>
      {playable && <p className="text-[0.8125rem]"><Out href={`https://www.youtube.com/watch?v=${v.id}`}>Bekijk op YouTube</Out></p>}
    </article>
  )
}

export function Ai() {
  return (
    <Part name="ai" title="Wat AI doet, en wat niet" sub="AI leest, rekent na en schrijft op. De regels en de grenzen komen van een mens, en de som komt uit gewone code.">
      {({ helps, cannot, service }) => (
        <>
          <section aria-labelledby="helps-title" className="grid gap-3">
            <h3 id="helps-title" className="text-xl font-semibold">Wat het makkelijker maakt</h3>
            <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              {helps.map((h) => <li key={h.title} className="p-card grid gap-3"><h4 className="font-semibold">{h.title}</h4><dl className="tr-swap"><div><dt>zonder</dt><dd>{h.without}</dd></div><div data-new><dt>met</dt><dd>{h.with}</dd></div></dl></li>)}
            </ul>
          </section>
          <section aria-labelledby="cannot-title" className="p-card grid gap-3"><h3 id="cannot-title" className="text-xl font-semibold">Wat het niet kan</h3><Points points={cannot} /></section>
          <section aria-labelledby="steps-title" className="grid gap-3">
            <h3 id="steps-title" className="text-xl font-semibold">Wie doet wat in onze dienst</h3>
            <ol role="list" className="pt-rows">{service.map((s, i) => <li key={s.step} className="grid gap-3 p-4"><h4 className="font-semibold"><span className="bd-num mr-2 text-muted">{i + 1}</span>{s.step}</h4><dl className="tr-facts"><div><dt>De AI</dt><dd>{s.ai}</dd></div><div><dt>Een mens</dt><dd>{s.human}</dd></div></dl></li>)}</ol>
          </section>
        </>
      )}
    </Part>
  )
}

const STATUS: Record<Service['status'], [string, Tone]> = { internal: ['alleen intern', 'soft'], preparing: ['in voorbereiding', 'warn'], possible: ['mogelijk later', 'muted'] }

export function Services() {
  return (
    <Part name="services" title="Diensten" sub="Wat we rond Trading doen of willen doen. Niets hiervan is nu te koop. Eerst kijkt een jurist of het mag.">
      {({ items }) => (
        <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {items.map((s) => (
            <li key={s.key}>
              <article className="p-card grid grid-cols-[minmax(0,1fr)] gap-4">
                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h3 className="text-lg font-semibold">{s.name}</h3><Tag tone={STATUS[s.status]?.[1]}>{STATUS[s.status]?.[0] ?? s.status}</Tag><p className="basis-full text-pretty text-soft">{s.for}</p></header>
                <div className="grid gap-4 md:grid-cols-3">
                  <div><h4 className="mb-2 text-sm font-medium">Wat je krijgt</h4><Points points={s.get} /></div>
                  <div><h4 className="mb-2 text-sm font-medium">Wat wij nodig hebben</h4><Points points={s.needs} /></div>
                  <div><h4 className="mb-2 text-sm font-medium">Wat we nooit doen</h4><Points points={s.never} /></div>
                </div>
                <p className="text-sm text-pretty"><span className="text-muted">Mag dit? </span>{s.legal}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </Part>
  )
}
