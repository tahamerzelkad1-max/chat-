import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb, dict, STICKERS, ANIM } from './lib'
import type { Profile, Msg, Chat } from './lib'

type K = keyof typeof dict.en
type Lang = 'ar' | 'en'
type Ctx = { t: (k: K) => string; lang: Lang; setLang: (l: Lang) => void; dark: boolean; setDark: (d: boolean) => void }
const C = createContext<Ctx>(null as unknown as Ctx)
const useC = () => useContext(C)

const inp = 'rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent px-3 py-2 outline-none focus:border-wa'
const btn = 'rounded-lg bg-wa text-white px-4 py-2 font-medium disabled:opacity-50'
const fmt = (s: string, lang: string, o: Intl.DateTimeFormatOptions) => new Date(s).toLocaleString(lang, o)
const snip = (m?: Msg) => !m ? '' : m.kind === 'text' ? m.body || '' : m.kind === 'sticker' ? '🎭 ' + (m.body || '') : ({ image: '🖼️', video: '🎬', file: '📎' } as Record<string, string>)[m.kind] + ' ' + (m.body || '')

async function upload(uid: string, f: Blob, name: string) {
  const path = `${uid}/${Date.now()}-${name.replace(/[^\w.-]/g, '_')}`
  const { error } = await sb.storage.from('media').upload(path, f, { contentType: f.type || undefined })
  if (error) throw error
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl
}

const Av = ({ n, u, s = 40 }: { n: string; u?: string | null; s?: number }) =>
  u ? <img src={u} alt="" className="rounded-full object-cover shrink-0" style={{ width: s, height: s }} />
    : <div className="rounded-full bg-wa/80 text-white grid place-items-center shrink-0 font-bold" style={{ width: s, height: s }}>{(n || '?')[0].toUpperCase()}</div>

const Modal = ({ children, onClose }: { children: ReactNode; onClose: () => void }) =>
  <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" onClick={onClose}>
    <div className="w-full max-w-md max-h-[90vh] overflow-auto rounded-xl bg-white dark:bg-[#202c33] p-4 space-y-3" onClick={e => e.stopPropagation()}>{children}</div>
  </div>

export default function App() {
  const [s, setS] = useState<Session | null | undefined>(undefined)
  const [lang, setLang] = useState<Lang>(localStorage.lang || 'ar')
  const [dark, setDark] = useState(localStorage.dark === '1')
  useEffect(() => {
    sb.auth.getSession().then(r => setS(r.data.session))
    const { data } = sb.auth.onAuthStateChange((_e, x) => setS(x))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => { document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.documentElement.lang = lang; localStorage.lang = lang }, [lang])
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.dark = dark ? '1' : '0' }, [dark])
  const v: Ctx = { t: k => dict[lang][k], lang, setLang, dark, setDark }
  return <C.Provider value={v}>{s === undefined ? null : s ? <Main key={s.user.id} uid={s.user.id} /> : <Auth />}</C.Provider>
}

function Auth() {
  const { t, lang, setLang, dark, setDark } = useC()
  const [up, setUp] = useState(false)
  const [f, setF] = useState({ email: '', password: '', username: '' })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(''); setBusy(true)
    const email = f.email.trim()
    const { data, error } = up
      ? await sb.auth.signUp({ email, password: f.password, options: { data: { username: f.username.trim().replace(/\s+/g, '_') } } })
      : await sb.auth.signInWithPassword({ email, password: f.password })
    setBusy(false)
    if (error) setMsg(error.message); else if (up && !data.session) setMsg(t('confirm'))
  }
  return (
    <div className="h-full grid place-items-center p-4 bg-[#f0f2f5] dark:bg-[#0b141a]">
      <form onSubmit={submit} className="w-full max-w-sm bg-white dark:bg-[#202c33] rounded-2xl shadow-lg p-6 space-y-3">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold text-wa">💬 WhatsChat</h1>
          <div className="flex gap-2 text-lg">
            <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="text-sm font-semibold">{lang === 'ar' ? 'EN' : 'ع'}</button>
            <button type="button" onClick={() => setDark(!dark)}>{dark ? '☀️' : '🌙'}</button>
          </div>
        </div>
        {up && <input className={inp + ' w-full'} required maxLength={40} placeholder={t('username')} value={f.username} onChange={e => setF({ ...f, username: e.target.value })} />}
        <input className={inp + ' w-full'} type="email" required placeholder={t('email')} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
        <input className={inp + ' w-full'} type="password" required minLength={6} placeholder={t('password')} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
        {msg && <p className="text-sm text-red-600 dark:text-red-400">{msg}</p>}
        <button className={btn + ' w-full'} disabled={busy}>{up ? t('signup') : t('signin')}</button>
        <button type="button" className="w-full text-sm text-wa" onClick={() => { setUp(!up); setMsg('') }}>{up ? t('hasacct') : t('noacct')}</button>
      </form>
    </div>
  )
}

