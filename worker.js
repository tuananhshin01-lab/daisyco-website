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
  async sendNotice(to,id,customer,created){
    if(!this.env.RESEND_API_KEY)return 'Thiếu RESEND_API_KEY trong Cloudflare Workers.'
    const link=siteOrigin+'/admin#thong-tin-dat-hang'
    try{
      const info=customer||{name:'Khách hàng mẫu',phone:'0900 000 000',email:'khach@example.com',
        interest:'Gia công mỹ phẩm',message:'Tôi cần tư vấn sản xuất 1.000 chai serum 30 ml và thiết kế nhãn.'}
      const line=value=>value.replace(/[\r\n]+/g,' ')
      const time=new Date(created??Date.now()).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})
      const text=[
        id?'DAISYCO · Yêu cầu mới #'+id:'THƯ THỬ · Dữ liệu minh họa, không có đơn hàng mới.',
        'Thời gian (Việt Nam): '+time,'',
        'Họ tên: '+line(info.name),
        'Điện thoại: '+line(info.phone),
        'Email: '+(info.email||'Không cung cấp'),
        'Nhu cầu: '+line(info.interest),'',
        'Nội dung khách gửi:',
        info.message||'Không có ghi chú bổ sung.'
      ].join('\n')
      const r=await fetch('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+this.env.RESEND_API_KEY,'Content-Type':'application/json',
          'Idempotency-Key':id?'daisyco-inquiry-'+id:crypto.randomUUID()},
        body:JSON.stringify({from:this.env.NOTIFY_FROM||'DAISYCO <thongbao@daisycogroup.com>',to:[to],
          subject:id?'DAISYCO | Yêu cầu mới #'+id:'DAISYCO | Kiểm tra thông báo',
          text:text+'\n\n— DAISYCO —\nXem trong trang quản trị:\n'+link})
      })
      if(r.ok&&(await r.json()).id)return ''
      return 'Resend từ chối gửi ('+r.status+'). Kiểm tra khóa API, tên miền gửi và địa chỉ nhận.'
    }catch{return 'Chưa xác nhận được kết quả gửi. Hãy kiểm tra Resend.'}
  }
  async notify(to,id,customer,created){
    const error=await this.sendNotice(to,id,customer,created)
    this.sql.exec('UPDATE mail_settings SET last_result=? WHERE slot=1 AND recipient=?',
      '#'+id+' · '+(error||'Resend đã tiếp nhận thư.'),to)
  }
  async inquiries(req){
    const sql=this.sql
    sql.exec(`CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, nonce TEXT UNIQUE, created INTEGER,
      name TEXT, phone TEXT, email TEXT, interest TEXT, message TEXT, search_text TEXT, stage INTEGER DEFAULT 0)`)
    const u=new URL(req.url)
    sql.exec("CREATE TABLE IF NOT EXISTS mail_settings(slot INTEGER PRIMARY KEY,recipient TEXT,last_result TEXT)")
    const settings=()=>sql.exec('SELECT recipient,last_result FROM mail_settings WHERE slot=1').toArray()[0]||{recipient:'',last_result:''}
    if(u.pathname==='/api/inquiries/mail'){
      if(req.method==='GET')return reply({...settings(),ready:!!this.env.RESEND_API_KEY})
      const opts=await req.json().catch(()=>null)
      if(opts?.test===true){
        const to=settings().recipient
        if(!to)return reply({},400)
        return reply({error:await this.sendNotice(to)})
      }
      const to=opts?.recipient
      if(typeof to!=='string'||to.length>254||(to&&!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(to)))return reply({},400)
      sql.exec("INSERT OR REPLACE INTO mail_settings VALUES(1,?,'')",to)
      return reply({ok:true})
    }
    sql.exec('CREATE TABLE IF NOT EXISTS inbox_seen (slot INTEGER PRIMARY KEY, last_id INTEGER NOT NULL)')
    if(u.pathname==='/api/inquiries/summary'){
      sql.exec('CREATE INDEX IF NOT EXISTS by_stage ON inquiries(stage)')
      return reply(sql.exec('SELECT (SELECT count(*) FROM inquiries WHERE stage=0 AND id>coalesce((SELECT last_id FROM inbox_seen WHERE slot=1),0)) fresh, coalesce(max(id),0) latest FROM inquiries').one())
    }
    if(u.pathname==='/api/inquiries/search'){
      const filterData=await req.json().catch(()=>null)
      if(typeof filterData?.q!=='string')return reply({},400)
      const page=filterData.page
      if(!Number.isInteger(page)||page<0||page>1000000)return reply({},400)
      const q=filterData.q.trim().slice(0,100).toLowerCase()
      const filter=" WHERE instr(search_text,?)>0"
      const rows=sql.exec('SELECT id,created,name,phone,email,interest,message,stage FROM inquiries'+filter+
        ' ORDER BY id DESC LIMIT 15 OFFSET ?',q,page*15).toArray()
      const counts=sql.exec('SELECT count(*) total, count(*) FILTER(WHERE stage=0) fresh FROM inquiries'+filter,q).one()
      // Only acknowledge the newest unfiltered list, independently of processing stage.
      if(filterData.markSeen===true && page===0 && !q && rows.length){
        sql.exec('INSERT INTO inbox_seen VALUES(1,?) ON CONFLICT(slot) DO UPDATE SET last_id=max(last_id,excluded.last_id)',rows[0].id)
      }
      return reply({...counts,rows})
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
    const row=sql.exec('INSERT OR IGNORE INTO inquiries(nonce,created,name,phone,email,interest,message,search_text) VALUES(?,?,?,?,?,?,?,?) RETURNING id',
      d.nonce,now,d.name,d.phone,d.email,d.interest,d.message,[d.name,d.phone,d.email].join(' ').toLowerCase()).toArray()[0]
    if(row&&this.env.RESEND_API_KEY){
      const to=settings().recipient
      if(to)this.ctx.waitUntil(this.notify(to,row.id,d,now))
    }
    return reply({ok:true},201)
  }
  async adminAuth(req){
    const sql=this.sql, path=new URL(req.url).pathname, now=Date.now()
    sql.exec('CREATE TABLE IF NOT EXISTS admin_credentials(slot INTEGER PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS admin_sessions(token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS admin_throttle(rate_key TEXT PRIMARY KEY, until_ms INTEGER NOT NULL, hits INTEGER NOT NULL)')
    const current=()=>sql.exec('SELECT salt,verifier FROM admin_credentials WHERE slot=1').toArray()[0]||null
    const version=row=>row?.verifier||'initial'
    const validPassword=value=>typeof value==='string' && value.length>=16 && value.length<=512 && !!value.trim()
    const compare=async(password,row)=>{
      if(!validPassword(password))return false
      if(!row){
        if(!this.env.ADMIN_PASSWORD || this.env.ADMIN_PASSWORD.length<16)return false
        return crypto.subtle.timingSafeEqual(await hash(password),await hash(this.env.ADMIN_PASSWORD))
      }
      const bytes=await passwordVerifier(password,fromHex(row.salt))
      return crypto.subtle.timingSafeEqual(bytes,fromHex(row.verifier))
    }
    const sessionHash=async()=>{
      const auth=req.headers.get('Authorization')||''
      if(!/^Bearer [a-f0-9]{64}$/.test(auth))return null
      return toHex(await hash(auth.slice(7)))
    }
    const activeSession=key=>key && sql.exec('SELECT 1 AS valid FROM admin_sessions WHERE token_hash=? AND expires>?',key,Date.now()).toArray().length>0
    const issue=async()=>{
      const token=toHex(crypto.getRandomValues(new Uint8Array(32)))
      return {token,key:toHex(await hash(token))}
    }
    const saveSession=session=>{
      sql.exec('DELETE FROM admin_sessions WHERE expires<=?',Date.now())
      sql.exec('INSERT INTO admin_sessions VALUES(?,?)',session.key,Date.now()+8*60*60*1000)
      return reply({ok:true,token:session.token})
    }
    if(path==='/api/admin/verify' || path==='/api/admin/logout'){
      const key=await sessionHash()
      if(!activeSession(key))return reply({},401)
      if(path.endsWith('/logout'))sql.exec('DELETE FROM admin_sessions WHERE token_hash=?',key)
      return reply({ok:true})
    }
    if(!['/api/admin/login','/api/admin/password'].includes(path))return reply({},404)
    const oldRow=current()
    if(!oldRow&&(!this.env.ADMIN_PASSWORD||this.env.ADMIN_PASSWORD.length<16))return reply({},503)
    const raw=await req.text()
    if(raw.length>5000)return reply({},413)
    let d
    try{d=JSON.parse(raw)}catch{return reply({},400)}
    if(!d||typeof d!=='object')return reply({},400)
    const change=path==='/api/admin/password'
    const key=change?await sessionHash():null
    if(change&&!activeSession(key))return reply({},401)
    const rateKey=(change?'change:':'login:')+(req.headers.get('X-Admin-Rate')||'local')
    sql.exec('DELETE FROM admin_throttle WHERE until_ms<=?',now)
    const hits=sql.exec('INSERT INTO admin_throttle VALUES(?,?,1) ON CONFLICT(rate_key) DO UPDATE SET hits=hits+1 RETURNING hits',rateKey,now+15*60*1000).one().hits
    if(hits>10)return reply({},429)
    if(change){
      if(!validPassword(d.newPassword)||d.newPassword!==d.confirmPassword||d.newPassword===d.oldPassword)return reply({},400)
      if(!await compare(d.oldPassword,oldRow))return reply({},401)
      const salt=crypto.getRandomValues(new Uint8Array(16))
      const verifier=toHex(await passwordVerifier(d.newPassword,salt))
      const next=await issue()
      // Serialize the write and invalidate all outstanding sessions, even during concurrent changes.
      if(version(current())!==version(oldRow)||!activeSession(key))return reply({},401)
      return this.ctx.storage.transactionSync(()=>{
        sql.exec('INSERT OR REPLACE INTO admin_credentials VALUES(1,?,?)',toHex(salt),verifier)
        sql.exec('DELETE FROM admin_sessions')
        sql.exec('DELETE FROM admin_throttle WHERE rate_key=?',rateKey)
        return saveSession(next)
      })
    }
    if(!await compare(d.password,oldRow))return reply({},401)
    const next=await issue()
    if(version(current())!==version(oldRow))return reply({},401)
    sql.exec('DELETE FROM admin_throttle WHERE rate_key=?',rateKey)
    return saveSession(next)
  }
  async fetch(req){
    const path=new URL(req.url).pathname
    if(path.startsWith('/api/admin/'))return this.adminAuth(req)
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
function toHex(bytes){return Array.from(new Uint8Array(bytes.buffer||bytes,bytes.byteOffset||0,bytes.byteLength),b=>b.toString(16).padStart(2,'0')).join('')}
function fromHex(s){return Uint8Array.from(s.match(/.{2}/g)||[],b=>parseInt(b,16))}
async function passwordVerifier(password,salt){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits'])
  return crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:100000},key,256)
}
const siteOrigin='https://daisycogroup.com'
const aliases=new Set(['www.daisycogroup.com','daisyco-website.daisycogroup.workers.dev'])
export default {
  async fetch(req,env){
    const u=new URL(req.url), p=u.pathname
    if(aliases.has(u.hostname)||(u.hostname==='daisycogroup.com' && u.protocol==='http:')||p==='/index.html'){
      const target=new URL(siteOrigin)
      target.pathname=p==='/index.html'?'/':p
      target.search=u.search
      return Response.redirect(target.href,308)
    }
    if(p==='/robots.txt')return new Response('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: '+siteOrigin+'/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600'}})
    if(p==='/sitemap.xml')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(pages).concat(Object.keys(productPages),Object.keys(blogPages)).map(path=>'<url><loc>'+siteOrigin+path+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600'}})
    if(p.endsWith('/') && p!=='/' && p!=='/admin/' && (Object.hasOwn(pages,p.slice(0,-1))||Object.hasOwn(productPages,p.slice(0,-1))||Object.hasOwn(blogPages,p.slice(0,-1)))){const target=new URL(u);target.pathname=p.slice(0,-1);return Response.redirect(target.href,308)}
    if(p.startsWith('/api/')){
      const route=req.method+' '+p
      const submit=route==='POST /api/inquiries'
      const authRoutes=['POST /api/admin/login','POST /api/admin/password','POST /api/admin/logout']
      if(p.startsWith('/api/admin/')){
        if(!authRoutes.includes(route))return reply({},404)
        if(req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='application/json')return reply({},403)
        if(Number(req.headers.get('Content-Length'))>20000)return reply({},413)
        const headers=new Headers(req.headers)
        headers.set('X-Admin-Rate',toHex(await hash(req.headers.get('CF-Connecting-IP')||'local')))
        return env.CONTENT.getByName('private-admin-auth').fetch(new Request(req,{headers}))
      }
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
        if(!['GET /api/inquiries/mail','POST /api/inquiries/mail','GET /api/inquiries/summary','POST /api/inquiries/search','POST /api/inquiries/stage','GET /api/draft','POST /api/draft','POST /api/publish'].includes(route))return reply({},404)
        const verified=await env.CONTENT.getByName('private-admin-auth').fetch(new Request(new URL('/api/admin/verify',u),{headers:{Authorization:req.headers.get('Authorization')||''}}))
        if(!verified.ok)return reply({},verified.status)
        if(req.method==='POST' && (req.headers.get('Origin')!==u.origin ||
          req.headers.get('Content-Type')!=='application/json'))return reply({},403)
        if(Number(req.headers.get('Content-Length'))>limit)return reply({},413)
      }
      return env.CONTENT.getByName(p.startsWith('/api/inquiries')?'private-inquiries':'daisyco').fetch(req)
    }
    if(p.startsWith('/video/'))return playFilm(req,env,p)
    const product=Object.hasOwn(productPages,p)?productPages[p]:null
    const post=Object.hasOwn(blogPages,p)?blogPages[p]:null
    const page=product?[product[1],'chi-tiet-san-pham']:post?[post[1],'blog']:Object.hasOwn(pages,p)?pages[p]:null
    if(!page && !/^\/slide-\d{3}\.webp$/.test(p)&&!/^\/blog-(?:do-am|bao-bi|on-dinh|oem-odm|chi-phi|duyet-mau)\.webp$/.test(p)&&!/^\/service-(?:rd|cong-thuc|logo-nhan|bao-bi|mau-thu|dong-goi)\.webp$/.test(p)&&!/^\/daisyco-(?:serif|sans|editorial)-(?:regular|bold|italic|bold-italic)\.woff2$/.test(p)&&!['/','/admin','/admin/','/index.html','/script.js','/editor.js','/styles.css','/legal-2656.pdf','/legal-2656-page-1.jpg','/legal-2656-page-2.jpg'].includes(p))
      return new Response('Not found',{status:404})
    if(p==='/admin/') return Response.redirect(new URL('/admin',u).href,302)
    if(page||p.startsWith('/admin'))u.pathname='/'
    const res=await env.ASSETS.fetch(new Request(u,req))
    if(!res.headers.get("Content-Type")?.includes("text/html"))return secure(res)
    const html=new HTMLRewriter().on('body',{element(el){
      el.append('<script src="/editor.js?v=vi-fonts-20261222"></script>',{html:true})
    }})
    if(p==='/admin')html.on('head',{element(el){el.append('<meta name="robots" content="noindex,nofollow">',{html:true})}})
    if(page){
      const [title,...ids]=page
      const desc=product?product[3]:post?post[3]:(descriptions[p]||title+' tại DAISYCO – Nhà máy gia công mỹ phẩm tại lô số 5/2, Cụm công nghiệp Nội Hoàng, Bắc Ninh.')
      const thumb=product?product[2]:post?post[2]:'slide-541.webp'
      const entity=p==='/'?{'@context':'https://schema.org','@type':'Organization',name:'DAISYCO',url:siteOrigin,description:desc}:post?{'@context':'https://schema.org','@type':'BlogPosting',headline:title,description:desc,image:siteOrigin+'/'+thumb,mainEntityOfPage:siteOrigin+p,publisher:{'@type':'Organization',name:'DAISYCO'}}:{'@context':'https://schema.org','@type':'WebPage',name:title,description:desc,url:siteOrigin+p}
      const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      html.on('head',{element(el){el.append('<meta property="og:type" content="'+(post?'article':'website')+'"><meta property="og:title" content="'+esc(title+' | DAISYCO')+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+siteOrigin+p+'"><meta property="og:image" content="'+siteOrigin+'/'+thumb+'"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">'+JSON.stringify(entity).replaceAll('<','\\u003c')+'</script>',{html:true})}})
      html.on('img[src^="slide-"]',{element(el){el.setAttribute('src','/'+el.getAttribute('src'))}})
      html.on('main > section:not(#trang-chu) img',{element(el){if(!el.hasAttribute('loading'))el.setAttribute('loading','lazy');el.setAttribute('decoding','async')}})
      if(p!=='/')html.on('main',{element(el){el.prepend('<div class="pageIntro"><nav aria-label="Đường dẫn"><a href="/">Trang chủ</a> / '+(product?'<a href="/san-pham">Sản phẩm</a> / ':post?'<a href="/blog">Blog</a> / ':'')+esc(title)+'</nav><h1>'+esc(title)+'</h1></div>',{html:true})}})
      if(product){
        html.on('#chi-tiet-san-pham > .kalHead',{element(el){el.remove()}})
        html.on('.productDetail',{element(el){if(el.getAttribute('data-product')!==product[0])el.remove();else el.setAttribute('open','')}})
        html.on('.productDetail > summary',{element(el){el.setAttribute('hidden','')}})
      }
      if(post){
        html.on('#blog > .blog-inner',{element(el){el.remove()}})
        html.on('#blog .dcPost',{element(el){if(el.getAttribute('id')!==post[0])el.remove();else el.setAttribute('open','')}})
      }else if(p==='/blog'){
        html.on('#blog .dcPost',{element(el){const id=el.getAttribute('id');if(Object.hasOwn(blogPages,'/blog/'+id))el.after('<a class="articleLink" href="/blog/'+id+'">Đọc bài viết riêng →</a>',{html:true})}})
      }
      if(p==='/san-pham'){
        html.on('#mau-thiet-ke',{element(el){el.append('<div class="productDirectory"><h2>Khám phá theo mẫu sản phẩm</h2><div>'+Object.entries(productPages).map(([url,item])=>'<a href="'+url+'"><img loading="lazy" src="/'+item[2]+'" alt=""><span>'+esc(item[1])+'</span><small>Chi tiết →</small></a>').join('')+'</div></div>',{html:true})}})
      }
      if(p==='/'){
        html.on('#ben-trong-nha-may',{element(el){el.append('<div class="homeMore"><a class="btn btn-dark" href="/may-moc">Xem trang máy móc</a><a class="btn btn-dark" href="/quy-trinh">Xem quy trình 12 bước</a><a class="btn btn-dark" href="/tham-quan">Xem album và video tham quan</a></div>',{html:true})}})
      }
      html.on('head',{element(el){el.append('<link rel="canonical" href="'+siteOrigin+p+'">',{html:true})}})
      html.on('title',{element(el){el.setInnerContent(title+' | DAISYCO')}})
      html.on('meta[name="description"]',{element(el){el.setAttribute('content',desc)}})
      html.on('main > section, main > aside',{element(el){
        const id=el.getAttribute('id')
        number=ids.filter(x=>x!=='trang-chu').indexOf(id)+1
        if(ids.includes(id))return
        // The quick-contact dock reads published phone and email from this block.
        if(id==='lien-he')el.setAttribute('style','display:none')
        else el.remove()
      }})
      let number=0
      html.on('.section-index',{element(el){
        if(ids.length===1)el.remove()
        else el.setInnerContent(String(number).padStart(2,'0')+' / ')
      }})
      html.on('a[href^="#"]',{element(el){
        const hash=el.getAttribute('href'), id=hash.slice(1)
        if(p==='/' && id==='oem-odm' && el.hasAttribute('data-home-services')){el.setAttribute('href','#dich-vu-gia-cong');return}
        const route=routes[id]
        if(!route||ids.includes(id))return
        el.setAttribute('href',route+(pages[route][1]===id?'':hash))
      }})
      if(p==='/'){
        html.on('#dich-vu-gia-cong',{element(el){
          el.append('<a class="under-link" href="/gia-cong">Tìm hiểu gia công OEM/ODM →</a>',{html:true})
        }})
        html.on('#san-pham',{element(el){
          el.append('<a class="under-link" href="/san-pham">Xem toàn bộ danh mục và chi tiết sản phẩm →</a>',{html:true})
        }})
      }
    }
    return html.transform(secure(res))
  }
}
function secure(res){
  const r=new Response(res.body,res)
  r.headers.set('X-Frame-Options','DENY')
  r.headers.set('X-Content-Type-Options','nosniff')
  r.headers.set('Content-Security-Policy',"script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'self'")
  return r
}


