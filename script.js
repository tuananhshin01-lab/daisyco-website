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
    }catch{
      status.textContent='Chưa xác nhận được yêu cầu. Vui lòng thử lại hoặc gọi hotline.'
    }finally{
      pending=false
      for(const field of form.elements)field.disabled=false
    }
  })
}