type Row = { c: Chat; name: string; o?: Profile; list: Msg[]; last?: Msg; unread: number }

function Main({ uid }: { uid: string }) {
  const { t, lang } = useC()
  const [me, setMe] = useState<Profile | null>(null)
  const [chats, setChats] = useState<Chat[]>([])
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [online, setOnline] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [modal, setModal] = useState<'new' | 'settings' | null>(null)
  const ref = useRef({ active, chats }); ref.current = { active, chats }

  const loadMe = () => sb.from('profiles').select('*').eq('id', uid).single().then(r => setMe(r.data as Profile))
  const loadChats = () => sb.from('members').select('last_read, conversations(id,is_group,name,members(user_id,last_read,profiles(*)))').eq('user_id', uid)
    .then(r => setChats((r.data || []).map((x: any) => ({ ...x.conversations, last_read: x.last_read }))))
  const merge = (a: Msg[]) => setMsgs(x => { const m = new Map(x.map(i => [i.id, i])); a.forEach(i => m.set(i.id, i)); return [...m.values()].sort((p, r) => p.created_at < r.created_at ? -1 : 1) })

  const notify = (m: Msg) => {
    if (m.sender_id === uid || (document.hasFocus() && ref.current.active === m.conversation_id)) return
    if (localStorage.notif === '0' || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const c = ref.current.chats.find(x => x.id === m.conversation_id)
    const who = c?.members.find(x => x.user_id === m.sender_id)?.profiles.username
    new Notification((m.mentions?.includes(uid) ? '@ ' : '') + (c?.is_group ? c.name + ' · ' : '') + who, { body: snip(m) })
  }

  useEffect(() => {
    loadMe(); loadChats()
    sb.from('messages').select('*').order('created_at', { ascending: false }).limit(300).then(r => merge((r.data || []) as Msg[]))
    const ch = sb.channel('db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => { const m = p.new as Msg; merge([m]); notify(m) })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => setMsgs(x => x.filter(m => m.id !== (p.old as any).id)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, () => loadChats())
      .subscribe()
    const pr = sb.channel('presence', { config: { presence: { key: uid } } })
    pr.on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(pr.presenceState())))).subscribe(s => { if (s === 'SUBSCRIBED') pr.track({ at: Date.now() }) })
    const beat = () => { sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', uid).then(() => loadChats()) }
    const hb = setInterval(beat, 60000); beat()
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission()
    return () => { sb.removeChannel(ch); sb.removeChannel(pr); clearInterval(hb) }
  }, [uid])

  useEffect(() => {
    if (!active) return
    sb.from('messages').select('*').eq('conversation_id', active).order('created_at', { ascending: false }).limit(100).then(r => merge((r.data || []) as Msg[]))
  }, [active])

  useEffect(() => {
    if (!active) return
    const c = chats.find(x => x.id === active)
    const last = msgs.filter(m => m.conversation_id === active).at(-1)
    if (c && last && last.sender_id !== uid && last.created_at > c.last_read)
      sb.from('members').update({ last_read: last.created_at }).match({ conversation_id: active, user_id: uid }).then(() => {})
  }, [active, msgs, chats])

  const rows: Row[] = chats.map(c => {
    const o = c.is_group ? undefined : c.members.find(x => x.user_id !== uid)?.profiles
    const list = msgs.filter(m => m.conversation_id === c.id)
    return { c, o, name: c.is_group ? c.name || '' : o?.username || '?', list, last: list.at(-1), unread: list.filter(m => m.sender_id !== uid && m.created_at > c.last_read).length }
  }).sort((a, b) => (b.last?.created_at || '').localeCompare(a.last?.created_at || ''))
  const ql = q.trim().toLowerCase()
  const shown = rows.filter(r => !ql || r.name.toLowerCase().includes(ql) || r.list.some(m => m.body?.toLowerCase().includes(ql)))
  const cur = rows.find(r => r.c.id === active)

  return (
    <div className="h-full flex bg-[#f0f2f5] dark:bg-[#0b141a]">
      <aside className={`${active ? 'hidden md:flex' : 'flex'} w-full md:w-[380px] shrink-0 flex-col border-e border-gray-200 dark:border-gray-700 bg-white dark:bg-[#111b21]`}>
        <div className="flex items-center gap-3 p-3 bg-[#f0f2f5] dark:bg-[#202c33]">
          <button onClick={() => setModal('settings')} title={t('settings')}><Av n={me?.username || ''} u={me?.avatar_url} /></button>
          <div className="flex-1 font-bold text-wa text-lg">WhatsChat</div>
          <button className="text-xl" title={t('newchat')} onClick={() => setModal('new')}>➕</button>
          <button className="text-xl" title={t('settings')} onClick={() => setModal('settings')}>⚙️</button>
        </div>
        <div className="p-2"><input className={inp + ' w-full !bg-[#f0f2f5] dark:!bg-[#202c33] !border-0'} placeholder={'🔍 ' + t('search')} value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="flex-1 overflow-auto">
          {shown.length === 0 && <p className="p-6 text-center text-gray-500">{t('nores')}</p>}
          {shown.map(r => (
            <button key={r.c.id} onClick={() => setActive(r.c.id)} className={`w-full flex items-center gap-3 px-3 py-3 text-start border-b border-gray-100 dark:border-gray-800 hover:bg-gray-100 dark:hover:bg-[#202c33] ${r.c.id === active ? 'bg-gray-100 dark:bg-[#2a3942]' : ''}`}>
              <Av n={r.name} u={r.o?.avatar_url} s={48} />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-2"><span className="font-semibold truncate">{r.name}</span>
                  {r.last && <span className="text-xs text-gray-500 shrink-0">{fmt(r.last.created_at, lang, { hour: '2-digit', minute: '2-digit' })}</span>}</div>
                <div className="flex justify-between gap-2 text-sm text-gray-500">
                  <span className="truncate">{r.last ? (r.last.sender_id === uid ? t('you') + ': ' : '') + snip(r.last) : ''}</span>
                  {r.unread > 0 && <span className="bg-wa text-white rounded-full min-w-5 h-5 px-1 text-xs grid place-items-center">{r.unread}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>
      <main className={`${active ? 'flex' : 'hidden md:flex'} flex-1 min-w-0`}>
        {cur && me ? <ChatView key={cur.c.id} r={cur} uid={uid} me={me} online={online} add={merge} del={id => setMsgs(x => x.filter(m => m.id !== id))} onBack={() => setActive(null)} />
          : <div className="m-auto text-gray-500 text-center p-6"><div className="text-6xl mb-3">💬</div>{t('empty')}</div>}
      </main>
      {modal === 'new' && <NewChat uid={uid} onClose={() => setModal(null)} onDone={id => { setModal(null); loadChats().then(() => setActive(id)) }} />}
      {modal === 'settings' && me && <Settings me={me} onSaved={() => { loadMe(); loadChats() }} onClose={() => setModal(null)} />}
    </div>
  )
}

function ChatView({ r, uid, me, online, add, del, onBack }: { r: Row; uid: string; me: Profile; online: Set<string>; add: (m: Msg[]) => void; del: (id: string) => void; onBack: () => void }) {
  const { t, lang } = useC()
  const { c, o, list } = r
  const [text, setText] = useState('')
  const [reply, setReply] = useState<Msg | null>(null)
  const [pick, setPick] = useState(false)
  const [busy, setBusy] = useState(false)
  const [typing, setTyping] = useState<string | null>(null)
  const [prof, setProf] = useState<Profile | null>(null)
  const ch = useRef<ReturnType<typeof sb.channel> | null>(null)
  const lastPing = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const nameOf = (id: string) => c.members.find(m => m.user_id === id)?.profiles

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [list.length])
  useEffect(() => {
    const x = sb.channel('typing:' + c.id); let to: ReturnType<typeof setTimeout>
    x.on('broadcast', { event: 't' }, ({ payload }) => { if (payload.id === uid) return; setTyping(payload.n); clearTimeout(to); to = setTimeout(() => setTyping(null), 2500) }).subscribe()
    ch.current = x
    return () => { clearTimeout(to); sb.removeChannel(x) }
  }, [c.id])

  const send = async (p: Partial<Msg>) => {
    const toks = new Set(p.body?.match(/@[^\s@]+/g)?.map(s => s.slice(1)))
    const mentions = c.is_group ? c.members.filter(m => toks.has(m.profiles.username)).map(m => m.user_id) : []
    const { data, error } = await sb.from('messages').insert({ conversation_id: c.id, sender_id: uid, kind: 'text', ...p, reply_to: reply?.id ?? null, mentions }).select().single()
    if (error) alert(error.message); else { add([data as Msg]); setReply(null) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); const b = text.trim(); if (!b) return; setText(''); send({ body: b }) }
  const onFile = async (f?: File) => {
    if (!f) return
    if (f.size > 25e6) return alert('Max 25MB')
    setBusy(true)
    try { const url = await upload(uid, f, f.name); await send({ kind: f.type.startsWith('image') ? 'image' : f.type.startsWith('video') ? 'video' : 'file', media_url: url, body: f.name }) }
    catch (e: any) { alert(e.message) }
    setBusy(false)
  }
  const jump = (id: string) => { const el = document.getElementById('m-' + id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 1300) }
  const remove = async (id: string) => { const { error } = await sb.from('messages').delete().eq('id', id); if (error) alert(error.message); else del(id) }
  const rich = (s: string) => s.split(/(@[^\s@]+)/g).map((p, i) => {
    const u = p[0] === '@' ? c.members.find(x => x.profiles.username === p.slice(1)) : undefined
    return u ? <button key={i} onClick={() => setProf(u.profiles)} className="text-sky-600 dark:text-sky-400 font-semibold">{p}</button> : p
  })

  const mm = c.is_group ? text.match(/(?:^|\s)@([^\s@]*)$/) : null
  const cands = mm ? c.members.filter(m => m.user_id !== uid && m.profiles.username.toLowerCase().startsWith(mm[1].toLowerCase())).slice(0, 6) : []
  const status = typing ? `${typing} ${t('typing')}` : c.is_group ? c.members.map(m => m.profiles.username).join(', ')
    : o ? (online.has(o.id) ? t('online') : `${t('lastseen')} ${fmt(o.last_seen, lang, { dateStyle: 'short', timeStyle: 'short' })}`) : ''

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="flex items-center gap-3 p-2 px-3 bg-[#f0f2f5] dark:bg-[#202c33]">
        <button className="md:hidden text-xl rtl:rotate-180" onClick={onBack}>←</button>
        <button className="flex items-center gap-3 min-w-0 text-start" onClick={() => o && setProf(o)}>
          <Av n={r.name} u={o?.avatar_url} />
          <div className="min-w-0"><div className="font-semibold truncate">{r.name}</div><div className="text-xs text-gray-500 truncate">{status}</div></div>
        </button>
      </header>
      <div className="flex-1 overflow-auto py-2 bg-[#efeae2] dark:bg-[#0b141a]">
        {list.map(m => {
          const mine = m.sender_id === uid, sp = nameOf(m.sender_id), rp = m.reply_to ? list.find(x => x.id === m.reply_to) : undefined
          const others = c.members.filter(x => x.user_id !== uid)
          const read = others.length > 0 && others.every(x => x.last_read >= m.created_at)
          const delivered = read || others.some(x => online.has(x.user_id))
          const st = m.kind === 'sticker'
          return (
            <div key={m.id} id={'m-' + m.id} className={`group flex px-3 py-0.5 ${mine ? 'justify-end' : 'justify-start'}`}>
              <div onDoubleClick={() => setReply(m)} className={`relative max-w-[82%] md:max-w-[65%] rounded-lg px-2 py-1 ${st ? '' : 'shadow-sm ' + (mine ? 'bg-[#d9fdd3] dark:bg-wad' : 'bg-white dark:bg-[#202c33]')}`}>
                {c.is_group && !mine && <div className="text-xs font-bold text-wa">{sp?.username}</div>}
                {rp && <button onClick={() => jump(rp.id)} className="block w-full text-start border-s-4 border-wa bg-black/5 dark:bg-white/10 rounded p-1 mb-1 text-xs">
                  <b className="text-wa">{nameOf(rp.sender_id)?.username}</b><div className="truncate">{snip(rp)}</div></button>}
                {m.kind === 'image' && <img src={m.media_url!} alt="" className="rounded max-h-72 cursor-pointer" onClick={() => window.open(m.media_url!)} />}
                {m.kind === 'video' && <video src={m.media_url!} controls className="rounded max-h-72" />}
                {m.kind === 'file' && <a href={m.media_url!} target="_blank" rel="noreferrer" className="underline break-all">📎 {m.body}</a>}
                {st && (m.media_url ? <img src={m.media_url} alt="" className="w-28 h-28 object-contain" /> : <span className={`text-6xl leading-tight ${ANIM.has(m.body || '') ? 'bop' : ''}`}>{m.body}</span>)}
                {m.kind === 'text' && <div className="whitespace-pre-wrap break-words">{rich(m.body || '')}</div>}
                <div className="text-[10px] text-gray-500 text-end">{fmt(m.created_at, lang, { hour: '2-digit', minute: '2-digit' })}
                  {mine && <span className={`ms-1 ${read ? 'text-sky-500' : ''}`}>{delivered ? '✓✓' : '✓'}</span>}</div>
                <div className="absolute top-0 -end-12 flex opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-50 text-sm">
                  <button title={t('reply')} onClick={() => setReply(m)}>↩️</button>
                  {mine && <button title={t('del')} onClick={() => remove(m.id)}>🗑️</button>}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      {reply && <div className="flex justify-between items-center gap-2 px-3 py-2 bg-[#f0f2f5] dark:bg-[#202c33] border-s-4 border-wa text-sm">
        <div className="min-w-0"><b className="text-wa">{nameOf(reply.sender_id)?.username}</b><div className="truncate">{snip(reply)}</div></div>
        <button onClick={() => setReply(null)}>✕</button></div>}
      <form onSubmit={submit} className="relative flex items-center gap-2 p-2 bg-[#f0f2f5] dark:bg-[#202c33]">
        {pick && <Stickers uid={uid} onPick={s => { setPick(false); send(s.startsWith('http') ? { kind: 'sticker', media_url: s } : { kind: 'sticker', body: s }) }} />}
        {cands.length > 0 && <div className="absolute bottom-full start-2 mb-1 w-64 rounded-lg bg-white dark:bg-[#2a3942] shadow-lg overflow-hidden">
          {cands.map(m => <button type="button" key={m.user_id} className="w-full flex items-center gap-2 p-2 text-start hover:bg-gray-100 dark:hover:bg-[#111b21]"
            onClick={() => setText(text.replace(/@([^\s@]*)$/, '@' + m.profiles.username + ' '))}><Av n={m.profiles.username} u={m.profiles.avatar_url} s={28} />{m.profiles.username}</button>)}</div>}
        <button type="button" className="text-2xl" onClick={() => setPick(!pick)}>😊</button>
        <button type="button" className="text-2xl" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? '⏳' : '📎'}</button>
        <input ref={fileRef} type="file" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        <input className={inp + ' flex-1 min-w-0 !bg-white dark:!bg-[#2a3942] !border-0'} maxLength={4000} placeholder={t('type')} value={text}
          onChange={e => { setText(e.target.value); if (Date.now() - lastPing.current > 1500) { lastPing.current = Date.now(); ch.current?.send({ type: 'broadcast', event: 't', payload: { id: uid, n: me.username } }) } }} />
        <button className={btn + ' rtl:rotate-180'}>➤</button>
      </form>
      {prof && <Modal onClose={() => setProf(null)}><div className="text-center space-y-2">
        <div className="flex justify-center"><Av n={prof.username} u={prof.avatar_url} s={96} /></div>
        <div className="text-xl font-bold">{prof.username}</div><div className="text-gray-500">{prof.about}</div>
        <div className="text-sm text-gray-500">{online.has(prof.id) ? t('online') : `${t('lastseen')} ${fmt(prof.last_seen, lang, { dateStyle: 'short', timeStyle: 'short' })}`}</div></div></Modal>}
    </div>
  )
}

function Stickers({ uid, onPick }: { uid: string; onPick: (s: string) => void }) {
  const { t } = useC()
  const [fav, setFav] = useState<string[]>(JSON.parse(localStorage.fav || '[]'))
  const [mine, setMine] = useState<string[]>(JSON.parse(localStorage.mine || '[]'))
  const [tab, setTab] = useState(Object.keys(STICKERS)[0])
  const all: Record<string, string[]> = { '⭐': fav, ...STICKERS, '➕': mine }
  const toggle = (s: string) => { const n = fav.includes(s) ? fav.filter(x => x !== s) : [...fav, s]; setFav(n); localStorage.fav = JSON.stringify(n) }
  const addNew = async (f?: File) => {
    if (!f) return
    try { const n = [...mine, await upload(uid, f, 'st-' + f.name)]; setMine(n); localStorage.mine = JSON.stringify(n) } catch (e: any) { alert(e.message) }
  }
  return (
    <div className="absolute bottom-full inset-x-0 h-64 bg-white dark:bg-[#2a3942] border-t border-gray-200 dark:border-gray-700 flex flex-col">
      <div className="flex gap-1 p-1 border-b border-gray-200 dark:border-gray-700">
        {Object.keys(all).map(k => <button type="button" key={k} onClick={() => setTab(k)} className={`px-3 py-1 rounded text-xl ${tab === k ? 'bg-wa/20' : ''}`}>{k}</button>)}
      </div>
      <div className="flex-1 overflow-auto p-2 grid grid-cols-4 sm:grid-cols-6 gap-2 content-start">
        {all[tab].map(s => (
          <div key={s} className="relative grid place-items-center h-16">
            <button type="button" onClick={() => onPick(s)}>{s.startsWith('http') ? <img src={s} alt="" className="w-14 h-14 object-contain" /> : <span className={`text-4xl ${ANIM.has(s) ? 'bop' : ''}`}>{s}</span>}</button>
            <button type="button" onClick={() => toggle(s)} className="absolute top-0 end-0 text-xs">{fav.includes(s) ? '⭐' : '☆'}</button>
          </div>
        ))}
        {tab === '➕' && <label className="h-16 grid place-items-center border-2 border-dashed rounded cursor-pointer text-xs text-center text-gray-500">{t('add')}
          <input type="file" accept="image/*" hidden onChange={e => { addNew(e.target.files?.[0]); e.target.value = '' }} /></label>}
      </div>
    </div>
  )
}

function NewChat({ uid, onDone, onClose }: { uid: string; onDone: (id: string) => void; onClose: () => void }) {
  const { t } = useC()
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Profile[]>([])
  const [sel, setSel] = useState<Profile[]>([])
  const [name, setName] = useState('')
  useEffect(() => {
    const h = setTimeout(() => { sb.from('profiles').select('*').neq('id', uid).ilike('username', `%${q.replace(/[%_]/g, '')}%`).limit(20).then(r => setRes((r.data || []) as Profile[])) }, 250)
    return () => clearTimeout(h)
  }, [q])
  const toggle = (p: Profile) => setSel(s => s.some(x => x.id === p.id) ? s.filter(x => x.id !== p.id) : [...s, p])
  const go = async () => {
    const isG = sel.length > 1 || !!name.trim()
    if (isG && !name.trim()) return alert(t('groupname'))
    const { data, error } = await sb.rpc('create_chat', { uids: sel.map(s => s.id), gname: isG ? name.trim() : null })
    if (error) alert(error.message); else onDone(data as string)
  }
  return (
    <Modal onClose={onClose}>
      <h2 className="font-bold text-lg">{t('newchat')}</h2>
      <input className={inp + ' w-full'} autoFocus placeholder={t('findusers')} value={q} onChange={e => setQ(e.target.value)} />
      <div className="flex flex-wrap gap-1">{sel.map(s => <button key={s.id} onClick={() => toggle(s)} className="px-2 py-1 rounded-full bg-wa/20 text-sm">{s.username} ✕</button>)}</div>
      <div className="max-h-56 overflow-auto">
        {res.length === 0 && <p className="text-center text-gray-500 py-2">{t('nores')}</p>}
        {res.map(p => <button key={p.id} onClick={() => toggle(p)} className={`w-full flex items-center gap-3 p-2 rounded text-start ${sel.some(x => x.id === p.id) ? 'bg-wa/20' : 'hover:bg-gray-100 dark:hover:bg-[#111b21]'}`}><Av n={p.username} u={p.avatar_url} />{p.username}</button>)}
      </div>
      {sel.length > 0 && <input className={inp + ' w-full'} maxLength={60} placeholder={t('groupname')} value={name} onChange={e => setName(e.target.value)} />}
      <button className={btn + ' w-full'} disabled={!sel.length} onClick={go}>{t('create')}</button>
    </Modal>
  )
}

function Settings({ me, onSaved, onClose }: { me: Profile; onSaved: () => void; onClose: () => void }) {
  const { t, lang, setLang, dark, setDark } = useC()
  const [u, setU] = useState(me.username)
  const [a, setA] = useState(me.about || '')
  const [notif, setNotif] = useState(localStorage.notif !== '0')
  const pic = async (f?: File) => {
    if (!f) return
    try { const url = await upload(me.id, f, 'avatar-' + f.name); await sb.from('profiles').update({ avatar_url: url }).eq('id', me.id); onSaved() } catch (e: any) { alert(e.message) }
  }
  const save = async () => {
    const un = u.trim().replace(/\s+/g, '_'); if (!un) return
    const { error } = await sb.from('profiles').update({ username: un, about: a }).eq('id', me.id)
    if (error) return alert(error.message)
    localStorage.notif = notif ? '1' : '0'
    if (notif && typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission()
    onSaved(); onClose()
  }
  const row = 'flex items-center justify-between'
  return (
    <Modal onClose={onClose}>
      <h2 className="font-bold text-lg">{t('settings')}</h2>
      <label className="flex flex-col items-center gap-1 cursor-pointer"><Av n={u} u={me.avatar_url} s={80} /><span className="text-sm text-wa">{t('photo')}</span>
        <input type="file" accept="image/*" hidden onChange={e => pic(e.target.files?.[0])} /></label>
      <input className={inp + ' w-full'} maxLength={40} placeholder={t('username')} value={u} onChange={e => setU(e.target.value)} />
      <input className={inp + ' w-full'} maxLength={140} placeholder={t('about')} value={a} onChange={e => setA(e.target.value)} />
      <div className={row}>{t('lang')}<button className="font-semibold text-wa" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button></div>
      <div className={row}>{t('dark')}<input type="checkbox" className="w-5 h-5 accent-[#00a884]" checked={dark} onChange={e => setDark(e.target.checked)} /></div>
      <div className={row}>{t('notif')}<input type="checkbox" className="w-5 h-5 accent-[#00a884]" checked={notif} onChange={e => setNotif(e.target.checked)} /></div>
      <button className={btn + ' w-full'} onClick={save}>{t('save')}</button>
      <button className="w-full text-red-600 py-2" onClick={() => sb.auth.signOut()}>{t('logout')}</button>
    </Modal>
  )
}
