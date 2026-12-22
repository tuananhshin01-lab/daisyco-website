// Scrollable reasons to choose Daisyco.
;(()=>{
 const rail=document.getElementById('whyRail')
 if(!rail)return
 const section=rail.closest('section')
 const back=section.querySelector('[data-why-dir="-1"]'),next=section.querySelector('[data-why-dir="1"]')
 if(!back||!next)return
 const update=()=>{
   back.disabled=rail.scrollLeft<=2
   next.disabled=rail.scrollWidth-rail.clientWidth-rail.scrollLeft<=2
 }
 const move=direction=>{
   if(rail.children.length<2)return
   const gap=Number.parseFloat(getComputedStyle(rail).columnGap)||0
   const step=rail.children[0].getBoundingClientRect().width+gap
   rail.scrollBy({left:direction*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 back.addEventListener('click',()=>move(-1))
 next.addEventListener('click',()=>move(1))
 rail.addEventListener('scroll',update,{passive:true})
 if('ResizeObserver' in window)new ResizeObserver(update).observe(rail)
 else window.addEventListener('resize',update)
 update()
})()

const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav");
if (toggle && nav) {
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "×" : "☰";
  });
  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
    nav.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "☰";
  }));
}
document.getElementById("year").textContent = new Date().getFullYear();

const form = document.getElementById("contactForm");
let quickRequest, contactSent=false
function bindInquiry(form,status){
  const isQuick=form.id==='shortInquiry'
  const send=form.querySelector('button')
  const success=document.createElement('dialog')
  success.setAttribute('aria-labelledby','sentTitle')
  success.setAttribute('aria-describedby','sentInfo')
  success.style.cssText='margin:auto;inset:0;border:0;border-radius:22px;padding:32px 24px;width:min(400px,91vw);text-align:center;background:#f4faf7;color:#173f32;box-shadow:0 22px 80px #102e2940'
  success.innerHTML=`<style>dialog[aria-labelledby="sentTitle"]::backdrop{background:#0b2923a8;backdrop-filter:blur(4px)}</style>
    <svg aria-hidden="true" viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#dfeee2"/><path d="m19 32 9 9 17-19" stroke="#236447" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>
    <h2 id="sentTitle" style="font-size:28px;margin:16px 0 10px">Gửi thành công!</h2>
    <p id="sentInfo" style="margin:0 0 22px;font-size:16px;line-height:1.6">DAISYCO đã nhận yêu cầu tư vấn của bạn. Cảm ơn bạn đã liên hệ!</p>
    <button type="button" class="btn btn-dark" style="width:100%;justify-content:center">Đóng</button>`
  success.querySelector('button').onclick=()=>success.close()
  success.onclose=()=>{success.remove();if(!isQuick)send.focus({preventScroll:true})}
  const hint=status.textContent
  let nonce, pending=false
  form.addEventListener('input',()=>{nonce=null;status.textContent=hint})
  form.addEventListener('submit',async event=>{
    event.preventDefault()
    if(pending)return
    if(location.pathname.startsWith('/admin')){
      status.textContent='Mở trang chủ để gửi yêu cầu.'
      return
    }
    const d=Object.fromEntries(new FormData(form))
    if(!d.name.trim()||!/^\+?\d{8,15}$/.test(d.phone.replace(/[ ().-]/g,''))||
        (d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))){
      status.textContent='Kiểm tra họ tên, số điện thoại (8–15 chữ số) và email nếu có.'
      return
    }
    pending=true
    for(const field of form.elements)field.disabled=true
    status.textContent='Đang gửi…'
    try{
      nonce ||= crypto.randomUUID()
      const r=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...d,nonce}),signal:AbortSignal.timeout(20000)})
      if(r.status===429){status.textContent='Quá nhiều yêu cầu. Vui lòng thử lại sau 10 phút.';return}
      if(!r.ok||!(await r.json()).ok)throw Error()
      contactSent=true
      try{sessionStorage.setItem('dcSent','1')}catch{}
      if(quickRequest?.open)quickRequest.close()
      form.reset();nonce=null
      status.textContent='DAISYCO đã nhận yêu cầu của bạn. Cảm ơn bạn đã liên hệ!'
      if(typeof success.showModal==='function'){
        document.body.append(success)
        success.showModal()
      }
    }catch{
      status.textContent='Chưa xác nhận được yêu cầu. Vui lòng thử lại hoặc gọi hotline.'
    }finally{
      pending=false
      for(const field of form.elements)field.disabled=false
    }
  })
}


