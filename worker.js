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
  async scheduleMail(){
    if(!this.env.RESEND_API_KEY)return
    const {due}=this.sql.exec('SELECT min(due) due FROM mail_queue WHERE state=0').one()
    if(due!==null)await this.ctx.storage.setAlarm(Math.max(Date.now()+1000,due))
  }
  async alarm(){
    if(!this.env.RESEND_API_KEY)return
    const job=this.sql.exec('SELECT id,tries,created FROM mail_queue WHERE state=0 AND due<=? ORDER BY due LIMIT 1',Date.now()).toArray()[0]
    if(job){
      let sent=false
      try{
        const response=await fetch('https://api.resend.com/emails',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
          headers:{'Authorization':'Bearer '+this.env.RESEND_API_KEY,'Content-Type':'application/json',
            'Idempotency-Key':'daisyco-inquiry-'+job.id+'-'+job.created},
          body:JSON.stringify({
            from:'DAISYCO <thongbao@daisycogroup.com>',
            to:['nhamaysanxuatmypham@daisycogroup.com'],
            subject:'[DAISYCO] Yêu cầu tư vấn mới #'+job.id,
            text:'Website DAISYCO nhận yêu cầu #'+job.id+' lúc '+new Date(job.created).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+
              ' (giờ Việt Nam).\\n\\nĐăng nhập và chọn “Thông tin đặt hàng” để xem thông tin khách hàng.\\nhttps://daisyco-website.daisycogroup.workers.dev/admin'
          })
        })
        sent=response.ok&&!!(await response.json()).id
      }catch{ /* Không ghi khóa hoặc nội dung email vào log. */ }
      const delays=[60000,300000,1800000,7200000]
      this.sql.exec('UPDATE mail_queue SET state=?,tries=tries+1,due=? WHERE id=?',
        sent?1:job.tries>=delays.length?2:0,Date.now()+(delays[job.tries]||0),job.id)
    }
    await this.scheduleMail()
  }
  async inquiries(req){
    const sql=this.sql
    sql.exec(`CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, nonce TEXT UNIQUE, created INTEGER,
      name TEXT, phone TEXT, email TEXT, interest TEXT, message TEXT, search_text TEXT, stage INTEGER DEFAULT 0)`)
    sql.exec('CREATE TABLE IF NOT EXISTS mail_queue (id INTEGER PRIMARY KEY, created INTEGER, due INTEGER, state INTEGER DEFAULT 0, tries INTEGER DEFAULT 0)')
    sql.exec('CREATE INDEX IF NOT EXISTS by_due ON mail_queue(state,due)')
    sql.exec('CREATE INDEX IF NOT EXISTS by_stage ON inquiries(stage)')
    const u=new URL(req.url)
    if(u.pathname==='/api/inquiries/summary'){
      const counts=sql.exec('SELECT (SELECT count(*) FROM inquiries WHERE stage=0) fresh, coalesce(max(id),0) latest FROM inquiries').one()
      if(this.env.RESEND_API_KEY && await this.ctx.storage.getAlarm()===null)await this.scheduleMail()
      return reply({...counts,configured:!!this.env.RESEND_API_KEY,failed:sql.exec('SELECT count(*) n FROM mail_queue WHERE state=2').one().n})
    }
    if(u.pathname==='/api/inquiries/retry'){
      const input=await req.json().catch(()=>null)
      if(!this.env.RESEND_API_KEY||!Number.isSafeInteger(input?.id))return reply({},400)
      sql.exec('UPDATE mail_queue SET tries=0,state=0,due=? WHERE id=? AND state=2',Date.now(),input.id)
      await this.scheduleMail()
      return reply({ok:true})
    }
    if(u.pathname==='/api/inquiries/search'){
      const filterData=await req.json().catch(()=>null)
      if(typeof filterData?.q!=='string')return reply({},400)
      const page=filterData.page
      if(!Number.isInteger(page)||page<0||page>1000000)return reply({},400)
      const q=filterData.q.trim().slice(0,100).toLowerCase()
      const filter=" WHERE instr(search_text,?)>0"
      const rows=sql.exec('SELECT id,created,name,phone,email,interest,message,stage,(SELECT state FROM mail_queue WHERE mail_queue.id=inquiries.id) mail FROM inquiries'+filter+
        ' ORDER BY id DESC LIMIT 15 OFFSET ?',q,page*15).toArray()
      const counts=sql.exec('SELECT count(*) total, count(*) FILTER(WHERE stage=0) fresh FROM inquiries'+filter,q).one()
      return reply({...counts,rows,configured:!!this.env.RESEND_API_KEY})
    }
    let d
    try{d=await req.json()}catch{return reply({},400)}
    if(!d||typeof d!=='object')return reply({},400)
    if(u.pathname==='/api/inquiries/stage'){
      if(!Number.isSafeInteger(d.id)||![0,1,2].includes(d.stage))return reply({},400)
      const updated=sql.exec('UPDATE inquiries SET stage=? WHERE id=? RETURNING id',d.stage,d.id).toArray()
      return updated.length?reply({ok:true}):reply({},404)
    }
    const limits={name:120,phone:25,email:254,interest:100,message:3000,nonce:36}
    for(const [key,max] of Object.entries(limits)){
      if(typeof d[key]!=='string'||d[key].length>max||d[key].includes('\0'))return reply({},400)
      d[key]=d[key].trim()
    }
    if(!d.name||!d.interest||!/^\+?\d{8,15}$/.test(d.phone.replace(/[ ().-]/g,''))||
      (d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))||
      !/^[0-9a-f-]{36}$/.test(d.nonce))return reply({},400)
    const now=Date.now()
    sql.exec('CREATE TABLE IF NOT EXISTS throttle (key TEXT PRIMARY KEY, until_ms INTEGER, hits INTEGER)')
    sql.exec('DELETE FROM throttle WHERE until_ms<=?',now)
    const hits=sql.exec('INSERT INTO throttle VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits',
      req.headers.get('X-Rate-Key'),now+600000).one().hits
    if(hits>10)return reply({},429)
    this.ctx.storage.transactionSync(()=>{
      const inserted=sql.exec('INSERT OR IGNORE INTO inquiries(nonce,created,name,phone,email,interest,message,search_text) VALUES(?,?,?,?,?,?,?,?) RETURNING id',
      d.nonce,now,d.name,d.phone,d.email,d.interest,d.message,[d.name,d.phone,d.email].join(' ').toLowerCase()).toArray()[0]
      if(inserted)sql.exec('INSERT INTO mail_queue(id,created,due) VALUES(?,?,?)',inserted.id,now,now)
    })
    await this.scheduleMail()
    return reply({ok:true},201)
  }
  async fetch(req){
    const path=new URL(req.url).pathname
    if(path.startsWith('/api/inquiries'))return this.inquiries(req)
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
      const submit=route==='POST /api/inquiries'
      if(p.startsWith('/api/inquiries')&&req.method==='POST'){
        if(req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='application/json')return reply({},403)
        if(!req.headers.has('Content-Length')||Number(req.headers.get('Content-Length'))>24000)return reply({},413)
      }
      if(submit){
        if(!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<16)return reply({},503)
        const headers=new Headers(req.headers)
        const digest=await hash(env.ADMIN_PASSWORD+'|'+(req.headers.get('CF-Connecting-IP')||'local'))
        headers.set('X-Rate-Key',Array.from(new Uint8Array(digest)).join('-'))
        return env.CONTENT.getByName('private-inquiries').fetch(new Request(req,{headers}))
      }
      if(route!=='GET /api/live'){
        if(!['GET /api/inquiries/summary','POST /api/inquiries/retry','POST /api/inquiries/search','POST /api/inquiries/stage','GET /api/draft','POST /api/draft','POST /api/publish'].includes(route))return reply({},404)
        if(!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length<16)return reply({},503)
        // Client sends a SHA-256 digest so Unicode passwords work in HTTP headers.
        const key=Array.from(new Uint8Array(await hash(env.ADMIN_PASSWORD)),b=>b.toString(16).padStart(2,'0')).join('')
        if(!crypto.subtle.timingSafeEqual(await hash(req.headers.get('Authorization')||''),await hash('Bearer '+key)))return reply({},401)
        if(req.method==='POST' && (req.headers.get('Origin')!==u.origin ||
          req.headers.get('Content-Type')!=='application/json'))return reply({},403)
        if(Number(req.headers.get('Content-Length'))>limit)return reply({},413)
      }
      return env.CONTENT.getByName(p.startsWith('/api/inquiries')?'private-inquiries':'daisyco').fetch(req)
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
