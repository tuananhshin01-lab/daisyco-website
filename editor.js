;(async()=>{
  const admin=location.pathname==='/admin'
  let editing=admin
  const contactUpdates=[]
  let token='', data, dirty=false
  async function api(path,body){
    const r=await fetch('/api/'+path,{
      method:body?'POST':'GET',cache:'no-store',body:body&&JSON.stringify(body),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}
    })
    if(!r.ok)throw Error(({401:'Mật khẩu không đúng.',503:'Chưa cấu hình ADMIN_PASSWORD trên Cloudflare.',
      429:'Quá nhiều lần thử. Vui lòng đợi 15 phút.',
      409:'Bản nháp đã thay đổi ở cửa sổ khác. Sao chép nội dung trước khi tải lại.',
      413:'Tổng dữ liệu vượt 6 MB. Hãy dùng ảnh nhỏ hơn.',400:'Kiểm tra độ dài nội dung.'})[r.status]||'Không kết nối được máy chủ.')
    return r.json()
  }
  const style=document.createElement('style')
  style.textContent=`
    .with-photo{background-position:center!important;background-size:cover!important}
    .with-photo.product-visual:before,.with-photo.product-visual:after,.with-photo.product-visual span{display:none}
    .cmsDialog,.cmsBar,.cmsAction{font:14px/1.5 var(--dc-sans);color:#153c31;background:#fff}
    .cmsDialog{position:fixed;inset:0;margin:auto;width:min(420px,94vw);padding:26px;border:none;border-radius:18px;box-shadow:0 20px 80px #092d2833}
    .cmsDialog::backdrop{background:#102e29aa;backdrop-filter:blur(5px)}
    .cmsDialog{box-sizing:border-box;max-height:90dvh;overflow-y:auto}
    .cmsDialog form{display:grid;gap:14px}
    .cmsDialog form section{display:grid;gap:12px}
    .cmsDialog form label{display:grid;gap:5px}
    .cmsDialog .passwordField{display:grid;gap:5px;min-width:0}
    .cmsDialog .passwordInput{position:relative;display:flex;align-items:center;min-width:0}
    .cmsDialog .passwordInput input{padding-right:74px;min-width:0}
    .cmsDialog .passwordToggle{position:absolute;right:6px;top:50%;transform:translateY(-50%);min-width:58px;padding:7px 9px}
    .cmsDialog .passwordNote{color:#54685e;font-size:12px;line-height:1.4}
    .cmsDialog .passwordToggle:focus-visible{outline:2px solid #bf9238;outline-offset:2px}
    .cmsDialog input,.cmsDialog textarea{box-sizing:border-box}
    .cmsDialog button:disabled{opacity:.6;cursor:wait}
    .cmsDialog strong{font-size:21px}
    .cmsDialog input,.cmsDialog textarea{font:inherit;width:100%;padding:12px;border-radius:8px;border:1px solid #adc1b7}
    .cmsDialog textarea{min-height:120px}
    .cmsBar{position:fixed;bottom:0;left:0;right:0;z-index:200;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:6px;padding:10px;box-shadow:0 -4px 25px #102e2926}
    .cmsBar button,.cmsDialog button,.cmsAction{font:600 13px var(--dc-sans);cursor:pointer;border:none;background:#e6efe9;color:#164333;border-radius:9px;padding:10px 12px}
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
    box.innerHTML='<form><strong></strong><section></section><output role="alert"></output><div><button type="button" data-cancel>Hủy</button> <button class="primary"></button></div></form>'
    box.querySelector('strong').textContent=title
    box.querySelector('.primary').textContent=ok
    const inputs=fields.map(([label,value,max,type,autocomplete])=>{
      const wrap=document.createElement(type==='password'?'div':'label'),f=document.createElement(type==='area'?'textarea':'input')
      if(type!=='area')f.type=type||'text'
      f.value=value;f.maxLength=max;f.required=true;if(autocomplete)f.autocomplete=autocomplete
      if(type==='password'){
        wrap.className='passwordField'
        const id='cms-password-'+crypto.randomUUID(), title=document.createElement('label')
        f.id=id;f.spellcheck=false;f.autocapitalize='off';title.htmlFor=id;title.textContent=label
        const row=document.createElement('div'),toggle=document.createElement('button'),note=document.createElement('small')
        row.className='passwordInput';toggle.className='passwordToggle';toggle.type='button';toggle.textContent='Hiện'
        toggle.setAttribute('aria-controls',id);toggle.setAttribute('aria-pressed','false');toggle.setAttribute('aria-label','Hiện '+label.toLowerCase())
        note.className='passwordNote';note.id=id+'-note';note.textContent='Mật khẩu tối thiểu 16 ký tự.'
        f.setAttribute('aria-describedby',note.id)
        toggle.onclick=()=>{
          const visible=f.type==='password'
          f.type=visible?'text':'password';toggle.textContent=visible?'Ẩn':'Hiện'
          toggle.setAttribute('aria-pressed',String(visible))
          toggle.setAttribute('aria-label',(visible?'Ẩn ':'Hiện ')+label.toLowerCase())
        }
        row.append(f,toggle);wrap.append(title,row,note)
      }else wrap.append(label,f)
      box.querySelector('section').append(wrap);return f
    })
    box.querySelector('[data-cancel]').onclick=()=>login?location.replace('/'):box.close()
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
    await new Promise(resolve=>dialog('DAISYCO · Quản trị',[['Mật khẩu','',512,'password','current-password']],'Đăng nhập',async password=>{
      token=(await api('admin/login',{password})).token
      data=await api('draft');resolve()
    },true))
  }else{
    try{data=await api('live')}catch{return}
  }
  const bar=document.createElement('div')
  bar.className='cmsBar'
  bar.innerHTML='<output role="status">Bấm vào chữ để sửa hoặc chọn Thay ảnh.</output><button>+ Sản phẩm</button><button>Lưu nháp</button><button class="primary">Xuất bản</button><button class="passwordButton">Đổi mật khẩu</button><button>Đăng xuất</button>'
  const status=bar.querySelector('output')
  function change(){dirty=true;status.textContent='Có thay đổi chưa lưu'}
  function editable(el,update){
    if(!admin)return
    el.classList.add('cmsEdit');el.tabIndex=0
    el.onclick=e=>{if(editing){e.preventDefault();e.stopPropagation();update()}}
    el.onkeydown=e=>{if(editing&&e.key==='Enter'){e.preventDefault();el.click()}}
  }
  const defaults=new Map([
    ['info@daisyco.vn','daisycogroup@gmail.com']
  ])
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  const nodes=[]
  while(walk.nextNode()){
    const n=walk.currentNode
    if(n.textContent.trim()&&!n.parentElement.closest('script,style,button,textarea,select,[data-channel],#quickRequest,#year,#formStatus,.section-index,.process-icon'))nodes.push(n)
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
      if(el.matches('.product-visual')){
        el.classList.add('with-photo')
        let img=el.querySelector('img')
        if(!img){img=new Image();img.alt='';el.prepend(img)}
        img.src=data.photos[key]
        return
      }
      if(el.matches('.frame,.plantPhoto,.knowledge-art,.stepPic')){el.querySelector('img').src=data.photos[key];return}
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
        const scale=Math.min(1,(el.matches('.frame,.plantPhoto,.knowledge-art,.stepPic')?1600:960)/Math.max(img.width,img.height))
        c.width=Math.max(1,img.width*scale);c.height=Math.max(1,img.height*scale)
        const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close()
        const photos={...data.photos,[key]:c.toDataURL('image/jpeg',.8)}
        if(new Blob([JSON.stringify({...data,photos})]).size>5900000)throw Error('Tổng dữ liệu gần 6 MB. Chọn ảnh nhỏ hơn.')
        data.photos=photos;set();change()
      }catch(e){alert(e.message)}
    }
  }
  document.querySelectorAll('.image-panel,.equipment-photo,.product-visual,.knowledge-art').forEach((el,i)=>picture(el,el.dataset.cover||'p'+(i+1)))
  document.querySelectorAll('.plantPhoto,.stepPic').forEach(el=>picture(el,el.dataset.photo))
  document.querySelectorAll('.hero .frame').forEach((el,i)=>picture(el,el.dataset.banner||'banner'+i))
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
  if(grid)data.items.forEach(product)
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
  const socialDefaults={zaloContact:'0393366632',facebook:'https://www.facebook.com/profile.php?id=61594451340722&locale=vi_VN'}
  const channels=[
    ['Zalo','#0068eb','zaloContact','Số Zalo hoặc đường dẫn zalo.me',s=>social(s,'zalo.me'),'<b>Zalo</b>'],
    ['Facebook','#1263da','facebook','Đường dẫn facebook.com của công ty',s=>social(s,'facebook.com'),'<path fill="currentColor" d="M14 23V13h3.4l.6-4H14V6.6C14 5.4 14.4 5 16 5h2V1.4c-.7-.2-2-.4-3.2-.4C11.5 1 9.6 3 9.6 6.3V9H6v4h3.6v10Z"/>'],
    ['Gọi điện','#187652','hotline','Số điện thoại',tel,'<path fill="currentColor" d="M6 2H3a1 1 0 0 0-1 1c0 10.5 8.5 19 19 19a1 1 0 0 0 1-1v-4l-6-2-2 2a18 18 0 0 1-7-7l2-2-2-6Z"/>',phoneBox],
    ['Email','#173f32','email','Email liên hệ',mail,'<g fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></g>',emailBox]
  ]
  const dock=document.createElement('aside')
  dock.id='quickContact'
  dock.setAttribute('aria-label','Liên hệ nhanh')
  style.textContent+=`
    #quickContact{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(var(--bar,0px) + 18px + env(safe-area-inset-bottom));z-index:40;display:flex;flex-direction:column;align-items:end;gap:9px;max-height:calc(100dvh - var(--bar,0px) - 36px)}
    #quickContact a,#quickContact button{position:relative;display:grid;place-items:center;width:46px;height:46px;flex:none;background:var(--tone,#173f32);color:white;border:2px solid white;border-radius:50%;box-shadow:0 4px 14px #102e2933;cursor:pointer;text-decoration:none;font:600 14px var(--dc-sans);padding:0;transition:transform .18s}
    #quickContact svg{width:23px;height:23px}
    #quickContact :focus-visible{outline:3px solid #bb9044;outline-offset:2px}
    #quickContact a:is(:hover,:focus-visible){transform:translateX(-3px)}
    #quickContact a:is(:hover,:focus-visible)::after{content:attr(aria-label);position:absolute;right:54px;background:#102e25;color:white;padding:8px 11px;border-radius:8px;white-space:nowrap;font:13px var(--dc-sans)}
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
      a.href=dest||'/lien-he'
      const foot=document.querySelector('.dcAddresses [data-channel="'+key+'"]')
      if(foot){foot.href=a.href;foot.textContent=value()||'Liên hệ'}
      a.setAttribute('aria-label',editing?'Sửa '+name:dest?name:name+' · Xem thông tin liên hệ')
      if(dest.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}
    }
    refresh()
    if(admin)contactUpdates.push(refresh)
    if(box)new MutationObserver(refresh).observe(box,{subtree:true,childList:true,characterData:true})
    a.onclick=e=>{
      expand(false)
      if(!editing)return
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


  if(!admin)return
  document.body.append(bar);document.body.style.paddingBottom='155px'
  window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
  const [add,save,publish,passwordButton,exit]=bar.querySelectorAll('button')
  const mode=document.createElement('button')
  mode.type='button'
  mode.className='cmsMode'
  mode.textContent='Xem như khách'
  bar.prepend(mode)
  style.textContent+=`
    .cmsBar .cmsMode{background:#184b38;color:white;border:1px solid #184b38}
    .cmsPreview .cmsBar{inset:auto auto max(12px,env(safe-area-inset-bottom)) 12px;padding:4px;border-radius:12px}
    .cmsPreview .cmsBar>:not(.cmsMode),.cmsPreview .cmsAction{display:none!important}
    .cmsPreview .cmsEdit{outline:none;cursor:inherit}
    .cmsPreview cms-text{display:contents}
  `
  function fitToolbar(){
    const height=editing?bar.offsetHeight:0
    document.body.style.paddingBottom=height+'px'
    dock.style.setProperty('--bar',height+'px')
  }
  new ResizeObserver(fitToolbar).observe(bar)
  mode.onclick=()=>{
    editing=!editing
    document.body.classList.toggle('cmsPreview',!editing)
    mode.textContent=editing?'Xem như khách':'← Chỉnh sửa'
    document.querySelectorAll('.cmsEdit').forEach(el=>{
      if(editing)el.tabIndex=0
      else el.removeAttribute('tabindex')
    })
    expand(false)
    contactUpdates.forEach(refresh=>refresh())
    window.dispatchEvent(new CustomEvent('daisyco-preview',{detail:!editing}))
    fitToolbar()
  }
  const mailButton=document.createElement('button')
  mailButton.textContent='Email thông báo'
  bar.insertBefore(mailButton,exit)
  mailButton.onclick=async()=>{
    const box=document.createElement('dialog')
    box.className='cmsDialog'
    box.innerHTML=`<form><strong>Email thông báo</strong>
      <label>Email nhận yêu cầu mới<input type="email" maxlength="254" autocomplete="off" disabled></label>
      <small>Để trống rồi lưu để tắt email. Thư gồm họ tên, điện thoại, email, nhu cầu và nội dung khách gửi. Chỉ dùng hộp thư được phép nhận thông tin khách hàng. Thay đổi có hiệu lực ngay sau khi lưu.</small>
      <p></p><output role="status">Đang tải…</output>
      <div><button type="button">Đóng</button> <button type="button" disabled>Gửi thử</button> <button class="primary" disabled>Lưu email</button></div></form>`
    document.body.append(box)
    box.onclose=()=>box.remove()
    box.showModal()
    const [close,test,saveMail]=box.querySelectorAll('button')
    const field=box.querySelector('input'), out=box.querySelector('output')
    close.onclick=()=>box.close()
    let saved,ready
    function refresh(){
      saveMail.disabled=field.value===saved
      test.disabled=!ready||!saved||!saveMail.disabled
    }
    try{
      const cfg=await api('inquiries/mail')
      saved=field.value=cfg.recipient
      ready=cfg.ready
      field.disabled=false
      box.querySelector('p').textContent=ready?cfg.last_result:'Chưa cấu hình RESEND_API_KEY trên Cloudflare. Bạn vẫn có thể lưu địa chỉ nhận.'
      out.textContent=''
      field.oninput=()=>{out.textContent='';refresh()}
      refresh()
    }catch(e){out.textContent=e.message;return}
    async function run(testing){
      field.disabled=test.disabled=saveMail.disabled=true
      out.textContent=testing?'Đang gửi…':'Đang lưu…'
      try{
        const result=await api('inquiries/mail',testing?{test:true}:{recipient:field.value})
        if(!testing){
          saved=field.value
          if(ready)box.querySelector('p').textContent=''
        }
        out.textContent=result.error||(testing?'Resend đã nhận thư thử. Kiểm tra hộp thư và thư rác.':saved?'Đã lưu email.':'Đã tắt email.')
      }catch(e){out.textContent=e.message}
      finally{field.disabled=false;refresh()}
    }
    box.querySelector('form').onsubmit=e=>{e.preventDefault();if(!saveMail.disabled)run(false)}
    test.onclick=()=>run(true)
  }
  fitToolbar()
  const inbox=document.createElement('button')
  const header=document.querySelector('.header')
  header.classList.add('adminHeader')
  const bell=document.createElement('div')
  bell.className='orderBell'
  header.append(bell)
  bell.append(inbox)
  inbox.type='button'
  inbox.title='Thông tin đặt hàng'
  inbox.setAttribute('aria-label',inbox.title)
  inbox.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 1 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7ZM10 20a2.3 2.3 0 0 0 4 0M12 2v1"/></svg><span hidden></span>'
  const badge=inbox.querySelector('span')
  const orderHash='#thong-tin-dat-hang'
  style.textContent+=`
    .cmsDialog.orders{width:100%;max-width:none;height:100dvh;max-height:100dvh;padding:0;border-radius:0;background:#f6f7f3;overscroll-behavior:contain}
    .orders .tools{position:sticky;top:0;padding:16px;background:white;border-bottom:1px solid #dae2dc}
    .orders .row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .orders form.row{margin:12px 0}
    .orders input{flex:1;min-width:110px;padding:9px}
    .orders article{background:white;margin:14px;border-radius:12px;padding:16px;overflow-wrap:anywhere;border:1px solid #dde6de}
    .orders article h3{font:600 17px var(--dc-sans);margin:8px 0;color:#163e31}
    .orders select{font:inherit;color:#144736;background:#e3efe7;border:0;border-radius:8px;padding:8px}
    .orders article a{color:#175d49;text-decoration:underline;margin-right:14px}
    .orders article p{white-space:pre-wrap;font:14px/1.55 var(--dc-sans);margin:8px 0}
    .orders button:disabled{opacity:.45}
    .orders .pages{padding:12px 16px}
  `
  const notice=document.createElement('button')
  notice.hidden=true
  notice.setAttribute('aria-live','polite')
  style.textContent+=`
    .orders .tools,.orders .list,.orders .pages{max-width:980px;margin:auto}
    .orders .tools{padding-top:24px;z-index:1;box-shadow:0 6px 18px #153c3108}
    .orders .list{padding-bottom:10px}
    .orders .row strong{font:700 21px var(--dc-sans)}
    .orders .tools [role=status]{color:#476558}
    .orders article{border-left:4px solid #bdccbd}
    .orders article:has(option:first-child:checked){border-left-color:#cb8629}
    .orders article time{font-size:13px;color:#546c61}
    .orderBell{position:relative;flex:none;margin-left:12px}
    .orderBell>button:first-child{border:1px solid #cadbcf;background:#eef4eb;color:#173f32;border-radius:50%;width:44px;height:44px;display:grid;place-items:center;cursor:pointer}
    .orderBell>button:first-child:hover{background:#dbeada}
    .orderBell span{position:absolute;right:-5px;top:-5px;background:#bb3928;color:#fff;min-width:21px;padding:0 5px;border:2px solid white;border-radius:20px;font:700 12px/18px var(--dc-sans)}
    .orderBell .newInquiry{position:absolute;right:0;top:calc(100% + 10px);white-space:nowrap;box-shadow:0 6px 20px #173f3222}
    @media(max-width:1250px){
      .adminHeader .menu-toggle{display:block;margin-left:auto}
      .adminHeader .nav{display:none;position:absolute;inset:100% 0 auto;background:#fbfaf6;padding:16px 5%;flex-direction:column;align-items:stretch;max-height:65dvh;overflow:auto}
      .adminHeader .nav.open{display:flex}
    }
    @media(max-width:440px){.adminHeader .brand small{display:none}.orders .tools{padding:12px}.orders article{margin:8px}}
    
    .orderBell .newInquiry,.orders .newInquiry{background:#164333;color:white;border:0;border-radius:8px;padding:9px 12px;cursor:pointer}
  `
  notice.className='newInquiry'
  bell.append(notice)
  let latest=null,checking=false,openList=null
  let seenThrough=0
  function clearBell(){
    badge.hidden=true
    badge.textContent=''
    notice.hidden=true
    inbox.title='Thông tin đặt hàng'
    inbox.setAttribute('aria-label',inbox.title)
  }
  async function checkInbox(){
    if(document.hidden||checking||!token)return
    checking=true
    try{
      const summary=await api('inquiries/summary')
      if(summary.latest<=seenThrough || !summary.fresh){
        latest=Math.max(seenThrough,summary.latest)
        clearBell()
        return
      }
      inbox.title='Thông tin đặt hàng · '+summary.fresh+' thông báo chưa xem'
      inbox.setAttribute('aria-label',inbox.title)
      badge.hidden=!summary.fresh
      badge.textContent=summary.fresh>99?'99+':String(summary.fresh)
      if(!summary.fresh)notice.hidden=true
      if(summary.fresh&&latest!==null&&summary.latest>latest){
        notice.textContent='Có yêu cầu mới · Xem ngay'
        notice.hidden=false
      }
      latest=summary.latest
    }catch{badge.hidden=false;badge.textContent='!';inbox.title='Thông tin đặt hàng · Mất kết nối';inbox.setAttribute('aria-label',inbox.title)}
    finally{checking=false}
  }
  checkInbox()
  const polling=setInterval(checkInbox,30000)
  document.addEventListener('visibilitychange',checkInbox)
  notice.onclick=()=>{notice.hidden=true;if(openList)openList();else inbox.click()}
  let activeOrders
  inbox.onclick=()=>{location.hash=orderHash}
  function routeOrders(){
    if(location.hash!==orderHash){activeOrders?.close();return}
    if(activeOrders)return
    notice.hidden=true
    const box=document.createElement('dialog')
    activeOrders=box
    box.className='cmsDialog orders'
    box.setAttribute('aria-label','Thông tin đặt hàng')
    box.innerHTML=`<div class="tools">
      <div class="row"><strong>Thông tin đặt hàng</strong><button type="button">← Quay lại</button></div>
      <form class="row"><input type="search" aria-label="Tìm khách hàng" maxlength="100" placeholder="Tên, điện thoại, email"><button class="primary">Tìm</button><button type="button">Làm mới</button></form>
      <div role="status"></div></div><div class="list"></div>
      <div class="row pages"><button>Trang trước</button><span></span><button>Trang sau</button></div>`
    document.body.append(box)
    box.onclose=()=>{
      if(location.hash===orderHash)history.replaceState(null,'',location.pathname+location.search)
      activeOrders=null;openList=null;bell.append(notice);box.remove();inbox.focus({preventScroll:true})
    }
    const [close,search,reload,prev,next]=box.querySelectorAll('button')
    const input=box.querySelector('input'), info=box.querySelector('[role=status]'),list=box.querySelector('.list')
    let page=0,query='',seq=0
    close.onclick=()=>box.close()
    box.querySelector('.tools').append(notice)
    function card(row){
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
      return el
    }
    async function refresh(scroll=true){
      const current=++seq
      info.textContent='Đang tải yêu cầu…'
      prev.disabled=next.disabled=true
      try{
        const res=await api('inquiries/search',{page,q:query,markSeen:scroll&&!page&&!query})
        if(seq!==current||!box.open)return
        if(scroll&&!page&&!query){
          seenThrough=Math.max(seenThrough,res.rows[0]?.id||0)
          if(latest===null||latest<=seenThrough){
            latest=seenThrough
            clearBell()
          }
          checkInbox()
        }
        info.textContent=res.total?res.total+' yêu cầu tư vấn · '+res.fresh+' ở trạng thái Mới · Giờ Việt Nam':'Không có yêu cầu phù hợp.'
        list.replaceChildren(...res.rows.map(card))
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
  window.addEventListener('hashchange',routeOrders)
  routeOrders()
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
  passwordButton.onclick=()=>{
    dialog('Đổi mật khẩu quản trị',[
      ['Mật khẩu hiện tại','',512,'password','current-password'],
      ['Mật khẩu mới','',512,'password','new-password'],
      ['Nhập lại mật khẩu mới','',512,'password','new-password']
    ],'Lưu mật khẩu',async(oldPassword,newPassword,confirmPassword)=>{
      if(newPassword.length<16)throw Error('Mật khẩu mới phải có ít nhất 16 ký tự.')
      if(newPassword!==confirmPassword)throw Error('Hai mật khẩu mới không trùng khớp.')
      if(newPassword===oldPassword)throw Error('Mật khẩu mới phải khác mật khẩu hiện tại.')
      const result=await api('admin/password',{oldPassword,newPassword,confirmPassword})
      token=result.token
      status.textContent='Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.'
    })
  }
  exit.onclick=async()=>{
    if(dirty&&!confirm('Bỏ thay đổi chưa lưu?'))return
    clearInterval(polling);dirty=false
    try{await api('admin/logout',{})}catch{}
    token='';location.replace('/')
  }
})()