const filmBytes={"event": 77583041, "home": 27341000, "machines-hd": 10263994, "machines": 42720544, "event-hd": 21419089, "tour-hd": 15581886, "tour": 56936595, "home-hd": 7491178}

// Serve the original MP4 in bounded reads, including seeking and Safari's range probes.
async function playFilm(req,env,path){
  const key=path.match(/^\/video\/([a-z-]+)\.mp4$/)?.[1]
  if(!Object.hasOwn(filmBytes,key))return new Response(null,{status:404})
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405})
  const total=filmBytes[key], size=3000000
  const range=req.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/)
  let first=0,last=total-1
  if(range){
    first=range[1]?Number(range[1]):Math.max(0,total-Number(range[2]))
    if(range[1]&&range[2])last=Math.min(last,Number(range[2]))
    if(first>last)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}})
  }
  const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'public, max-age=86400','Content-Length':String(last-first+1)}
  if(range)headers['Content-Range']='bytes '+first+'-'+last+'/'+total
  const init={status:range?206:200,headers}
  if(req.method==='HEAD')return new Response(null,init)
  const stream=new FixedLengthStream(last-first+1)
  const writer=stream.writable.getWriter()
  async function pump(){
    for(let i=Math.floor(first/size);i<=Math.floor(last/size);i++){
      const url=new URL('/films/'+key+'-'+String(i).padStart(2,'0'),req.url)
      const part=await env.ASSETS.fetch(url.href)
      if(!part.ok)throw Error('Missing film segment '+i)
      const bytes=new Uint8Array(await part.arrayBuffer())
      await writer.write(bytes.subarray(Math.max(0,first-i*size),last+1-i*size))
    }
    await writer.close()
  }
  pump().catch(err=>writer.abort(err)).catch(()=>{})
  return new Response(stream.readable,init)
}

