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
    if(!admin){if(data.text[key])n.data=n.data.replace(original,()=>data.text[key]);return}
    const span=document.createElement('cms-text')
    span.textContent=data.text[key]||original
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
  if(!admin)return
  document.body.append(bar);document.body.style.paddingBottom='155px'
  window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
  const [add,save,publish,exit]=bar.querySelectorAll('button')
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
    dirty=false;token='';location.replace('/')
  }
})()
