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
if (form) {
  const status=document.getElementById('formStatus')
  const send=form.querySelector('button')
  const success=document.createElement('dialog')
  success.setAttribute('aria-labelledby','sentTitle')
  success.setAttribute('aria-describedby','sentInfo')
  success.style.cssText='margin:auto;inset:0;border:0;border-radius:22px;padding:32px 24px;width:min(400px,91vw);text-align:center;background:#fbfaf6;color:#173f32;box-shadow:0 22px 80px #102e2940'
  success.innerHTML=`<style>dialog[aria-labelledby="sentTitle"]::backdrop{background:#0b2923a8;backdrop-filter:blur(4px)}</style>
    <svg aria-hidden="true" viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#dfeee2"/><path d="m19 32 9 9 17-19" stroke="#236447" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>
    <h2 id="sentTitle" style="font-size:28px;margin:16px 0 10px">Gửi thành công!</h2>
    <p id="sentInfo" style="margin:0 0 22px;font-size:16px;line-height:1.6">DAISYCO đã nhận yêu cầu tư vấn của bạn. Cảm ơn bạn đã liên hệ!</p>
    <button type="button" class="btn btn-dark" style="width:100%;justify-content:center">Đóng</button>`
  success.querySelector('button').onclick=()=>success.close()
  success.onclose=()=>{success.remove();send.focus({preventScroll:true})}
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


;(()=>{
  const hero=document.querySelector('.hero')
  const frames=[...hero.querySelectorAll('.frame')]
  const [prev,next]=hero.querySelectorAll('.galleryNav>button')
  const dots=hero.querySelector('.galleryDots')
  let current=0,start=null
  function show(index){
    current=(index+frames.length)%frames.length
    frames.forEach((el,i)=>{
      el.classList.toggle('current',i===current)
      el.setAttribute('aria-hidden',String(i!==current))
      el.inert=i!==current
      dots.children[i].setAttribute('aria-current',String(i===current))
    })
  }
  frames.forEach((el,i)=>{
    const b=document.createElement('button')
    b.setAttribute('aria-label','Ảnh '+(i+1)+' / '+frames.length+' – '+el.querySelector('img').alt)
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
  show(0)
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
 if(location.pathname.startsWith('/admin'))return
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
  card.classList.add('hasPack')
  card.append(button)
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
 let images=[],index=0,name=''
 function show(i){
   index=(i+images.length)%images.length
   photo.src=images[index]
   photo.alt=name+' – mẫu tham khảo '+(index+1)
   modal.querySelector('span').textContent=(index+1)+' / '+images.length
 }
 section.querySelectorAll('[data-images]').forEach(card=>{
   card.onclick=()=>{
     images=card.dataset.images.split(' ')
     name=card.querySelector('span').textContent
     modal.querySelector('h2').textContent=name
     prev.hidden=next.hidden=images.length===1
     show(0)
     modal.showModal()
   }
 })
 prev.onclick=()=>show(index-1)
 next.onclick=()=>show(index+1)
 modal.onkeydown=e=>{
   if(e.key==='ArrowLeft')prev.click()
   if(e.key==='ArrowRight')next.click()
 }
 close.onclick=modal.querySelector('a').onclick=()=>modal.close()
})()