const pages={
  '/':['Nhà máy gia công mỹ phẩm tại Bắc Ninh','trang-chu','nha-may','phap-ly','vi-sao-chon-daisyco','dich-vu-gia-cong','san-pham','mau-thiet-ke','ben-trong-nha-may','cam-ket','lien-he'],
  '/gioi-thieu':['Về DAISYCO và đội ngũ nghiên cứu','ve-chung-toi','chuyen-gia'],
  '/gia-cong':['Dịch vụ gia công mỹ phẩm OEM/ODM','oem-odm','dich-vu-gia-cong'],
  '/san-pham':['Sản phẩm và mẫu thiết kế','san-pham','mau-thiet-ke'],
  '/may-moc':['Máy móc và công nghệ sản xuất mỹ phẩm','ben-trong-nha-may'],
  '/quy-trinh':['Quy trình gia công mỹ phẩm 12 bước','cong-nghe'],
  '/tham-quan':['Tham quan nhà máy DAISYCO','tham-quan'],
  '/phan-phoi':['Hợp tác phân phối','nha-phan-phoi','lien-he'],
  '/kien-thuc':['Kiến thức mỹ phẩm','kien-thuc'],
  '/blog':['Blog mỹ phẩm','blog'],
  '/hoi-dap':['Câu hỏi thường gặp','hoi-dap'],
  '/lien-he':['Liên hệ nhà máy','lien-he']
}
const routes=Object.fromEntries(Object.entries(pages).flatMap(([path,items])=>items.slice(1).map(id=>[id,path])))