if(form){
  const q=new URLSearchParams(location.search)
  if(q.get('interest')==='tour')form.elements.interest.value='Tham quan nhà máy'
  const productNames={"serum-kalise":"Serum Kalise","kem-duong-kalise":"Kem dưỡng Kalise","nuoc-tay-trang-kalise":"Nước tẩy trang Kalise","toner-duong-da":"Toner dưỡng da","kem-duong-nhan-sam":"Kem dưỡng nhân sâm","sua-rua-mat":"Sữa rửa mặt","serum-vitamin-b5":"Serum Vitamin B5","serum-vitamin-c":"Serum Vitamin C","kem-chong-nang":"Kem chống nắng","xit-chong-nang":"Xịt chống nắng","chai-voi-nhan":"Chai vòi nhấn","bo-chai-voi-xit":"Bộ chai vòi xịt","kem-duong-mya":"Kem dưỡng da Mya","toner-mya":"Toner Mya","sua-duong-mya":"Sữa dưỡng da Mya"}
  if(Object.hasOwn(productNames,q.get('product'))){
    form.elements.interest.value='Gia công OEM/ODM'
    form.elements.message.value='Tôi quan tâm đến mẫu '+productNames[q.get('product')]+'. '
  }
  bindInquiry(form,document.getElementById('formStatus'))
  document.querySelector('.requestTour')?.addEventListener('click',()=>{
    form.elements.interest.value='Tham quan nhà máy'
    form.elements.interest.dispatchEvent(new Event('change'))
  })
}
if(form && !location.pathname.startsWith('/admin')){
  try{contactSent=sessionStorage.getItem('dcSent')==='1'}catch{}
  quickRequest=document.createElement('dialog')
  quickRequest.id='quickRequest'
  quickRequest.setAttribute('aria-labelledby','quickHeading')
  quickRequest.innerHTML=`<button type="button" class="closeQuick" autofocus aria-label="Đóng tư vấn nhanh">×</button>
    <form class="contact-form" id="shortInquiry" method="post" action="/api/inquiries">
      <h3 id="quickHeading">Tư vấn nhanh</h3>
      <label>Họ và tên *<input name="name" autocomplete="name" maxlength="120" required></label>
      <label>Số điện thoại *<input name="phone" autocomplete="tel" maxlength="25" type="tel" required></label>
      <label>Nhu cầu hợp tác<select name="interest"></select></label>
      <input type="hidden" name="email"><input type="hidden" name="message">
      <button class="btn btn-dark" type="submit">Gửi thông tin</button>
      <p aria-live="polite">DAISYCO lưu thông tin để liên hệ tư vấn theo yêu cầu của bạn.</p>
    </form>`
  const short=quickRequest.querySelector('form')
  for(const option of form.elements.interest.options)short.elements.interest.add(option.cloneNode(true))
  document.body.append(quickRequest)
  bindInquiry(short,short.querySelector('p'))
  const firstDelay=30000, step=5000
  let timer, delay=firstDelay, due=Date.now()+delay
  function restoreReminder(){
    try{
      const saved=JSON.parse(sessionStorage.getItem('dcReminderV2'))
      if(saved && Number.isSafeInteger(saved.delay) && saved.delay>=firstDelay &&
         saved.due>0 && saved.due<=Date.now()+saved.delay){
        delay=saved.delay
        due=saved.due
      }
    }catch{}
  }
  restoreReminder()
  function schedule(){
    clearTimeout(timer)
    if(contactSent||quickRequest.open)return
    try{sessionStorage.setItem('dcReminderV2',JSON.stringify({delay,due}))}catch{}
    timer=setTimeout(showQuick,Math.max(0,due-Date.now()))
  }
  function showQuick(){
    if(contactSent||quickRequest.open||document.hidden)return
    const playing=document.pictureInPictureElement || Array.from(document.querySelectorAll('video')).some(video=>!video.paused&&!video.ended&&!video.error)
    if(playing||document.fullscreenElement||document.querySelector('dialog[open]')||
       form.matches(':focus-within')||form.querySelector('button:disabled')||short.querySelector('button:disabled')){
      timer=setTimeout(showQuick,1000)
      return
    }
    quickRequest.showModal()
  }
  quickRequest.querySelector('.closeQuick').onclick=()=>quickRequest.close()
  quickRequest.addEventListener('close',()=>{
    if(contactSent)return
    delay+=step
    due=Date.now()+delay
    schedule()
  })
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()})
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return
    try{
      contactSent=sessionStorage.getItem('dcSent')==='1'
      restoreReminder()
    }catch{}
    if(quickRequest.open)quickRequest.close()
    else schedule()
  })
  schedule()
}

