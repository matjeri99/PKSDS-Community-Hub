import { DEFAULT } from './seed-data.js';
import { firebaseConfig } from './firebase-config.js';

const clone=x=>JSON.parse(JSON.stringify(x));
const GROUPS=['news','notices','activities','members','gallery'];
const configured=!!(firebaseConfig.apiKey&&firebaseConfig.authDomain&&firebaseConfig.projectId&&firebaseConfig.appId);
let backend=null,state=clone(DEFAULT),user=null,role=null,stopRole=null,authGeneration=0;
let tab='home',adminRecord=null,adminRows=[],renderGeneration=0;
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeLink(v){try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch(e){return ''}}
// A small safe subset of Markdown. Escape every user-supplied value; never render raw HTML.
function inlineFormat(value){
 const raw=String(value??'');
 const tokens=/\*\*([^\n]+?)\*\*|\*([^*\n]+)\*|https?:\/\/[^\s<>"'*]+/gi;
 let html='',pos=0;
 for(const m of raw.matchAll(tokens)){
  html+=esc(raw.slice(pos,m.index));
  if(m[1]!==undefined)html+='<strong>'+esc(m[1])+'</strong>';
  else if(m[2]!==undefined)html+='<em>'+esc(m[2])+'</em>';
  else{
   const trimmed=m[0].replace(/[.,;:!?)\]]+$/,'');
   const link=safeLink(trimmed);
   html+=link?'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;overflow-wrap:anywhere">'+esc(trimmed)+'</a>'+esc(m[0].slice(trimmed.length)):esc(m[0]);
  }
  pos=m.index+m[0].length;
 }
 return html+esc(raw.slice(pos));
}
function richText(value){
 return String(value??'').replace(/\r\n?/g,'\n').split('\n').map(line=>{
  const heading=line.match(/^\s*#{1,6}\s+(.+)$/);
  if(heading)return '<strong>'+inlineFormat(heading[1])+'</strong>';
  const bullet=line.match(/^\s*[-*+]\s+(.+)$/);
  return bullet?'• '+inlineFormat(bullet[1]):inlineFormat(line);
 }).join('<br>');
}
function plainText(value){
 return String(value??'').replace(/^\s*#{1,6}\s+/gm,'').replace(/^\s*[-*+]\s+/gm,'').replace(/\*\*([^\n]+?)\*\*/g,'$1').replace(/\*([^*\n]+)\*/g,'$1');
}
function safeImg(v){return /^assets\/[\w-]+\.jpg$/.test(v||'')||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v||'')?v:''}
const PHOTO_KEYS=['image','image2','image3','image4'];
const multiPhotos=group=>group==='activities'||group==='gallery';
function recordPhotos(item,group){
 return (multiPhotos(group)?PHOTO_KEYS:['image']).map(k=>safeImg(item[k])).filter(Boolean);
}
function photoMosaic(item,group){
 const photos=recordPhotos(item,group);
 if(!photos.length)return '';
 const images=photos.map((src,i)=>'<img src="'+esc(src)+'" alt="'+esc(item.title)+(photos.length>1?' — gambar '+(i+1):'')+'" loading="lazy">');
 return photos.length===1?images[0]:'<div class="photo-mosaic multi-'+photos.length+'">'+images.join('')+'</div>';
}
function modalPhotos(item,group){
 const photos=recordPhotos(item,group);
 if(!photos.length)return '';
 if(photos.length===1)return '<img class="modalimg" src="'+esc(photos[0])+'" alt="'+esc(item.title)+'">';
 return '<div class="modal-photo-grid">'+photos.map((src,i)=>'<button type="button" class="modal-photo" aria-label="Besarkan gambar '+(i+1)+'" aria-pressed="false"><img src="'+esc(src)+'" alt="'+esc(item.title)+' — gambar '+(i+1)+'" loading="lazy"></button>').join('')+'</div><p class="photo-help">Tekan gambar untuk besarkan.</p>';
}
function applyPhotoSlots(item,pics,formData){
 const photos=PHOTO_KEYS.map((k,i)=>pics[i]||(!formData.get('removePhoto'+(i+1))?safeImg(item[k]):'')).filter(Boolean);
 PHOTO_KEYS.forEach(k=>delete item[k]);
 item.image=photos[0]||'';
 photos.slice(1).forEach((src,i)=>item[PHOTO_KEYS[i+1]]=src);
 return item;
}
function showToast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>$('toast').classList.remove('show'),3300)}
function visible(group){return state[group].filter(x=>x.published!==false)}
function initial(n){return n.split(/\s+/).filter(x=>x&&!['bin','binti'].includes(x.toLowerCase())).slice(0,2).map(x=>x[0].toUpperCase()).join('')}
function excerpt(body){const text=plainText(body).trim().replace(/\s+/g,' ');return text.length>180?text.slice(0,176).trimEnd()+'…':text;}
function card(item,group,i){return '<article class="article">'+photoMosaic(item,group)+'<div class="article-body"><span class="category '+(i%3===1?'orange':i%3===2?'blue':'')+'">'+esc(item.category||'Komuniti')+'</span><h3>'+esc(item.title)+'</h3><span class="date">'+esc(item.date||'')+'</span><p>'+esc(excerpt(item.body))+'</p><button class="article-button" data-detail="'+esc(group)+'" data-id="'+esc(item.id)+'">Baca seterusnya</button></div></article>'}
function renderPublic(){
 $('hero-title').textContent=state.home.title;$('hero-desc').innerHTML=richText(state.home.description);$('hero-image').src=safeImg(state.home.image)||DEFAULT.home.image;$('hero-caption').textContent=state.home.caption;$('hero-image').alt=state.home.caption||'Foto komuniti SDS';
 $('news-list').innerHTML=visible('news').map((x,i)=>card(x,'news',i)).join('')||'<p class="empty">Tiada berita diterbitkan.</p>';
 $('notice-list').innerHTML=visible('notices').map((x,i)=>card(x,'notices',i)).join('')||'<p class="empty">Tiada pengumuman diterbitkan.</p>';
 $('activity-list').innerHTML=visible('activities').map((x,i)=>card(x,'activities',i)).join('')||'<p class="empty">Tiada aktiviti diterbitkan.</p>';
 $('member-list').innerHTML=visible('members').map(x=>{let src=safeImg(x.image);return '<article class="member"><div class="avatar">'+(src?'<img src="'+esc(src)+'" alt="Gambar '+esc(x.name)+'">':esc(initial(x.name)))+'</div><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.role)+'</small></div></article>'}).join('')||'<p class="empty">Maklumat jawatankuasa belum tersedia.</p>';
 $('gallery-list').innerHTML=visible('gallery').filter(x=>recordPhotos(x,'gallery').length).map(x=>'<button data-detail="gallery" data-id="'+esc(x.id)+'">'+photoMosaic(x,'gallery')+'<span>'+esc(x.title)+'</span></button>').join('')||'<p class="empty">Tiada gambar diterbitkan.</p>';
 for(const [id,value] of [['whatsapp-link',state.contact.whatsapp],['facebook-link',state.contact.facebook],['facebook-top',state.contact.facebook]]){const url=safeLink(value);$(id).hidden=!url;if(url)$(id).href=url;}
 $('year').textContent=new Date().getFullYear();
}
const dialog=$('modal');
function dialogOpen(html){$('modal-content').innerHTML=html;dialog.showModal()}
function closeDialog(){dialog.close()}
dialog.querySelector('.close-modal').onclick=closeDialog;
dialog.addEventListener('click',e=>{if(e.target===dialog){closeDialog();return}const photo=e.target.closest('.modal-photo');if(photo){const expanded=photo.classList.toggle('is-expanded');photo.setAttribute('aria-pressed',String(expanded));}});
$('public').addEventListener('click',e=>{let b=e.target.closest('[data-detail]');if(!b)return;const group=b.dataset.detail,item=state[group].find(x=>x.id===b.dataset.id);if(!item)return;const link=safeLink(item.link);dialogOpen('<h2>'+esc(item.title)+'</h2>'+modalPhotos(item,group)+(item.date?'<p class="date">'+esc(item.date)+'</p>':'')+(item.body?'<p class="article-full">'+richText(item.body)+'</p>':'')+(link?'<a class="button primary" href="'+esc(link)+'" target="_blank" rel="noopener">Lihat maklumat asal</a>':''));});
function setPortalStatus(message){$('portal-status').textContent=message||'';$('portal-status').hidden=!message}
const showError=e=>({ 'auth/popup-blocked':'Pelayar menyekat pop-up. Buka portal dalam Chrome/Safari dan benarkan pop-up.', 'auth/popup-closed-by-user':'Log masuk dibatalkan.', 'auth/unauthorized-domain':'Domain portal belum ditambah dalam Firebase Authentication.', 'permission-denied':'Akses tidak dibenarkan. Sila hubungi Super Admin.', 'unavailable':'Sambungan pangkalan data terganggu. Cuba lagi.' }[e?.code]||e?.message||'Ralat tidak diketahui.');
async function loadPublic(){
 if(!backend)return;
 try{
  const [home,contact,...groups]=await Promise.all([backend.fetchOne('settings','home'),backend.fetchOne('settings','contact'),...GROUPS.map(g=>backend.list(g))]);
  const next={home:home||clone(DEFAULT.home),contact:contact||{whatsapp:'',facebook:''}};
  GROUPS.forEach((g,i)=>next[g]=groups[i]);state=next;renderPublic();
  setPortalStatus(home?'':'Portal sedang disediakan oleh pihak persatuan.');
 }catch(e){setPortalStatus('Maklumat langsung tidak dapat dimuatkan. Sila cuba semula kemudian.');console.warn(e.code||e.message)}
}
const meta={
 home:['Pengurusan laman utama','Ubah tajuk sambutan, penerangan dan gambar utama.'],
 news:['Pengurusan berita','Terbitkan artikel, laporan komuniti dan gambar muka hadapan.'],
 notices:['Pengurusan pengumuman','Tambah makluman, edit maklumat atau simpan sebagai draf.'],
 activities:['Pengurusan aktiviti','Urus program dan arkib aktiviti komuniti. Sehingga 4 gambar bagi setiap rekod.'],
 members:['Pengurusan jawatankuasa','Kemaskini nama, jawatan serta foto AJK.'],
 gallery:['Pengurusan galeri','Muat naik sehingga 4 foto bagi setiap rekod galeri dan kemaskini kapsyen.'],
 contact:['Pengurusan pautan rasmi','Kemaskini saluran komunikasi persatuan.'],
 admins:['Akses pentadbir','Lantik atau nyahaktifkan pentadbir berdasarkan emel Google.']
};
const roleLabels={super_admin:'Super Admin',admin:'Admin Persatuan',editor:'Editor'};
const allowed=group=>role==='super_admin'||role==='admin'||role==='editor'&&['news','notices','activities','gallery'].includes(group);
const isAdminRoute=()=>location.hash==='#ruang-ajk';
function closeNav(){$('nav').classList.remove('open');$('menubtn').setAttribute('aria-expanded','false')}
function publicView(){
 document.body.classList.remove('admin-view');$('site-header').hidden=false;$('public').hidden=false;$('footer').hidden=false;
 $('admin').hidden=true;$('admin-login').hidden=true;closeNav();
}
function privateView(){
 document.body.classList.add('admin-view');$('site-header').hidden=true;$('public').hidden=true;$('footer').hidden=true;closeNav();
}
function showPublic(clearRoute=true){
 renderGeneration++;if(dialog.open)closeDialog();publicView();
 if(clearRoute&&isAdminRoute())history.replaceState(null,'',location.pathname+location.search+'#utama');
 window.scrollTo(0,0);
}
function showLogin(message=''){
 privateView();$('admin').hidden=true;$('admin-login').hidden=false;
 $('login-status').textContent=message;
 $('google-login').disabled=!backend||!!user;$('login-logout').hidden=!user;window.scrollTo(0,0);
}
async function showAdmin(){
 if(!role){showLogin(!configured?'Firebase belum disambungkan. Hubungi pembangun portal.':user?'Akaun Google anda belum diberikan akses. Hubungi Admin PKSDS.':'');return}
 privateView();$('admin-login').hidden=true;$('admin').hidden=false;
 $('admin-identity').innerHTML='<strong>'+esc(roleLabels[role])+'</strong>'+esc(user.email);
 document.querySelectorAll('[data-tab]').forEach(b=>b.hidden=!allowed(b.dataset.tab));
 if(!allowed(tab))tab=role==='editor'?'news':'home';
 $('seed-box').hidden=true;if(role==='super_admin'){try{const marker=await backend.fetchOne('settings','setup');$('seed-box').hidden=!!marker}catch(e){showToast(showError(e))}}
 renderAdmin();window.scrollTo(0,0)
}
function onRoute(){if(isAdminRoute())showAdmin();else if(document.body.classList.contains('admin-view'))showPublic(false)}
window.addEventListener('hashchange',onRoute);
$('adminopen').addEventListener('click',e=>{if(isAdminRoute()){e.preventDefault();showAdmin()}});
$('publicback').onclick=()=>showPublic();$('login-back').onclick=()=>showPublic();
$('menubtn').onclick=()=>{const yes=$('nav').classList.toggle('open');$('menubtn').setAttribute('aria-expanded',String(yes))};
$('nav').addEventListener('click',e=>{if(e.target.closest('a'))closeNav()});
$('adminnav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b&&allowed(b.dataset.tab)){tab=b.dataset.tab;renderAdmin()}});
async function logout(){try{await backend.logout();showPublic();showToast('Anda telah log keluar.')}catch(e){showToast(showError(e))}}
$('logout').onclick=logout;$('login-logout').onclick=logout;
$('google-login').onclick=async()=>{if(!backend)return;$('google-login').disabled=true;$('login-status').textContent='Sedang log masuk...';try{await backend.login()}catch(e){$('login-status').textContent=showError(e);$('google-login').disabled=false}};
$('seed-btn').onclick=async()=>{if(role!=='super_admin'||!confirm('Import rekod arkib asal PKSDS ke pangkalan data baharu?'))return;$('seed-btn').disabled=true;try{await backend.seed(DEFAULT);$('seed-box').hidden=true;showToast('Data asal berjaya diimport.');await loadPublic();renderAdmin()}catch(e){showToast(showError(e));}finally{$('seed-btn').disabled=false}};
function field(label,name,value='',type='text',required=false,max=180){return '<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" '+(required?'required':'')+'></label>'}
function textarea(label,name,value='',required=false,max=8000){
 const rich=['body','description'].includes(name),isBody=name==='body';
 const input='<label>'+esc(label)+'<textarea name="'+name+'" maxlength="'+max+'" rows="'+(isBody?12:5)+'" '+(rich?'style="min-height:'+(isBody?'280px':'125px')+';line-height:1.55" ':'')+(required?'required':'')+'>'+esc(value)+'</textarea></label>';
 if(!rich)return input;
 const hint=isBody?'Masukkan artikel penuh di sini. Kad berita hanya memaparkan ringkasan; pembaca boleh tekan Baca seterusnya.':'Penerangan ringkas muka hadapan (maksimum 1,000 aksara). Untuk artikel penuh, gunakan menu Berita → Tambah rekod.';
 return '<div class="rich-editor">'+input+'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px"><small>'+esc(hint)+'</small><small data-char-count style="white-space:nowrap;font-weight:650"></small></div><div role="group" aria-label="Format teks" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:7px"><button type="button" class="button outline" data-format="bold" aria-label="Tebalkan teks"><strong>B</strong>&nbsp; Tebal</button><button type="button" class="button outline" data-format="italic" aria-label="Condongkan teks"><em>I</em>&nbsp; Italic</button></div><small>Pilih teks dan tekan butang format. Pautan web menjadi pautan boleh klik.</small><details style="margin-top:8px"><summary style="cursor:pointer;color:var(--green);font-weight:650">Pratonton teks</summary><div data-rich-preview style="border:1px solid var(--line);border-radius:8px;padding:12px;margin-top:6px;overflow-wrap:anywhere;font-weight:400"></div></details></div>';
}
function bindRichEditor(form){
 form.querySelectorAll('.rich-editor').forEach(editor=>{
  const input=editor.querySelector('textarea'),preview=editor.querySelector('[data-rich-preview]'),count=editor.querySelector('[data-char-count]');
  const update=()=>{
   preview.innerHTML=richText(input.value);
   count.textContent=input.value.length.toLocaleString('ms-MY')+' / '+input.maxLength.toLocaleString('ms-MY')+' aksara';
   count.style.color=input.value.length>=input.maxLength?'#a04434':'';
  };
  input.addEventListener('input',update);update();
  input.addEventListener('paste',e=>{
   const pasted=e.clipboardData?.getData('text/plain');
   if(pasted==null)return;
   const length=input.value.length-(input.selectionEnd-input.selectionStart)+pasted.replace(/\r\n?/g,'\n').length;
   if(length>input.maxLength){
    e.preventDefault();
    showToast(input.name==='description'?'Terlalu panjang untuk muka hadapan. Gunakan menu Berita untuk artikel penuh.':'Teks melebihi had '+input.maxLength.toLocaleString('ms-MY')+' aksara. Pendekkan artikel dahulu.');
   }
  });
  editor.querySelectorAll('[data-format]').forEach(button=>{
   button.addEventListener('mousedown',e=>e.preventDefault());
   button.addEventListener('click',()=>{
    const start=input.selectionStart,end=input.selectionEnd;
    const marker=button.dataset.format==='bold'?'**':'*',label=button.dataset.format==='bold'?'teks tebal':'teks italic';
    const selected=input.value.slice(start,end)||label;
    const replacement=marker+selected+marker;
    if(input.value.length-(end-start)+replacement.length>input.maxLength){showToast('Teks melebihi had aksara.');return}
    input.setRangeText(replacement,start,end,'select');input.focus();
    input.setSelectionRange(start+marker.length,start+marker.length+selected.length);update();
   });
  });
 });
}
function imgField(src,label='Gambar',slot=1,multi=false){
 const safe=safeImg(src),name='imageUpload'+(slot===1?'':slot);
 return '<div class="photo-slot"><label>'+esc(label)+'<input type="file" accept="image/jpeg,image/png,image/webp" name="'+name+'">'+(multi?'':'<small>JPG, PNG atau WebP. Sistem mengecilkan gambar secara automatik untuk menjimatkan kuota.</small>')+'</label><img class="previewimg" '+(safe?'src="'+esc(safe)+'"':'hidden')+' alt="Pratonton gambar '+slot+'">'+(multi&&safe?'<label class="remove-photo"><input type="checkbox" name="removePhoto'+slot+'"> Buang gambar ini</label>':'')+'</div>';
}
function multiImgFields(item){
 return '<div class="photo-fields" data-multi-photos><strong>Gambar (maksimum 4)</strong><small>Pilih JPG, PNG atau WebP. Gambar pertama menjadi muka hadapan. Gambar lama dikekalkan kecuali diganti atau dibuang.</small><div class="photo-input-grid">'+PHOTO_KEYS.map((k,i)=>imgField(item[k],'Gambar '+(i+1)+(i===0?' (utama)':''),i+1,true)).join('')+'</div></div>';
}
async function readImage(file){
 if(!file)return null;if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Pilih JPG, PNG atau WebP sahaja.');if(file.size>16*1024*1024)throw Error('Saiz fail asal maksimum 16 MB.');
 let bmp=await createImageBitmap(file);
 try{
  // Firestore stores small JPEG thumbnails as text, with a conservative maximum size.
  // Scale gradually until compressed payload is below 180 KB (including base64).
  for(let resolution of [1000,850,700,550,450,360]){
   let scale=Math.min(1,resolution/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(bmp.width*scale));c.height=Math.max(1,Math.round(bmp.height*scale));
   let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
   for(let quality of [.73,.60,.48,.36]){let v=c.toDataURL('image/jpeg',quality);if(v.length<=180000)return v}
  }
  throw Error('Gambar masih terlalu besar. Cuba fail lain.');
 }finally{bmp.close()}
}
function bindPreview(form){
 form.querySelectorAll('.photo-slot').forEach(slot=>{
  const input=slot.querySelector('input[type=file]'),preview=slot.querySelector('.previewimg'),remove=slot.querySelector('input[type=checkbox]'),original=preview.getAttribute('src')||'';
  let generation=0;
  function display(src){if(src){preview.src=src;preview.hidden=false}else{preview.removeAttribute('src');preview.hidden=true}}
  input.onchange=async()=>{
   const gen=++generation;
   if(remove)remove.checked=false;
   if(!input.files[0]){display(original);return}
   try{const v=await readImage(input.files[0]);if(gen===generation)display(v||original)}
   catch(err){if(gen===generation){input.value='';display(original);showToast(showError(err))}}
  };
  if(remove)remove.onchange=()=>{generation++;input.value='';display(remove.checked?'':original)};
 });
}
function formSubmit(form,cb){
 bindPreview(form);bindRichEditor(form);form.onsubmit=async e=>{
  e.preventDefault();let b=form.querySelector('[type=submit]');b.disabled=true;
  try{
   const f=new FormData(form),pics=[],multi=!!form.querySelector('[data-multi-photos]');
   for(let i=0;i<(multi?4:1);i++){const file=f.get('imageUpload'+(i?i+1:''));pics.push(file&&file.size?await readImage(file):null)}
   await cb(f,pics[0],pics)
  }catch(e){showToast(showError(e))}finally{b.disabled=false}
 };
}
function formEnd(label='Simpan & terbitkan'){return '<div class="formactions"><button type="submit" class="button primary">'+esc(label)+'</button></div></form>'}
async function refreshAfterWrite(){showToast('Perubahan berjaya disimpan ke pangkalan data.');await loadPublic();renderAdmin()}
async function renderAdmin(){
 if(!allowed(tab)||$('admin').hidden)return;
 let generation=++renderGeneration,group=tab,target=$('admin-content');
 $('admin-title').textContent=meta[group][0];$('admin-subtitle').textContent=meta[group][1];
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.tab===group));
 target.innerHTML='<div class="loading">Memuatkan kandungan...</div>';
 try{
  if(group==='home'||group==='contact'){
   let data=await backend.fetchOne('settings',group);if(generation!==renderGeneration)return;
   adminRecord=data;const h=data||clone(DEFAULT[group]);
   if(group==='home'){
    target.innerHTML='<form class="formcard" id="settingsform"><h3>Kandungan muka hadapan</h3><div class="fields">'+field('Tajuk utama','title',h.title,'text',true)+textarea('Penerangan','description',h.description,true,1000)+imgField(h.image,'Foto utama')+field('Kapsyen foto','caption',h.caption)+'</div>'+formEnd();
    formSubmit($('settingsform'),async(f,pic)=>{let n={title:f.get('title').trim(),description:f.get('description').trim(),caption:f.get('caption').trim(),image:pic||h.image};if(!n.title||!n.description)throw Error('Tajuk dan penerangan diperlukan.');await backend.save('settings','home',n,data?.rev||0);await refreshAfterWrite()});
   }else{
    target.innerHTML='<form class="formcard" id="settingsform"><h3>Pautan komunikasi</h3><div class="fields">'+field('Pautan WhatsApp Setiausaha','whatsapp',h.whatsapp,'url',false,2048)+field('Pautan Facebook SDS','facebook',h.facebook,'url',false,2048)+'</div>'+formEnd();
    formSubmit($('settingsform'),async f=>{const n={whatsapp:f.get('whatsapp').trim(),facebook:f.get('facebook').trim()};if(Object.values(n).some(x=>x&&!safeLink(x)))throw Error('Gunakan pautan HTTP atau HTTPS.');await backend.save('settings','contact',n,data?.rev||0);await refreshAfterWrite()});
   }return;
  }
  const rows=await backend.list(group,true,role);if(generation!==renderGeneration)return;adminRows=rows;
  if(group==='admins'){renderAccess(rows);return}
  let count=rows.length;
  target.innerHTML='<div class="admin-listhead"><h3>'+count+' rekod'+(count>=100?' (had paparan)':'')+'</h3><button class="button primary" id="newrecord">+ Tambah rekod</button></div><div class="adminlist">'+(count?rows.map(x=>'<div class="adminrow">'+(safeImg(x.image)?'<img class="listimg" src="'+esc(safeImg(x.image))+'" alt="">':'')+'<div class="info"><strong>'+esc(x.title||x.name)+'</strong><small>'+esc(x.role||x.date||'')+(multiPhotos(group)?' · '+recordPhotos(x,group).length+' gambar':'')+'</small><span class="state-pill '+(x.published===false?'draft':'')+'">'+(x.published===false?'Draf':'Diterbitkan')+'</span></div><button data-edit="'+esc(x.id)+'">Edit</button><button class="delete" data-delete="'+esc(x.id)+'">Padam</button></div>').join(''):'<p class="empty">Belum ada rekod.</p>')+'</div>';
  $('newrecord').onclick=()=>editor(group,null);
  target.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editor(group,rows.find(x=>x.id===b.dataset.edit)));
  target.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{let x=rows.find(i=>i.id===b.dataset.delete);if(!x||!confirm('Padam rekod "'+(x.title||x.name)+'" daripada portal?'))return;b.disabled=true;try{await backend.remove(group,x.id,x.rev);await refreshAfterWrite()}catch(e){showToast(showError(e));b.disabled=false}});
 }catch(e){if(generation===renderGeneration)target.innerHTML='<div class="formcard"><p class="danger-text">'+esc(showError(e))+'</p><button id="reloadadmin" class="button outline">Cuba lagi</button></div>';const b=$('reloadadmin');if(b)b.onclick=renderAdmin}
}
function editor(group,record){
 if(!allowed(group))return;
 let x=record||{id:crypto.randomUUID(),published:true,image:'',rev:0,sort:Date.now()},edit=!!record,content='';
 if(group==='members')content=field('Nama penuh','name',x.name,'text',true,160)+field('Jawatan','role',x.role,'text',true,120)+imgField(x.image,'Gambar AJK (pilihan)');
 else if(group==='gallery')content=field('Kapsyen galeri','title',x.title,'text',true,160)+multiImgFields(x);
 else content=field('Tajuk','title',x.title,'text',true)+field('Kategori','category',x.category,'text',true,60)+field('Tarikh / label tarikh','date',x.date,'text',false,80)+textarea(group==='news'?'Artikel penuh':'Keterangan','body',x.body,true)+(group==='activities'?multiImgFields(x):group==='news'?imgField(x.image,'Gambar muka hadapan (pilihan)'):'')+field('Pautan maklumat lanjut (pilihan)','link',x.link,'url',false,2048);
 content+='<label>Status penerbitan<select name="published"><option value="yes" '+(x.published!==false?'selected':'')+'>Terbitkan di portal</option><option value="no" '+(x.published===false?'selected':'')+'>Draf (sorok daripada umum)</option></select></label>';
 dialogOpen('<h2>'+(edit?'Edit rekod':'Tambah rekod')+'</h2><form id="recordform"><div class="fields">'+content+'</div><div class="formactions"><button type="button" class="button outline" id="cancelrecord">Batal</button><button class="button primary" type="submit">Simpan</button></div></form>');
 $('cancelrecord').onclick=closeDialog;
 formSubmit($('recordform'),async(f,pic,pics)=>{let n={...x};for(const k of ['name','role','title','category','date','body','link'])if(f.has(k))n[k]=String(f.get(k)).trim();n.published=f.get('published')==='yes';if(multiPhotos(group))applyPhotoSlots(n,pics,f);else if(pic)n.image=pic;
 if(group==='gallery'&&!n.image)throw Error('Sila pilih gambar untuk galeri.');
 if(group==='members'&&(!n.name||!n.role)||group!=='members'&&(!n.title)||['news','notices','activities'].includes(group)&&(!n.category||!n.body))throw Error('Sila lengkapkan medan wajib.');
 if(n.link&&!safeLink(n.link))throw Error('Gunakan pautan HTTP atau HTTPS.');
 await backend.save(group,x.id,n,x.rev||0);closeDialog();await refreshAfterWrite()});
}
function renderAccess(rows){
 const target=$('admin-content'),isOwner=role==='super_admin';
 const roleOptions=current=>(isOwner?'<option value="admin" '+(current==='admin'?'selected':'')+'>Admin Persatuan</option>':'')+'<option value="editor" '+(current==='editor'?'selected':'')+'>Editor</option>';
 const manageable=x=>x.role!=='super_admin'&&(isOwner||x.role==='editor');
 target.innerHTML='<form class="formcard" id="inviteform"><h3>'+ (isOwner?'Lantik pentadbir baharu':'Lantik Editor baharu')+'</h3><div class="fields">'+field('Emel Google','email','','email',true,160)+'<label>Peranan<select name="role">'+roleOptions('editor')+'</select></label></div>'+formEnd('Berikan akses')+'<div class="adminlist">'+(rows.length?rows.map(x=>'<div class="adminrow"><div class="info"><strong>'+esc(x.id)+'</strong><small>'+esc(roleLabels[x.role]||x.role)+' · '+(x.active?'Aktif':'Tidak aktif')+'</small></div>'+(manageable(x)?'<button data-roleedit="'+esc(x.id)+'">Ubah akses</button>':'<span class="state-pill">Pemilik</span>')+'</div>').join(''):'<p class="empty">Belum ada Editor.</p>')+'</div><p class="muted">'+(isOwner?'Super Admin utama hanya diurus melalui Firebase Console.':'Admin PKSDS boleh melantik atau nyahaktifkan Editor. Akses Admin Persatuan dan Super Admin dilindungi.')+' Emel akses tidak dipaparkan kepada pelawat.</p>';
 formSubmit($('inviteform'),async f=>{
  let email=f.get('email').trim().toLowerCase(),nextRole=f.get('role');if(rows.some(x=>x.id===email))throw Error('Akaun ini sudah ada. Pilih Ubah akses.');
  if(!isOwner&&nextRole!=='editor')throw Error('Admin PKSDS hanya boleh melantik Editor.');
  await backend.assignRole(email,nextRole,true,0);showToast('Akses disimpan. AJK boleh log masuk melalui Google.');renderAdmin();
 });
 target.querySelectorAll('[data-roleedit]').forEach(b=>b.onclick=()=>{
  const x=rows.find(r=>r.id===b.dataset.roleedit);if(!x||!manageable(x))return;
  dialogOpen('<h2>Ubah akses</h2><p>'+esc(x.id)+'</p><form id="roleform"><div class="fields"><label>Peranan<select name="role">'+roleOptions(x.role)+'</select></label><label>Status<select name="active"><option value="yes" '+(x.active?'selected':'')+'>Aktif</option><option value="no" '+(!x.active?'selected':'')+'>Tidak aktif (tarik balik akses)</option></select></label></div>'+formEnd('Simpan akses'));
  formSubmit($('roleform'),async f=>{const nextRole=f.get('role');if(!isOwner&&nextRole!=='editor')throw Error('Admin PKSDS hanya boleh mengurus Editor.');await backend.assignRole(x.id,nextRole,f.get('active')==='yes',x.rev);closeDialog();showToast('Akses dikemas kini.');renderAdmin()});
 });
}
async function initialize(){
 renderPublic();
 if(isAdminRoute())showAdmin();
 if(!configured){setPortalStatus('Pratonton kandungan arkib PKSDS — pangkalan data belum disambungkan.');return;}
 try{
  // Avoid showing historical data as if it is current once live configuration is installed.
  GROUPS.forEach(g=>state[g]=[]);state.contact={whatsapp:'',facebook:''};renderPublic();
  setPortalStatus('Memuatkan maklumat komuniti...');
  const {createBackend}=await import('./firebase-store.js');backend=createBackend(firebaseConfig);
  backend.onAuth(async next=>{
   const gen=++authGeneration;if(stopRole)stopRole();stopRole=null;user=next;role=null;
   if(!next){if(!$('admin').hidden||!$('admin-login').hidden)showLogin();return;}
   try{
    const grant=await backend.getRole(next);if(gen!==authGeneration)return;role=grant?.role||null;
    if(!$('admin-login').hidden||!$('admin').hidden)showAdmin();
    stopRole=backend.watchRole(next,value=>{
      if(gen!==authGeneration)return;
      const previous=role;role=value?.role||null;
      if(previous!==role&&(!$('admin').hidden||!$('admin-login').hidden)){renderGeneration++;if(dialog.open)closeDialog();showAdmin()}
    },e=>{if(gen===authGeneration){role=null;if(!$('admin').hidden)showLogin(showError(e))}});
   }catch(e){if(gen===authGeneration&&!$('admin-login').hidden)showLogin(showError(e))}
  });
  await loadPublic();
 }catch(e){setPortalStatus('Sambungan Firebase belum berjaya. Hubungi pembangun portal.');console.warn(e.code||e.message)}
}
initialize();