const productPages={
  "/san-pham/serum-kalise": [
    "serum-kalise",
    "Serum Kalise",
    "slide-623.webp",
    "Mẫu serum Kalise 100 g, định hướng phát triển dòng tinh chất chăm sóc da với nhận diện đồng bộ."
  ],
  "/san-pham/kem-duong-kalise": [
    "kem-duong-kalise",
    "Kem dưỡng Kalise",
    "slide-621.webp",
    "Mẫu kem dưỡng thuộc bộ nhận diện Kalise, định hướng chăm sóc da hằng ngày."
  ],
  "/san-pham/nuoc-tay-trang-kalise": [
    "nuoc-tay-trang-kalise",
    "Nước tẩy trang Kalise",
    "slide-620.webp",
    "Mẫu nước tẩy trang với thiết kế bao bì đồng bộ, hướng tới dòng làm sạch của thương hiệu."
  ],
  "/san-pham/toner-duong-da": [
    "toner-duong-da",
    "Toner dưỡng da",
    "slide-702.webp",
    "Mẫu toner định hướng cân bằng và cấp ẩm nhẹ sau bước làm sạch."
  ],
  "/san-pham/kem-duong-nhan-sam": [
    "kem-duong-nhan-sam",
    "Kem dưỡng nhân sâm",
    "slide-707.webp",
    "Ý tưởng kem dưỡng lấy cảm hứng từ nhân sâm; công thức và thành phần được thống nhất khi phát triển mẫu."
  ],
  "/san-pham/sua-rua-mat": [
    "sua-rua-mat",
    "Sữa rửa mặt",
    "slide-710.webp",
    "Mẫu sản phẩm làm sạch da với định hướng kết cấu và cảm giác sử dụng theo nhu cầu."
  ],
  "/san-pham/serum-vitamin-b5": [
    "serum-vitamin-b5",
    "Serum Vitamin B5",
    "slide-715.webp",
    "Định hướng cấp ẩm, làm dịu và chăm sóc hàng rào bảo vệ da. Công thức, nồng độ và trải nghiệm sử dụng cần được chốt qua mẫu thử."
  ],
  "/san-pham/serum-vitamin-c": [
    "serum-vitamin-c",
    "Serum Vitamin C",
    "slide-716.webp",
    "Định hướng chăm sóc da xỉn màu và hỗ trợ làm sáng, đều màu da. Dạng vitamin C và nồng độ được xác định khi phát triển công thức."
  ],
  "/san-pham/kem-chong-nang": [
    "kem-chong-nang",
    "Kem chống nắng",
    "slide-723.webp",
    "Mẫu định hướng dòng chống nắng. Chỉ số bảo vệ và nội dung công dụng cần được xác định từ kết quả đánh giá thành phẩm."
  ],
  "/san-pham/xit-chong-nang": [
    "xit-chong-nang",
    "Xịt chống nắng",
    "slide-726.webp",
    "Mẫu định hướng sản phẩm chống nắng dạng xịt; cần phát triển công thức phù hợp bao bì và đánh giá thành phẩm."
  ],
  "/san-pham/chai-voi-nhan": [
    "chai-voi-nhan",
    "Chai vòi nhấn",
    "slide-731.webp",
    "Ý tưởng bao bì chai vòi nhấn dành cho dòng chăm sóc cá nhân; có thể điều chỉnh nhãn và quy cách."
  ],
  "/san-pham/bo-chai-voi-xit": [
    "bo-chai-voi-xit",
    "Bộ chai vòi xịt",
    "slide-732.webp",
    "Mẫu nhận diện đồng bộ cho hai kích thước chai với thiết kế lấy cảm hứng từ thực vật."
  ],
  "/san-pham/kem-duong-mya": [
    "kem-duong-mya",
    "Kem dưỡng da Mya",
    "slide-737.webp",
    "Mya Nourishing Cream định hướng dưỡng ẩm và làm mềm da, dùng ở bước dưỡng."
  ],
  "/san-pham/toner-mya": [
    "toner-mya",
    "Toner Mya",
    "slide-738.webp",
    "Mya Skin Toner định hướng cấp ẩm nhẹ sau bước làm sạch."
  ],
  "/san-pham/sua-duong-mya": [
    "sua-duong-mya",
    "Sữa dưỡng da Mya",
    "slide-739.webp",
    "Mya Emulsion định hướng dưỡng ẩm với kết cấu nhẹ hơn kem dưỡng."
  ]
}
const blogPages={
  "/blog/do-am-va-hang-rao-da": [
    "do-am-va-hang-rao-da",
    "Da ẩm hơn có đồng nghĩa với hàng rào da khỏe hơn?",
    "blog-do-am.webp",
    "Phân biệt phép đo độ ẩm và tốc độ mất nước qua da."
  ],
  "/blog/chon-bao-bi-serum-kem": [
    "chon-bao-bi-serum-kem",
    "Chọn bao bì cho serum và kem dưỡng",
    "blog-bao-bi.webp",
    "Những điều cần kiểm tra khi lựa chọn vòi, chai và hũ."
  ],
  "/blog/danh-gia-do-on-dinh": [
    "danh-gia-do-on-dinh",
    "Từ mẫu kem được yêu thích đến quyết định sản xuất",
    "blog-on-dinh.webp",
    "Cách theo dõi độ ổn định và các tiêu chí duyệt mẫu."
  ],
  "/blog/chon-oem-hay-odm": [
    "chon-oem-hay-odm",
    "Chọn OEM hay ODM khi bắt đầu thương hiệu mỹ phẩm?",
    "blog-oem-odm.webp",
    "So sánh cách bắt đầu khi đã có công thức và khi mới có ý tưởng."
  ],
  "/blog/chi-phi-gia-cong-my-pham": [
    "chi-phi-gia-cong-my-pham",
    "Chi phí gia công mỹ phẩm gồm những khoản nào?",
    "blog-chi-phi.webp",
    "Lập ngân sách từ mẫu thử đến thành phẩm, tránh bỏ sót chi phí ngoài đơn giá."
  ],
  "/blog/checklist-duyet-mau-my-pham": [
    "checklist-duyet-mau-my-pham",
    "Checklist duyệt mẫu mỹ phẩm trước khi sản xuất",
    "blog-duyet-mau.webp",
    "Những câu hỏi giúp thương hiệu duyệt mẫu nhất quán và tránh thay đổi sát ngày ra mắt."
  ]
}
const descriptions={"/":"DAISYCO – Nhà máy gia công mỹ phẩm OEM/ODM tại Bắc Ninh, phát triển công thức, thiết kế bao bì, sản xuất mẫu và hoàn thiện sản phẩm cho thương hiệu riêng.","/gia-cong":"Dịch vụ gia công mỹ phẩm OEM/ODM: nghiên cứu công thức, tư vấn thành phần, làm mẫu, thiết kế bao bì và hoàn thiện sản phẩm.","/san-pham":"Khám phá mẫu serum Vitamin B5, Vitamin C, Kalise, Mya, kem dưỡng, toner, sữa rửa mặt và bao bì mỹ phẩm tại DAISYCO.","/blog":"Blog DAISYCO: kiến thức phát triển thương hiệu mỹ phẩm, OEM/ODM, chi phí gia công, duyệt mẫu, bao bì và đánh giá thành phẩm.","/kien-thuc":"Kiến thức về thành phần, chăm sóc da và đánh giá mỹ phẩm dành cho thương hiệu đang phát triển sản phẩm."}