;(()=>{
  const hero=document.querySelector('.hero')
  const intro=hero?.querySelector('.introFilm')
  const frames=hero?[intro,...hero.querySelectorAll('.frame')]:[]
  const toggle=hero?.querySelector('.filmToggle')
  let editing=location.pathname==='/admin', timer, stopped=false, visible=false
  function player(video,key,button){
    let manuallyPaused=false, active=false, hd=!video.canPlayType('video/mp4; codecs="hvc1.1.6.L150.B0"')
    const source=()=>'/video/'+key+(hd?'-hd':'')+'.mp4'
    const label=()=>{
      if(video===intro && current!==0)return
      button.textContent=video.paused?'▶  Phát video':'Ⅱ  Tạm dừng'
    }
    function sync(){
      if(!active || document.hidden || editing || manuallyPaused){
        video.pause()
        return
      }
      if(!video.hasAttribute('src'))video.src=source()
      if(video.paused && !video.ended)video.play().catch(label)
    }
    video.muted=true
    video.addEventListener('play',()=>{manuallyPaused=false;label()})
    video.addEventListener('pause',()=>{
      if(active && !document.hidden && !editing && !video.ended && !video.error)manuallyPaused=true
      label()
    })
    video.onerror=()=>{
      if(!hd){hd=true;video.src=source();sync()}
      else if(video===intro && current===0)show(1)
      else label()
    }
    function togglePlay(){
      manuallyPaused=!video.paused
      if(video.ended)video.currentTime=0
      sync()
    }
    if(video!==intro)button.onclick=togglePlay
    return {togglePlay,setActive(value){active=value;sync()}}
  }
  const [prev,next]=hero?.querySelectorAll('.galleryNav>button')||[]
  const dots=hero?.querySelector('.galleryDots')
  let current=0,start=null
  const banner=intro?player(intro,'machines',toggle):null
  const films=[...document.querySelectorAll('.inlineFilm')].map(el=>{
    const control=player(el.querySelector('video'),el.dataset.film,el.querySelector('button'))
    return {el,control,visible:false}
  })
  function refresh(){
    clearTimeout(timer)
    if(!hero){films.forEach(f=>f.control.setActive(f.visible));return}
    banner.setActive(visible && current===0)
    toggle.hidden=editing
    if(current!==0){
      toggle.textContent=stopped?'▶  Tiếp tục':'Ⅱ  Dừng ảnh'
      if(visible && !document.hidden && !editing && !stopped)
        timer=setTimeout(()=>show(current===frames.length-1?1:current+1),5000)
    }else toggle.textContent=intro.paused?'▶  Phát video':'Ⅱ  Tạm dừng'
    films.forEach(f=>f.control.setActive(f.visible))
  }
  if(toggle)toggle.onclick=()=>{
    if(!current)banner.togglePlay()
    else{stopped=!stopped;refresh()}
  }
  if(intro)intro.onended=()=>{if(!current)show(1)}
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('daisyco-preview',e=>{editing=!e.detail;const f=document.querySelector(".factory-image .inlineFilm");if(f)f.hidden=editing;if(hero)show(editing?1:0);else refresh()})
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries){
      const active=e.intersectionRatio>=0.35
      if(e.target===hero)visible=active
      else films.find(f=>f.el===e.target).visible=active
    }
    refresh()
  },{threshold:[0,0.35]})
  if(hero)observer.observe(hero)
  films.forEach(f=>observer.observe(f.el))
  function show(index){
    current=(index+frames.length)%frames.length
    if(!current && intro.ended)intro.currentTime=0
    frames.forEach((el,i)=>{
      el.classList.toggle('current',i===current)
      el.setAttribute('aria-hidden',String(i!==current))
      el.inert=i!==current
      dots.children[i].setAttribute('aria-current',String(i===current))
    })
    refresh()
  }
  if(!hero){refresh();return}
  frames.forEach((el,i)=>{
    const b=document.createElement('button')
    b.setAttribute('aria-label',i===0?'Video giới thiệu':'Ảnh '+i+' / '+(frames.length-1)+' – '+el.querySelector('img').alt)
    b.onclick=()=>show(i)
    dots.append(b)
  })
  prev.onclick=()=>show(current-1)
  next.onclick=()=>show(current+1)
  hero.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      show(current+(e.key==='ArrowLeft'?-1:1))
    }
  })
  hero.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('button,a,cms-text'))return
    start=e
    hero.setPointerCapture(e.pointerId)
  })
  hero.onpointercancel=()=>{start=null}
  hero.addEventListener('pointerup',e=>{
    if(!start||start.pointerId!==e.pointerId)return
    const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY
    if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(dy)*1.3)show(current+(dx<0?1:-1))
    start=null
  })
  const factoryFilm=document.querySelector(".factory-image .inlineFilm");if(factoryFilm)factoryFilm.hidden=editing
  show(editing?1:0)
})()

