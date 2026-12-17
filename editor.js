;(async()=>{
  const admin=location.pathname==='/admin'
  let token='', data, dirty=false
  async function api(path,body){
    const r=await fetch('/api/'+path,{
      method:body?'POST':'GET',cache:'no-store',body:body&&JSON.stringify(body),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}
    })
    if(!r.ok)throw Error(({401:'Mật khẩu không đúng.',503:'Chưa cấu hình ADMIN_PASSWORD trên Cloudflare.',
      409:'Bản nháp đã thay đổi ở cửa sổ khác. Sao chép nội dung trước khi tải lại.',
      413:'Tổng dữ liệu vượt 6 MB. Hãy dùng ảnh nhỏ hơn.',400:'Kiểm tra độ dài nội dung.'})[r.status]||'Không kết nối được máy chủ.')
    return r.json()
  }
  const style=document.createElement('style')
  style.textContent=`
    .with-photo{background-position:center!important;background-size:cover!important}
    .with-photo.product-visual:before,.with-photo.product-visual:after,.with-photo.product-visual span{display:none}
    .cmsDialog,.cmsBar,.cmsAction{font:14px/1.5 system-ui;color:#153c31;background:#fff}
    .cmsDialog{position:fixed;inset:0;margin:auto;width:min(420px,94vw);padding:26px;border:none;border-radius:18px;box-shadow:0 20px 80px #092d2833}
    .cmsDialog::backdrop{background:#102e29aa;backdrop-filter:blur(5px)}
    .cmsDialog form{display:grid;gap:14px}
    .cmsDialog strong{font-size:21px}
    .cmsDialog input,.cmsDialog textarea{font:inherit;width:100%;padding:12px;border-radius:8px;border:1px solid #adc1b7}
    .cmsDialog textarea{min-height:120px}
    .cmsBar{position:fixed;bottom:0;left:0;right:0;z-index:200;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:6px;padding:10px;box-shadow:0 -4px 25px #102e2926}
    .cmsBar button,.cmsDialog button,.cmsAction{font:600 13px system-ui;cursor:pointer;border:none;background:#e6efe9;color:#164333;border-radius:9px;padding:10px 12px}
    .cmsBar .primary,.cmsDialog .primary{background:#184b38;color:white}
    .cmsAction{position:absolute;z-index:10;right:10px;top:10px;box-shadow:0 2px 12px #0002}
    .cmsEdit:hover,.cmsEdit:focus{outline:2px dashed #bf9238;cursor:text}
    .cmsBar output{max-width:320px;font-size:13px}
    .cmsDialog output{color:#9c3421}
    .product-card{overflow-wrap:anywhere}
  `
  document.head.append(style)
  function dialog(title,fields,ok,apply,login=false){
    const box=document.createElement('dialog')
    box.className='cmsDialog'
    box.innerHTML='<form><strong></strong><section></section><output role="alert"></output><div><button type="button">Hủy</button> <button class="primary"></button></div></form>'
    box.querySelector('strong').textContent=title
    box.querySelector('.primary').textContent=ok
    const inputs=fields.map(([label,value,max,type])=>{
      const wrap=document.createElement('label'),f=document.createElement(type==='area'?'textarea':'input')
      if(type!=='area')f.type=type||'text'
      f.value=value;f.maxLength=max;f.required=true
      wrap.append(label,f);box.querySelector('section').append(wrap);return f
    })
    box.querySelector('button').onclick=()=>login?location.replace('/'):box.close()
    box.oncancel=e=>{if(login)e.preventDefault()}
    box.onclose=()=>box.remove()
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault()
      const b=box.querySelector('.primary');b.disabled=true
      try{
        if(inputs.some(f=>!f.value.trim()))throw Error('Vui lòng nhập đầy đủ.')
        await apply(...inputs.map(f=>f.value));box.close()
      }catch(err){box.querySelector('output').textContent=err.message;b.disabled=false}
    }
    document.body.append(box);box.showModal()
  }
  if(admin){
    await new Promise(resolve=>dialog('DAISYCO · Quản trị',[['Mật khẩu','',512,'password']],'Đăng nhập',async password=>{
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password))
      token=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
      data=await api('draft');resolve()
    },true))
  }else{
    try{data=await api('live')}catch{return}
  }
  const bar=document.createElement('div')
  bar.className='cmsBar'
  bar.innerHTML='<output role="status">Bấm vào chữ để sửa hoặc chọn Thay ảnh.</output><button>+ Sản phẩm</button><button>Lưu nháp</button><button class="primary">Xuất bản</button><button>Đăng xuất</button>'
  const status=bar.querySelector('output')
  function change(){dirty=true;status.textContent='Có thay đổi chưa lưu'}
  function editable(el,update){
    if(!admin)return
    el.classList.add('cmsEdit');el.tabIndex=0
    el.onclick=e=>{e.preventDefault();e.stopPropagation();update()}
    el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el.click()}}
  }
  const defaults=new Map([
    ['Vui lòng cập nhật số hotline chính thức','0822122153'],
    ['info@daisyco.vn','nhamaysanxuatmypham@daisycogroup.com']
  ])
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  const nodes=[]
  while(walk.nextNode()){
    const n=walk.currentNode
    if(n.textContent.trim()&&!n.parentElement.closest('script,style,button,textarea,select,#year,#formStatus,.process-icon'))nodes.push(n)
  }
  // Anchor overrides to the source text so inserting a section can't shift all edits.
  const seen=new Map()
  nodes.forEach(n=>{
    const original=n.data.trim()
    const scope=n.parentElement.closest('[id],header,footer,main') 
    const source=(scope?.id||scope?.tagName||'')+'|'+original
    let hash=2166136261
    for(const c of source)hash=Math.imul(hash^c.codePointAt(0),16777619)
    const occurrence=seen.get(source)||0
    seen.set(source,occurrence+1)
    const key='t'+(hash>>>0)+'_'+occurrence
    if(!admin){if(data.text[key]||defaults.has(original))n.data=n.data.replace(original,()=>data.text[key]||defaults.get(original));return}
    const span=document.createElement('cms-text')
    span.dataset.key=key
    span.textContent=data.text[key]||defaults.get(original)||original
    n.replaceWith(n.data.match(/^\s*/)[0],span,n.data.match(/\s*$/)[0])
    editable(span,()=>dialog('Chỉnh sửa nội dung',[['Văn bản',span.textContent,5000,'area']],'Áp dụng',value=>{
      span.textContent=data.text[key]=value.trim();change()
    }))
  })
  function picture(el,key){
    const set=()=>{
      if(!data.photos[key])return
      el.classList.add('with-photo')
      el.style.backgroundImage=(el.matches('.hero')?'linear-gradient(90deg,#102d27dc,transparent),':'')+'url("'+data.photos[key]+'")'
    }
    set()
    if(!admin)return
    if(getComputedStyle(el).position==='static')el.style.position='relative'
    const b=document.createElement('button'),file=document.createElement('input')
    b.className='cmsAction';b.textContent='Thay ảnh';el.append(b)
    file.type='file';file.accept='image/png,image/jpeg,image/webp'
    b.onclick=()=>file.click()
    file.onchange=async()=>{
      try{
        const f=file.files[0]
        if(!f)return
        if(f.size>12000000)throw Error('Chọn ảnh dưới 12 MB.')
        const img=await createImageBitmap(f), c=document.createElement('canvas')
        const scale=Math.min(1,(key==='p0'?1600:960)/Math.max(img.width,img.height))
        c.width=Math.max(1,img.width*scale);c.height=Math.max(1,img.height*scale)
        const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close()
        const photos={...data.photos,[key]:c.toDataURL('image/jpeg',.8)}
        if(new Blob([JSON.stringify({...data,photos})]).size>5900000)throw Error('Tổng dữ liệu gần 6 MB. Chọn ảnh nhỏ hơn.')
        data.photos=photos;set();change()
      }catch(e){alert(e.message)}
    }
  }
  document.querySelectorAll('.hero,.image-panel,.equipment-photo,.product-visual,.knowledge-art').forEach((el,i)=>picture(el,'p'+i))
  const grid=document.querySelector('.product-grid')
  function product(item,i){
    const card=document.createElement('article')
    card.className='product-card'
    card.innerHTML='<div class="product-visual product-a"></div><h3></h3><p></p>'
    grid.append(card);picture(card.firstElementChild,'item'+i)
    for(const [field,tag,max] of [['name','h3',120],['desc','p',600]]){
      const el=card.querySelector(tag);el.textContent=item[field]
      editable(el,()=>dialog('Sửa sản phẩm',[[field==='name'?'Tên':'Mô tả',item[field],max,'area']],'Áp dụng',v=>{
        item[field]=el.textContent=v.trim();change()
      }))
    }
    return card
  }
  data.items.forEach(product)
  // Keep contact details in the existing draft and publish workflow.
  const [,emailBox,phoneBox]=document.querySelectorAll('.contact-detail b')
  const phone=s=>s.replace(/[\s().-]/g,'')
  const tel=s=>/^\+?[0-9]{8,15}$/.test(phone(s))?'tel:'+phone(s):''
  const mail=s=>/^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(s)?'mailto:'+s:''
  function social(s,domain){
    if(domain==='zalo.me'&&tel(s))return 'https://zalo.me/'+phone(s).replace(/^\+84/,'0')
    try{
      const u=new URL(s.includes('://')?s:'https://'+s)
      if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
         [domain,'www.'+domain,'m.'+domain].includes(u.hostname)&&u.pathname.length>1)return u.href
    }catch{}
    return ''
  }
  const socialDefaults={zalo:'0822122153',facebook:'https://www.facebook.com/profile.php?id=61594451340722&locale=vi_VN'}
  const channels=[
    ['Zalo','#0068eb','zalo','Số Zalo hoặc đường dẫn zalo.me',s=>social(s,'zalo.me'),'<b>Zalo</b>'],
    ['Facebook','#1263da','facebook','Đường dẫn facebook.com của công ty',s=>social(s,'facebook.com'),'<path fill="currentColor" d="M14 23V13h3.4l.6-4H14V6.6C14 5.4 14.4 5 16 5h2V1.4c-.7-.2-2-.4-3.2-.4C11.5 1 9.6 3 9.6 6.3V9H6v4h3.6v10Z"/>'],
    ['Gọi điện','#187652','hotline','Số điện thoại',tel,'<path fill="currentColor" d="M6 2H3a1 1 0 0 0-1 1c0 10.5 8.5 19 19 19a1 1 0 0 0 1-1v-4l-6-2-2 2a18 18 0 0 1-7-7l2-2-2-6Z"/>',phoneBox],
    ['Email','#173f32','email','Email liên hệ',mail,'<g fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></g>',emailBox]
  ]
  const dock=document.createElement('aside')
  dock.id='quickContact'
  dock.setAttribute('aria-label','Liên hệ nhanh')
  style.textContent+=`
    #quickContact{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(var(--bar,0px) + 18px + env(safe-area-inset-bottom));z-index:40;display:flex;flex-direction:column;align-items:end;gap:9px;max-height:calc(100dvh - var(--bar,0px) - 36px)}
    #quickContact a,#quickContact button{position:relative;display:grid;place-items:center;width:46px;height:46px;flex:none;background:var(--tone,#173f32);color:white;border:2px solid white;border-radius:50%;box-shadow:0 4px 14px #102e2933;cursor:pointer;text-decoration:none;font:600 14px Arial;padding:0;transition:transform .18s}
    #quickContact svg{width:23px;height:23px}
    #quickContact :focus-visible{outline:3px solid #bb9044;outline-offset:2px}
    #quickContact a:is(:hover,:focus-visible){transform:translateX(-3px)}
    #quickContact a:is(:hover,:focus-visible)::after{content:attr(aria-label);position:absolute;right:54px;background:#102e25;color:white;padding:8px 11px;border-radius:8px;white-space:nowrap;font:13px system-ui}
    #quickContact button{display:none}
    @media(max-width:700px),(max-height:540px){
      #quickContact button{display:grid}
      #quickContact:not(.open) a{display:none}
      #quickContact.open{overflow-y:auto;overflow-x:hidden;padding:5px}
      #quickContact.open a::after{display:none}
      #quickContact.open a:hover{transform:none}
    }
    @media(prefers-reduced-motion:reduce){#quickContact a{transition:none}}
  `
  const toggle=document.createElement('button')
  toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 18 2 22V6q0-3 3-3h14q3 0 3 3v9q0 3-3 3Z M6 9h12M6 13h8"/></svg>'
  const icon=toggle.innerHTML
  function expand(open){
    dock.classList.toggle('open',open)
    toggle.setAttribute('aria-expanded',String(open))
    toggle.setAttribute('aria-label',open?'Thu gọn':'Liên hệ nhanh')
    toggle.innerHTML=open?'✕':icon
  }
  toggle.onclick=()=>expand(!dock.classList.contains('open'))
  expand(false)
  document.addEventListener('pointerdown',e=>{if(!dock.contains(e.target)&&dock.classList.contains('open'))expand(false)})
  dock.onkeydown=e=>{if(e.key==='Escape'){expand(false);toggle.focus()}}
  for(const [name,color,key,label,link,art,box] of channels){
    const a=document.createElement('a')
    a.style.setProperty('--tone',color)
    a.innerHTML=art.startsWith('<b>')?art:'<svg aria-hidden="true" viewBox="0 0 24 24">'+art+'</svg>'
    const value=()=>box?box.textContent.trim():data.text[key]||socialDefaults[key]||''
    function refresh(){
      const dest=link(value())
      a.href=dest||'#lien-he'
      a.setAttribute('aria-label',admin?'Sửa '+name:dest?name:name+' · Xem thông tin liên hệ')
      if(dest.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}
    }
    refresh()
    if(box)new MutationObserver(refresh).observe(box,{subtree:true,childList:true,characterData:true})
    a.onclick=e=>{
      expand(false)
      if(!admin)return
      e.preventDefault()
      dialog('Cài đặt '+name,[[label,link(value())?value():'',500]],'Áp dụng',v=>{
        if(!link(v.trim()))throw Error('Vui lòng kiểm tra lại '+label.toLowerCase()+'.')
        if(box){
          const span=box.querySelector('cms-text')
          data.text[span.dataset.key]=span.textContent=v.trim()
        }else data.text[key]=v.trim()
        refresh();change()
      })
    }
    dock.append(a)
  }
  dock.append(toggle);document.body.append(dock)
  if(admin)new ResizeObserver(()=>dock.style.setProperty('--bar',bar.offsetHeight+'px')).observe(bar)

  if(!admin)return
  document.body.append(bar);document.body.style.paddingBottom='155px'
  window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
  const [add,save,publish,exit]=bar.querySelectorAll('button')
  const inbox=document.createElement('button')
  inbox.textContent='Thông tin đặt hàng'
  bar.insertBefore(inbox,add)
  style.textContent+=`
    .cmsDialog.orders{width:min(820px,96vw);max-height:90dvh;padding:0;background:#f6f7f3}
    .orders .tools{position:sticky;top:0;padding:16px;background:white;border-bottom:1px solid #dae2dc}
    .orders .row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .orders form.row{margin:12px 0}
    .orders input{flex:1;min-width:110px;padding:9px}
    .orders article{background:white;margin:14px;border-radius:12px;padding:16px;overflow-wrap:anywhere;border:1px solid #dde6de}
    .orders article h3{font:600 17px system-ui;margin:8px 0;color:#163e31}
    .orders select{font:inherit;color:#144736;background:#e3efe7;border:0;border-radius:8px;padding:8px}
    .orders article a{color:#175d49;text-decoration:underline;margin-right:14px}
    .orders article p{white-space:pre-wrap;font:14px/1.55 system-ui;margin:8px 0}
    .orders button:disabled{opacity:.45}
    .orders .pages{padding:12px 16px}
  `
  const notice=document.createElement('button')
  notice.hidden=true
  notice.setAttribute('aria-live','polite')
  style.textContent+=`
    .cmsBar button[data-new="yes"]{background:#ffe4a8;color:#4c3200}
    .cmsBar .newInquiry,.orders .newInquiry{background:#164333;color:white;border:0;border-radius:8px;padding:9px 12px;cursor:pointer}
    .orders .mailState{margin-top:12px;color:#535e56;font:13px system-ui}
  `
  notice.className='newInquiry'
  bar.prepend(notice)
  let latest=null,checking=false,openList=null
  async function checkInbox(){
    if(document.hidden||checking||!token)return
    checking=true
    try{
      const summary=await api('inquiries/summary')
      inbox.textContent='Thông tin đặt hàng ('+summary.fresh+' mới)'
      inbox.dataset.new=summary.fresh?'yes':'no'
      if(latest!==null&&summary.latest>latest){
        notice.textContent='Có yêu cầu mới · Xem ngay'
        notice.hidden=false
      }
      latest=summary.latest
    }catch{inbox.textContent='Thông tin đặt hàng · Mất kết nối'}
    finally{checking=false}
  }
  checkInbox()
  const polling=setInterval(checkInbox,30000)
  document.addEventListener('visibilitychange',checkInbox)
  notice.onclick=()=>{notice.hidden=true;if(openList)openList();else inbox.click()}
  inbox.onclick=()=>{
    notice.hidden=true
    const box=document.createElement('dialog')
    box.className='cmsDialog orders'
    box.setAttribute('aria-label','Thông tin đặt hàng')
    box.innerHTML=`<div class="tools">
      <div class="row"><strong>Thông tin đặt hàng</strong><button type="button">Đóng</button></div>
      <form class="row"><input type="search" aria-label="Tìm khách hàng" maxlength="100" placeholder="Tên, điện thoại, email"><button class="primary">Tìm</button><button type="button">Làm mới</button></form>
      <div role="status"></div></div><div class="list"></div>
      <div class="row pages"><button>Trang trước</button><span></span><button>Trang sau</button></div>`
    document.body.append(box)
    box.onclose=()=>{openList=null;bar.prepend(notice);box.remove()}
    const [close,search,reload,prev,next]=box.querySelectorAll('button')
    const input=box.querySelector('input'), info=box.querySelector('[role=status]'),list=box.querySelector('.list')
    let page=0,query='',seq=0
    close.onclick=()=>box.close()
    const mailInfo=document.createElement('div')
    box.querySelector('.tools').append(mailInfo,notice)
    function card(row,configured){
      const el=document.createElement('article')
      el.innerHTML=`<div class="row"><time></time><select aria-label="Trạng thái yêu cầu">
        <option>Mới</option><option>Đã liên hệ</option><option>Đã xử lý</option></select></div>
        <h3></h3><a></a><a></a><p></p><p></p><output role="alert"></output>`
      el.querySelector('time').textContent='#'+row.id+' · '+new Date(row.created).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})
      el.querySelector('h3').textContent=row.name
      const [call,email]=el.querySelectorAll('a')
      call.href=tel(row.phone);call.textContent=row.phone
      if(row.email){email.textContent=row.email;if(mail(row.email))email.href=mail(row.email)}
      const [topic,body]=el.querySelectorAll('p')
      topic.textContent='Nhu cầu · '+row.interest
      body.textContent=row.message||'Không có lời nhắn'
      const select=el.querySelector('select')
      select.selectedIndex=row.stage
      select.onchange=async()=>{
        const stage=select.selectedIndex
        select.disabled=true
        try{
          await api('inquiries/stage',{id:row.id,stage})
          row.stage=stage;checkInbox()
          if(box.open)await refresh(false)
        }catch{
          select.selectedIndex=row.stage
          el.querySelector('output').textContent='Chưa lưu được trạng thái. Hãy thử lại.'
        }finally{select.disabled=false}
      }
      const delivery=document.createElement('div')
      delivery.className='mailState'
      delivery.textContent=row.mail===1?'Email · Dịch vụ đã tiếp nhận':row.mail===2?'Email · Gửi lỗi':
        row.mail===null?'Email · Không có thông báo':configured?'Email · Đang chờ gửi':'Email · Chờ cấu hình'
      if(row.mail===2&&configured){
        const retry=document.createElement('button')
        retry.textContent='Gửi lại thông báo'
        retry.onclick=async()=>{
          retry.disabled=true
          try{await api('inquiries/retry',{id:row.id});await refresh(false)}
          catch{retry.disabled=false;el.querySelector('output').textContent='Chưa gửi lại được.'}
        }
        delivery.append(' ',retry)
      }
      el.append(delivery)
      return el
    }
    async function refresh(scroll=true){
      const current=++seq
      info.textContent='Đang tải yêu cầu…'
      prev.disabled=next.disabled=true
      try{
        const res=await api('inquiries/search',{page,q:query})
        if(seq!==current||!box.open)return
        info.textContent=res.total?res.total+' yêu cầu tư vấn · '+res.fresh+' mới · Giờ Việt Nam':'Không có yêu cầu phù hợp.'
        mailInfo.textContent=res.configured?'':'Chưa cấu hình RESEND_API_KEY. Yêu cầu vẫn được lưu.'
        list.replaceChildren(...res.rows.map(row=>card(row,res.configured)))
        prev.disabled=!page;next.disabled=(page+1)*15>=res.total
        box.querySelector('.pages span').textContent='Trang '+(page+1)+' / '+Math.max(1,Math.ceil(res.total/15))
        if(scroll)box.scrollTop=0
      }catch{
        if(seq===current){list.replaceChildren();info.textContent='Không tải được yêu cầu. Thử làm mới hoặc đăng nhập lại.'}
      }
    }
    box.querySelector('form').onsubmit=e=>{e.preventDefault();query=input.value.trim();page=0;refresh()}
    prev.onclick=()=>{page--;refresh()}
    next.onclick=()=>{page++;refresh()}
    openList=()=>{query=input.value='';page=0;refresh();checkInbox()}
    reload.onclick=openList
    box.showModal();refresh();checkInbox()
  }
  add.onclick=()=>{
    if(data.items.length>=60)return alert('Đã đạt 60 sản phẩm bổ sung.')
    dialog('Thêm sản phẩm',[['Tên sản phẩm','',120],['Mô tả','',600,'area']],'Thêm', (name,desc)=>{
      const item={name:name.trim(),desc:desc.trim()}
      const card=product(item,data.items.length);data.items.push(item);change()
      card.scrollIntoView({block:'center'})
    })
  }
  async function send(path){
    if(path==='publish'&&!confirm('Xuất bản toàn bộ thay đổi cho khách truy cập?'))return
    document.body.inert=true
    try{
      data.rev=(await api(path,data)).rev;dirty=false
      status.textContent=path==='publish'?'Đã xuất bản':'Đã lưu nháp'
    }catch(e){status.textContent=e.message}
    finally{document.body.inert=false}
  }
  save.onclick=()=>send('draft');publish.onclick=()=>send('publish')
  exit.onclick=()=>{
    if(dirty&&!confirm('Bỏ thay đổi chưa lưu?'))return
    clearInterval(polling);dirty=false;token='';location.replace('/')
  }
})()
