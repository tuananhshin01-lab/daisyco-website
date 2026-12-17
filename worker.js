import { DurableObject } from 'cloudflare:workers'
const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const limit = 6000000
function valid(d){
  const map=(m,test)=>m && Object.getPrototypeOf(m)===Object.prototype &&
    Object.entries(m).every(([k,v])=>/^[a-z0-9_-]{1,80}$/i.test(k)&&typeof v==='string'&&test(v))
  return d && Number.isSafeInteger(d.rev) &&
    map(d.text,s=>s.length<=5000) &&
    map(d.photos,s=>/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(s)) &&
    Array.isArray(d.items)&&d.items.length<=60 &&
    d.items.every(i=>typeof i.name==='string'&&i.name.trim()&&i.name.length<=120&&
      typeof i.desc==='string'&&i.desc.length<=600)
}
export class Content extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    this.sql=ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS pages (slot TEXT, n INTEGER, part TEXT, PRIMARY KEY(slot,n))')
  }
  read(slot){
    return JSON.parse(this.sql.exec('SELECT part FROM pages WHERE slot=? ORDER BY n',slot).toArray()
      .map(r=>r.part).join('')||'{"rev":0,"text":{},"photos":{},"items":[]}')
  }
  async fetch(req){
    const path=new URL(req.url).pathname
    if(req.method==='GET')return reply(this.read(path==='/api/live'?'live':'draft'))
    const raw=await req.text()
    if(raw.length>limit)return reply({},413)
    let data
    try{ data=JSON.parse(raw) }catch{return reply({},400)}
    if(!valid(data))return reply({},400)
    if(data.rev!==this.read('draft').rev)return reply({},409)
    data.rev++
    // ASCII JSON fragments keep each SQLite row below its size limit.
    const str=JSON.stringify(data).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
    this.ctx.storage.transactionSync(()=>{
      for(const slot of path==='/api/publish'?['draft','live']:['draft']){
        this.sql.exec('DELETE FROM pages WHERE slot=?',slot)
        for(let n=0;n<str.length;n+=500000)
          this.sql.exec('INSERT INTO pages VALUES(?,?,?)',slot,n,str.slice(n,n+500000))
      }
    })
    return reply({rev:data.rev})
  }
}
async function hash(s){
  return crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
}
export default {
  async fetch(req,env){
    const u=new URL(req.url), p=u.pathname
    if(p.startsWith('/api/')){
      const route=req.method+' '+p
      if(route!=='GET /api/live'){
        if(!['GET /api/draft','POST /api/draft','POST /api/publish'].includes(route))return reply({},404)
        if(!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length<16)return reply({},503)
        // Client sends a SHA-256 digest so Unicode passwords work in HTTP headers.
        const key=Array.from(new Uint8Array(await hash(env.ADMIN_PASSWORD)),b=>b.toString(16).padStart(2,'0')).join('')
        if(!crypto.subtle.timingSafeEqual(await hash(req.headers.get('Authorization')||''),await hash('Bearer '+key)))return reply({},401)
        if(req.method==='POST' && (req.headers.get('Origin')!==u.origin ||
          req.headers.get('Content-Type')!=='application/json'))return reply({},403)
        if(Number(req.headers.get('Content-Length'))>limit)return reply({},413)
      }
      return env.CONTENT.getByName('daisyco').fetch(req)
    }
    if(!['/','/admin','/admin/','/index.html','/script.js','/editor.js','/styles.css'].includes(p))
      return new Response('Not found',{status:404})
    if(p==='/admin/') return Response.redirect(new URL('/admin',u).href,302)
    if(p.startsWith('/admin'))u.pathname='/'
    const res=await env.ASSETS.fetch(new Request(u,req))
    if(!res.headers.get("Content-Type")?.includes("text/html"))return secure(res)
    return new HTMLRewriter().on('body',{element(el){
      el.append('<script src="/editor.js"></script>',{html:true})
    }}).transform(secure(res))
  }
}
function secure(res){
  const r=new Response(res.body,res)
  r.headers.set('X-Frame-Options','DENY')
  r.headers.set('X-Content-Type-Options','nosniff')
  r.headers.set('Content-Security-Policy',"script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'self'")
  return r
}