;(()=>{
 const row=document.querySelector('.tourStrip')
 if(!row)return
 document.querySelectorAll('.tourNav button').forEach((btn,i)=>btn.onclick=()=>{
   const step=row.children[1].offsetLeft-row.children[0].offsetLeft
   const max=row.scrollWidth-row.clientWidth
   const x=row.scrollLeft
   const left=i?(x>=max-1?0:x+step):(x<1?max:x-step)
   row.scrollTo({left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 })
})()

;(()=>{
 const rail=document.getElementById('dcRail')
 if(!rail)return
 function move(dir){
  const step=rail.children[1].offsetLeft-rail.children[0].offsetLeft
  const max=rail.scrollWidth-rail.clientWidth,x=rail.scrollLeft
  const left=dir>0?(x>=max-1?0:x+step):(x<=1?max:Math.floor((x-1)/step)*step)
  rail.scrollTo({left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 document.querySelectorAll('.dcControls button').forEach((button,i)=>button.onclick=()=>move(i?1:-1))
 rail.addEventListener('keydown',e=>{
  if(e.target===rail&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault()
   move(e.key==='ArrowRight'?1:-1)
  }
 })
})()

;(()=>{
 const inAdmin=location.pathname.startsWith('/admin')
 const cards=document.querySelectorAll('#san-pham .product-card[data-pack]')
 if(!cards.length)return
 const popup=document.createElement('dialog')
 popup.className='packView'
 popup.setAttribute('aria-labelledby','packHeading')
 popup.innerHTML='<div class="packHead"><div><h2 id="packHeading">Thiết kế bao bì sản phẩm</h2><p class="packName"></p></div><button type="button" aria-label="Đóng" autofocus>×</button></div><img alt=""><a target="_blank" rel="noopener">Xem ảnh gốc để phóng to ↗</a>'
 document.body.append(popup)
 popup.querySelector('button').onclick=()=>popup.close()
 popup.onclick=e=>{
  const b=popup.getBoundingClientRect()
  if(e.target===popup&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))popup.close()
 }
 const img=popup.querySelector('img')
 popup.onclose=()=>img.removeAttribute('src')
 cards.forEach(card=>{
  const button=document.createElement('button')
  button.className='openPack'
  button.type='button'
  button.textContent='Xem thiết kế bao bì ↗'
  button.setAttribute('aria-haspopup','dialog')
  button.setAttribute('aria-label','Xem thiết kế bao bì '+card.dataset.pack)
  function enablePack(enabled){
   card.classList.toggle('hasPack',enabled)
   if(enabled)card.append(button)
   else button.remove()
  }
  if(inAdmin)window.addEventListener('daisyco-preview',e=>enablePack(e.detail))
  else enablePack(true)
  button.onclick=()=>{
   popup.querySelector('.packName').textContent=card.dataset.pack
   img.alt='Thiết kế bao bì '+card.dataset.pack
   img.src=popup.querySelector('a').href=card.dataset.art
   popup.showModal()
   popup.scrollTop=0
  }
 })
})()

;(()=>{
 const section=document.querySelector('#mau-thiet-ke')
 if(!section)return
 const modal=section.querySelector('dialog'), photo=modal.querySelector('img')
 const [close,prev,next]=modal.querySelectorAll('button')
 const rail=section.querySelector('.designGrid')
 const [back,forward]=section.querySelectorAll('.railNav button')
 function update(){
   back.disabled=rail.scrollLeft<=1
   forward.disabled=rail.scrollWidth-rail.clientWidth-rail.scrollLeft<=1
 }
 function move(dir){
   const step=rail.children[1].offsetLeft-rail.children[0].offsetLeft
   rail.scrollBy({left:dir*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 back.onclick=()=>move(-1)
 forward.onclick=()=>move(1)
 rail.addEventListener('scroll',update)
 new ResizeObserver(update).observe(rail)
 const details={
  702:['Chai trong với nắp ánh vàng. Phần nhãn sáng màu để lộ màu dung dịch bên trong.','Chai nắp trụ','Trắng kem và vàng ánh kim','BC01'],
  707:['Hũ thấp, miệng rộng với nắp vàng nổi bật. Họa tiết hoa trên nhãn tạo điểm nhấn cho dòng kem dưỡng.','Hũ nắp tròn','Trắng, hồng và vàng','C01 · 30 g'],
  710:['Thân tuýp đặt đứng với phần nắp ở đáy. Chữ vàng nổi bật trên nền tím nhạt.','Tuýp nắp đáy','Tím pastel và vàng','B2'],
  715:['Mẫu serum Vitamin B5 định hướng cấp ẩm, làm dịu và hỗ trợ chăm sóc hàng rào bảo vệ da. Công thức và kết cấu được phát triển theo nhu cầu thương hiệu.','Chai nhỏ giọt','Hồng pastel'],
  716:['Mẫu serum Vitamin C định hướng chăm sóc da xỉn màu, hỗ trợ làm sáng và đều màu da. Dạng vitamin C và nồng độ cần được xác định khi phát triển công thức.','Chai nhỏ giọt','Cam và trắng'],
  723:['Hai cách phối màu trên nền tuýp trắng. Chi tiết màu ở mặt trước giúp phân biệt từng phiên bản.','Tuýp nắp đáy','Trắng phối xanh hoặc cam'],
  726:['Thân chai hình trụ với đầu xịt và nắp bảo vệ. Nền xanh gợi liên tưởng đến nước và mùa hè.','Chai xịt có nắp','Xanh biển và trắng'],
  731:['Mẫu chai sữa rửa tay với vòi nhấn trắng. Thân trong để lộ màu sản phẩm, nhãn kết hợp hình hoa và lá.','Chai vòi nhấn','Vàng và xanh lá'],
  732:['Hai chai cùng phong cách nhãn thực vật. Bố cục dọc giúp giữ nhận diện chung trên hai kích cỡ.','Bộ chai có nắp bảo vệ','Trắng và xanh lá'],
  737:['Kem dưỡng Mya Nourishing Cream hướng tới dưỡng ẩm và làm mềm da, phù hợp bước cuối của quy trình chăm sóc da.','Hũ kem 50 g','Trắng, xanh lá và vàng'],
  738:['Mya Skin Toner là mẫu nước cân bằng da, định hướng cấp ẩm nhẹ sau bước làm sạch và chuẩn bị cho các bước dưỡng tiếp theo.','Chai 120 ml','Trắng, xanh lá và vàng'],
  739:['Mya Emulsion là mẫu sữa dưỡng da với định hướng dưỡng ẩm, làm mềm da và kết cấu nhẹ hơn kem dưỡng.','Chai 100 ml','Trắng, xanh lá và vàng']
 }
 const thumbs=modal.querySelector('.designThumbs')
 let images=[],index=0,name=''
 function show(i){
   index=(i+images.length)%images.length
   photo.src=images[index]
   photo.alt=name+' – mẫu tham khảo '+(index+1)
   modal.querySelector('span').textContent=(index+1)+' / '+images.length
   Array.from(thumbs.children).forEach((el,n)=>el.setAttribute('aria-pressed',String(index===n)))
 }
 rail.querySelectorAll('[data-images]').forEach(card=>{
   card.onclick=()=>{
     images=card.dataset.images.split(' ')
     name=card.querySelector('span').textContent
     const detailLink=modal.querySelector('.productPageLink');if(detailLink){detailLink.href='/san-pham/'+(card.dataset.slug||'');detailLink.hidden=!card.dataset.slug}
     const [desc,form,color,spec]=details[images[0].match(/\d+/)[0]]
     modal.querySelector('h2').textContent=name
     modal.querySelector('.designDesc').textContent=desc
     const list=modal.querySelector('dl')
     list.replaceChildren()
     for(const [label,value] of [['Kiểu bao bì',form],['Màu chủ đạo',color]]){
       if(!value)continue
       const dt=document.createElement('dt'),dd=document.createElement('dd')
       dt.textContent=label
       dd.textContent=value
       list.append(dt,dd)
     }
     thumbs.replaceChildren()
     if(images.length>1)images.forEach((src,i)=>{
       const btn=document.createElement('button'),img=new Image()
       btn.type='button'
       btn.setAttribute('aria-label','Xem ảnh '+(i+1))
       img.src=src
       img.alt=''
       btn.append(img)
       btn.onclick=()=>show(i)
       thumbs.append(btn)
     })
     prev.parentElement.hidden=images.length===1
     show(0)
     modal.showModal()
     modal.scrollTop=0
   }
 })
 prev.onclick=()=>show(index-1)
 next.onclick=()=>show(index+1)
 modal.onkeydown=e=>{
   if(e.key==='ArrowLeft')prev.click()
   if(e.key==='ArrowRight')next.click()
 }
 close.onclick=()=>modal.close();modal.querySelectorAll('a').forEach(a=>a.onclick=()=>modal.close())
})()

;(()=>{
 const rail=document.querySelector('.machineRail')
 if(!rail)return
 const photos=[...rail.querySelectorAll('.machineZoom')]
 const view=document.querySelector('.machineView')
 const img=view.querySelector('img')
 const [close,prev,next]=view.querySelectorAll('button')
 let active=0
 function display(i){
   active=(i+photos.length)%photos.length
   const source=photos[active].querySelector('img')
   img.src=source.src
   img.alt=source.alt
   view.querySelector('span').textContent=(active+1)+' / '+photos.length+' · '+photos[active].closest('article').querySelector('h3').textContent
 }
 photos.forEach((button,i)=>button.onclick=()=>{display(i);view.showModal()})
 close.onclick=()=>view.close()
 view.onclick=e=>{if(e.target===view)view.close()}
 prev.onclick=()=>display(active-1)
 next.onclick=()=>display(active+1)
 view.onkeydown=e=>{
   if(e.key==='ArrowLeft')prev.click()
   if(e.key==='ArrowRight')next.click()
 }
 document.querySelectorAll('.machineTop button').forEach((button,i)=>button.onclick=()=>{
   const step=rail.children[1].offsetLeft-rail.children[0].offsetLeft
   const max=rail.scrollWidth-rail.clientWidth
   const x=rail.scrollLeft
   rail.scrollTo({left:i?(x>=max-1?0:x+step):(x<=1?max:x-step),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 })
})()


;(()=>{
  const choices=[...document.querySelectorAll('.partnerChoices button')]
  if(!choices.length)return
  const tips=document.querySelectorAll('.partnerGrid article')
  const examples=[
    'Tôi có cửa hàng tại Bắc Ninh, muốn hỏi giá nhập nước tẩy trang và số lượng tối thiểu.',
    'Spa của tôi tại Hà Nội muốn tìm kem dưỡng ẩm. Có thể nhận mẫu thử không?',
    'Tôi bán serum online, muốn hỏi giá theo số lượng và quy cách đóng gói khi giao hàng.'
  ]
  const interest=form.elements.interest, message=form.elements.message
  const original=message.placeholder
  let selected=0
  function hint(){
    message.placeholder=interest.value==='Tham quan nhà máy'?'Ngày dự kiến, số người và khu vực bạn muốn tham quan':interest.value==='Hợp tác phân phối'?examples[selected]:original
  }
  choices.forEach((button,i)=>button.onclick=()=>{
    selected=i
    choices.forEach((b,j)=>{
      b.setAttribute('aria-pressed',String(i===j))
      tips[j].hidden=i!==j
    })
    hint()
  })
  document.querySelector('.partnerTerms a').addEventListener('click',()=>{
    interest.value='Hợp tác phân phối'
    hint()
  })
  interest.addEventListener('change',hint)
  form.addEventListener('reset',()=>{message.placeholder=original})
})()

// Keep bookmarks from the original single-page website working.
if(location.pathname==='/'){
  const legacyLinks={
    've-chung-toi':'gioi-thieu','chuyen-gia':'gioi-thieu','oem-odm':'gia-cong',
    'dich-vu-gia-cong':'gia-cong','san-pham':'san-pham','mau-thiet-ke':'san-pham',
    'cong-nghe':'quy-trinh','tham-quan':'tham-quan','nha-phan-phoi':'phan-phoi','kien-thuc':'kien-thuc',blog:'blog','hoi-dap':'hoi-dap','lien-he':'lien-he'
  }
  function followBookmark(){
    const id=location.hash.slice(1)
    if(!document.getElementById(id) && Object.hasOwn(legacyLinks,id))location.replace('/'+legacyLinks[id]+location.search+location.hash)
  }
  followBookmark()
  window.addEventListener('hashchange',followBookmark)
}
