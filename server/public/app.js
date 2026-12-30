await (async()=>{
const icons={
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',truck:'<path d="M2 5h13v12H2zM15 9h4l3 4v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 bag:'<path d="M4 8h16l1 13H3zM9 10V6a3 3 0 0 1 6 0v4"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-2a8 8 0 0 1 16 0v2"/>',
 file:'<path d="M5 2h10l4 4v16H5zM14 2v5h5M8 12h8M8 16h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',next:'<path d="m15 5-7 7 7 7"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 pill:'<path d="M7 20a5 5 0 0 1-3-8l8-8a5 5 0 0 1 7 7l-8 8a5 5 0 0 1-4 1zm2-12 7 7"/>',
 drop:'<path d="M12 2c2 4 7 8 7 13a7 7 0 0 1-14 0c0-5 5-9 7-13z"/>',
 case:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V4h8v3m-4 4v6m-3-3h6"/>',
 heart:'<path d="M12 21 4 13c-7-7 3-13 8-6 5-7 15-1 8 6z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`;
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('ar',{maximumFractionDigits:2}).format(value/100)+' ر.ي';
const orderNo=id=>'#'+String(id).padStart(4,'0');
const states={pending:'بانتظار المراجعة',ready:'جاهز للتعيين',assigned:'مع وكيل التوصيل',delivering:'في الطريق',delivered:'تم التسليم',cancelled:'ملغي'};
const roles={customer:'العميل',admin:'الإدارة',agent:'مندوب التوصيل'};
let user=null, products=[], orders=[], admin={}, paymentMethods=[], uiConfig={}, serviceConfig={}, accessConfig={}, adminUsers=[], uiBlocks=[], page='home', tab='operations', filter='all', query='', orderFilter='all', toastTimer, afterLogin, lastCustomerReport=null, accountingData=null, notificationConfig=null, notificationItems=[], alertItems=[], assistantHistory=[], employeePortal=false, pharmacyPortal=false;
const cart=new Map();
function notify(message){
  $('toast').textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').textContent='',3600);
}
async function api(path, method='GET', payload){
  const res=await fetch('/api/'+path,{method,...(payload===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})});
  const data=await res.json();
  if(!res.ok) throw new Error(data.error);
  return data;
}
const button=(label,act,cls='btn',extra='')=>`<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const field=(label,name,type='text',attrs='')=>`<label class="field">${label}<input name="${name}" type="${type}" ${attrs}></label>`;
const submit=label=>`<button class="btn" type="submit">${label}</button>`;
let categories=[{id:0,slug:'all',name:'كل الأقسام',symbol:'grid'}];
const categoryName=key=>{const c=categories.find(x=>x.slug===key);if(!c)return key;const p=categories.find(x=>x.id===c.parent_id);return p&&p.slug!=='market'?p.name+' / '+c.name:c.name;};
const capsForTab={operations:'dashboard.view',orders:'orders.view',delivery:'orders.manage',inventory:'catalog.manage',categories:'catalog.manage',customers:'customers.manage',pharmacies:'pharmacies.manage',agents:'staff.manage',payments:'payments.manage','payment-methods':'payments.manage',accounting:'accounting.view',notifications:'notifications.manage','notification-settings':'notifications.manage','ui-settings':'ui.manage','ui-builder':'ui.manage','service-settings':'services.manage',permissions:'staff.manage'};
const canManage=cap=>user?.is_owner||user?.role==='admin'&&(user.permissions_json==='*'||(()=>{try{const p=JSON.parse(user.permissions_json||'[]');return p.includes(cap)||cap==='orders.view'&&p.includes('orders.manage')||cap==='accounting.view'&&p.includes('accounting.manage')||cap==='catalog.manage'&&p.includes('catalog.import');}catch{return false;}})());
const canSeeTab=key=>user?.role==='admin'?canManage(capsForTab[key]||'dashboard.view'):user?.role==='agent'?key==='orders'&&(accessConfig.agent_can_orders_view!==false):false;
const permissionListUi=raw=>{try{return JSON.parse(raw||'[]');}catch{return [];}};
const priceFor=p=>user?.account_type==='pharmacy'?(p.display_price??p.wholesale_price??0):p.price;
const searchKey=value=>value.toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/ى/g,'ي').replace(/ة/g,'ه');
function shell(){
  document.documentElement.style.setProperty('--green',uiConfig.ui_accent||'#087b68');
  document.body.dataset.layout=uiConfig.ui_layout||'cards';
  $('top-note').innerHTML=serviceConfig.feature_delivery==='0'?'خدمات الصيدلية الإلكترونية':icon('truck')+' توصيل الأدوية والمستلزمات إلى باب منزلك';
  $('portal').innerHTML=icon('user')+' دخول الموظفين';
  $('pharmacy-portal').innerHTML=icon('case')+' بوابة الصيدليات';
  $('portal').style.display=user?'none':'';
  $('pharmacy-portal').style.display=user||serviceConfig.feature_wholesale==='0'?'none':'';
  $('portal').dataset.act='employee-login';
  $('pharmacy-portal').dataset.act='pharmacy-login';
  $('assistant-launcher').style.display=user&&user.role==='customer'&&user.account_type==='customer'&&serviceConfig.feature_ai!=='0'?'':'none';
  const pharmacyUser=user?.account_type==='pharmacy',catalogView=!user || (user.role==='customer'&&!pharmacyUser);
  const shoppingView=catalogView||pharmacyUser;
  const nav=catalogView?[['catalog','الأصناف'],...(user?[['orders','تتبع الطلب']]:[])]:pharmacyUser?[...(serviceConfig.feature_wholesale==='0'?[]:[['wholesale','طلبات الجملة']]),['orders','طلباتي']]:[['workspace',user.role==='admin'?'لوحة الإدارة':'طلبات التوصيل']];
  $('nav').innerHTML=nav.map(([act,label])=>button(label,act,page===act?'selected':'')).join('');
  const count=[...cart.values()].reduce((a,b)=>a+b,0);
  $('head-actions').innerHTML=button(icon('user')+`<span>${user?esc(user.name):'دخول'}</span>`,user?'account':'login','icon-button')
    +(shoppingView?button(icon('bag')+`<span>السلة</span><span class="count">${count}</span>`,'cart','icon-button'):'');
}
function home(){
  const services=(uiConfig.ui_blocks||[]).filter(b=>b.surface==='customer'&&b.visible).map(b=>[icon(b.icon),`<strong>${esc(b.title)}</strong><small>${esc(b.description)}</small>`,b.action]).filter(([,,act])=>({prescription:serviceConfig.feature_prescription!=='0','medicine-photo':serviceConfig.feature_photo_search!=='0',named:serviceConfig.feature_named_order!=='0',catalog:serviceConfig.feature_catalog!=='0'}[act]??true));
  const title=uiConfig.ui_hero_title||'صحتك أقرب مما تتخيّل.',subtitle=uiConfig.ui_hero_subtitle||'ابحث عن دوائك أو أرسل وصفتك واطلب التوصيل إلى منزلك.';
  $('main').innerHTML=`<section class="hero" aria-labelledby="hero-title">
    <div class="hero-art" aria-hidden="true"></div><div class="hero-content">
    <div class="hero-label">${icon('case')} صيدليتك الإلكترونية</div>
    <h1 id="hero-title">${esc(title)}</h1>
    <p>${esc(subtitle)}</p>
    ${serviceConfig.feature_catalog!=='0'?`<form id="search-form" class="search">${icon('search')}<input id="search-input" aria-label="ابحث باسم الدواء" autocomplete="off" placeholder="اكتب اسم الدواء أو المادة الفعالة…" value="${esc(query)}"><button class="btn" type="submit">بحث</button></form><div id="search-suggestions" class="suggestions"></div>`:''}
    </div></section>
    <section class="customer-shortcuts" aria-labelledby="order-methods-title">
      <div class="home-section-heading"><div><span class="home-eyebrow">ابدأ طلبك بسهولة</span><h2 id="order-methods-title">اختر طريقة الطلب</h2></div><span class="home-hint">خدمات سريعة</span></div>
      <div class="service-grid customer-service-grid">${services.map(([symbol,content,act])=>button(`<span class="quick-icon">${symbol}</span><span class="service-copy">${content}</span><span class="end">${icon('next')}</span>`,act,'quick service-card')).join('')}</div>
    </section>
    <section class="customer-main-links" aria-labelledby="main-links-title">
      <div class="home-section-heading"><div><span class="home-eyebrow">كل ما تحتاجه في مكان واحد</span><h2 id="main-links-title">الخدمات الرئيسية</h2></div></div>
      <div class="main-link-grid">
        ${button(`<span class="main-link-icon">${icon('case')}</span><span><strong>الصيدليات</strong><small>دخول حساب الصيدلية</small></span><span class="end">${icon('next')}</span>`,'pharmacy-login','main-link-card')}
        ${button(`<span class="main-link-icon">${icon('clock')}</span><span><strong>الطلبات</strong><small>تابع طلباتك وحالتها</small></span><span class="end">${icon('next')}</span>`,'orders','main-link-card')}
        ${button(`<span class="main-link-icon">${icon('pill')}</span><span><strong>الأدوية</strong><small>تصفح وابحث عن الأدوية</small></span><span class="end">${icon('next')}</span>`,'catalog','main-link-card')}
        ${button(`<span class="main-link-icon">${icon('file')}</span><span><strong>الوصفات</strong><small>أرسل وصفتك للصيدلية</small></span><span class="end">${icon('next')}</span>`,'prescription','main-link-card')}
      </div>
    </section>
    ${serviceConfig.feature_catalog!=='0'?`<section id="catalog" aria-labelledby="catalog-title"><div class="section-head"><h2 id="catalog-title">الأدوية والمستلزمات</h2>${button('عرض السلة','cart','btn soft')}</div>
    <div id="chips" class="chips"></div><div id="product-grid" class="grid" aria-live="polite"></div></section>`:''}`;
  renderProducts();
}
function wholesaleHome(){
  $('main').innerHTML=`<section class="wholesale-hero"><div><span class="eyebrow">بوابة الصيدليات</span><h1>توريد الجملة لصيدليتك</h1><p>${esc(user.business_name||user.name)} · أسعار خاصة · طلبات ومتابعة تسليم من حساب واحد</p></div><div class="wholesale-badge">🏥</div></section>
    <div class="wholesale-notice">الدفع متاح نقدًا عند الاستلام أو نقدًا قبل خروج الطلب للتوصيل. تظهر أسعار الجملة التي اعتمدتها الإدارة.</div>
    <form id="search-form" class="search wholesale-search">${icon('search')}<input id="search-input" aria-label="ابحث باسم الصنف" autocomplete="off" placeholder="ابدأ بكتابة اسم الصنف…" value="${esc(query)}"><button class="btn" type="submit">بحث</button></form><div id="search-suggestions" class="suggestions"></div>
    <section id="catalog"><div class="section-head"><h2>كتالوج الجملة</h2>${button('عرض السلة','cart','btn soft')}</div><div id="chips" class="chips"></div><div id="product-grid" class="grid"></div></section>`;
  renderProducts();
}
function renderProducts(){
  if(!$('product-grid'))return;
  const children=categories.filter(c=>c.parent_id),opts=[['all','كل الأقسام'],...children.map(c=>[c.slug,c.name])];
  $('chips').innerHTML=`<label class="category-picker">تصفّح حسب المجموعة<select id="category-filter">${opts.map(([slug,name])=>`<option value="${esc(slug)}" ${filter===slug?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
  const term=searchKey(query.trim());
  const underFilter=p=>{if(filter==='all')return true;let c=categories.find(x=>x.slug===p.category);while(c){if(c.slug===filter)return true;c=categories.find(x=>x.id===c.parent_id);}return false;};
  const list=products.filter(p=>underFilter(p)&&searchKey(p.name+' '+p.english+' '+(p.generic_name||'')+' '+(p.brand||'')+' '+(p.strength||'')+' '+categoryName(p.category)).includes(term));
  $('product-grid').innerHTML=list.length?list.map(p=>`<article class="product">
    <div class="product-art art${Number(p.image)}" aria-hidden="true"></div><div class="product-info"><h3>${esc(p.name)}</h3><p lang="en" dir="ltr">${esc(p.english)}</p><div class="product-meta">${p.brand?`<span>${esc(p.brand)}</span>`:''}${p.generic_name?`<span>${esc(p.generic_name)}</span>`:''}${p.strength?`<span>${esc(p.strength)}</span>`:''}${p.dosage_form?`<span>${esc(p.dosage_form)}</span>`:''}</div>
    <div class="product-bottom"><strong>${money(priceFor(p))}</strong>${button(p.stock?icon('plus'):'نفد','add','btn soft add',`data-id="${p.id}" aria-label="إضافة ${esc(p.name)} إلى السلة" ${p.stock?'':'disabled'}`)}</div></div></article>`).join(''):'<div class="empty">لم نجد منتجات بهذا الاسم. جرّب اسمًا آخر أو اطلب الدواء بالاسم.</div>';
}
function medicineSuggestions(value,target,container){
  if(!container)return;const term=searchKey((value||'').trim());
  if(term.length<1){container.innerHTML='';return;}
  const matches=products.filter(p=>searchKey(p.name+' '+p.english+' '+categoryName(p.category)).includes(term)).slice(0,7);
  container.innerHTML=matches.map(p=>`<button type="button" class="suggestion" data-act="choose-medicine" data-id="${p.id}" data-target="${target}"><span>${esc(p.name)} <small>${esc(categoryName(p.category))}</small></span><strong>${money(priceFor(p))}</strong></button>`).join('')||'<div class="suggestion muted">لا يوجد صنف مطابق؛ يمكنك إرسال الاسم للمراجعة.</div>';
}
function render(){
  shell();
  if(page==='home'||page==='catalog') home();
  else if(page==='wholesale') wholesaleHome();
  else workspace();
}
async function go(next){
  if(next==='orders'&&!user){ login(false,()=>go('orders')); return; }
  if(next==='workspace'&&!user){ login();return; }
  if(next==='wholesale'&&!user){login(false,null,false,true);return;}
  if(user?.account_type==='pharmacy'&&['home','catalog','workspace'].includes(next)) next='wholesale';
  if(user?.role==='customer'&&user.account_type!=='pharmacy'&&next==='workspace') next='home';
  if(user&&user.role!=='customer'&&['home','catalog','orders','wholesale'].includes(next)) next='workspace';
  if(user?.account_type!=='pharmacy'&&next==='wholesale') next='home';
  if(next==='orders'&&user.role!=='customer') next='workspace';
  if(user?.account_type==='pharmacy'&&next==='wholesale'&&serviceConfig.feature_wholesale==='0'){notify('خدمة طلبات الجملة متوقفة حاليًا.');next='orders';}
  if(user?.role==='admin'&&!canSeeTab(tab)){tab=['operations','orders','delivery','inventory','categories','customers','pharmacies','agents','payments','payment-methods','accounting','notifications','notification-settings','ui-settings','service-settings','permissions'].find(canSeeTab)||'orders';}
  page=next;
  if(next==='workspace'||next==='orders'){
    const mayReadOrders=user.role==='admin'?canManage('orders.view'):user.role==='agent'?canSeeTab('orders'):true;
    const requests=[mayReadOrders?api('orders'):Promise.resolve([])];
    if(user.role==='admin') requests.push(api('admin'));
    [orders,admin={}]=await Promise.all(requests);
    if(user.role==='admin'){categories=admin.categories;paymentMethods=admin.paymentMethods;}
    if(user.role==='admin'&&tab==='accounting') accountingData=await api('accounting');
    if(user.role==='admin'&&tab==='operations'&&canManage('notifications.manage')) [alertItems,notificationItems]=await Promise.all([api('alerts'),api('notifications')]);
    else if(user.role==='admin'&&tab==='operations'){alertItems=[];notificationItems=[];}
    if(user.role==='admin'&&tab==='notifications') notificationItems=await api('notifications');
    if(user.role==='admin'&&tab==='notification-settings') notificationConfig=await api('notifications/settings');
    if(user.role==='admin'&&tab==='ui-settings') uiConfig=await api('ui-settings');
    if(user.role==='admin'&&tab==='ui-builder') uiBlocks=await api('ui-blocks');
    if(user.role==='admin'&&tab==='service-settings') serviceConfig=await api('service-settings');
    if(user.role==='admin'&&tab==='permissions'){[accessConfig,adminUsers]=await Promise.all([api('access-settings'),api('admin-users')]);}
  }
  if(next==='home'||next==='catalog'||next==='wholesale') [products,categories,paymentMethods]=await Promise.all([api('products'),api('categories'),api('payment-methods')]);
  render();
  if(next==='catalog') $('catalog').scrollIntoView({behavior:'smooth'});
  else window.scrollTo(0,0);
}
function modal(title, body){
  $('dialog').innerHTML=`<div class="modal"><header><h2 id="dialog-title">${title}</h2>${button(icon('close'),'close','icon-button','aria-label="إغلاق"')}</header>${body}</div>`;
  if(!$('dialog').open) $('dialog').showModal();
}
function form(kind,content,label){
  return `<form data-kind="${kind}">${content}<p class="error" role="alert"></p>${submit(label)}</form>`;
}
function locationFields(latitude=null,longitude=null){
  if(serviceConfig.feature_location==='0')return '';
  const link=latitude!==null&&longitude!==null?`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`:'';
  return `<div class="location-picker"><div class="location-actions">${button('تحديد موقعي الحالي','locate','btn line')}${latitude!==null&&longitude!==null?`<a class="btn soft" data-map-link href="${link}" target="_blank" rel="noopener">عرض الموقع على الخريطة ↗</a>`:'<a class="btn soft" data-map-link hidden target="_blank" rel="noopener">عرض الموقع على الخريطة ↗</a>'}</div>
    <p class="muted" data-location-status>${latitude!==null&&longitude!==null?'تم حفظ إحداثيات الموقع.':'الموقع اختياري. استخدم GPS أو الصق إحداثيات/رابط موقع من الخريطة.'}</p>
    <label class="field">إحداثيات أو رابط الموقع (اختياري)<input name="location_text" data-location-text autocomplete="off" placeholder="مثل: 15.3694, 44.1910 أو رابط OpenStreetMap"></label>
    <input type="hidden" name="latitude" value="${latitude??''}" data-latitude><input type="hidden" name="longitude" value="${longitude??''}" data-longitude></div>`;
}
function setLocation(formEl,latitude,longitude){
  if(!formEl||!Number.isFinite(latitude)||!Number.isFinite(longitude))return;
  const lat=latitude.toFixed(6),lon=longitude.toFixed(6),latInput=formEl.querySelector('[data-latitude]'),lonInput=formEl.querySelector('[data-longitude]'),text=formEl.querySelector('[data-location-text]'),link=formEl.querySelector('[data-map-link]'),status=formEl.querySelector('[data-location-status]');
  if(latInput)latInput.value=lat;if(lonInput)lonInput.value=lon;if(text)text.value=lat+', '+lon;
  if(link){link.href=`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;link.hidden=false;}
  if(status)status.textContent='إحداثيات الموقع: '+lat+', '+lon;
}
function parseLocation(value){
  const raw=String(value||'').trim();if(!raw)return null;let lat,lon;
  try{const url=new URL(raw);lat=Number(url.searchParams.get('mlat'));lon=Number(url.searchParams.get('mlon'));if(Number.isFinite(lat)&&Number.isFinite(lon))return [lat,lon];const match=url.hash.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);if(match)return [Number(match[1]),Number(match[2])];}catch{}
  const pair=raw.match(/(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/);if(!pair)return null;lat=Number(pair[1]);lon=Number(pair[2]);return lat>=-90&&lat<=90&&lon>=-180&&lon<=180?[lat,lon]:null;
}
function login(register=false,next,employees=false,pharmacies=false){
  employeePortal=employees;
  pharmacyPortal=pharmacies;
  if(next) afterLogin=next;
  const visibleRoles=employees?Object.entries(roles).filter(([id])=>['admin','agent'].includes(id)):pharmacies?[]:[['customer','العميل']];
  modal(register?'إنشاء حساب عميل':employees?'دخول الموظفين':pharmacies?'دخول الصيدليات':'دخول العميل',`<p class="muted">${employees?'بوابة الإدارة ومندوبي التوصيل.':pharmacies?'استخدم بيانات حساب الصيدلية الذي أنشأته الإدارة.':'بوابة العملاء والطلبات.'}${visibleRoles.length?' اختر حسابًا تجريبيًا أو أدخل بيانات حسابك.':' أدخل بيانات حسابك للمتابعة.'}</p>
    <div class="demo-roles">${visibleRoles.map(([id,name])=>button(name,'demo','btn soft',`data-id="${id}"`)).join('')}</div>`+
    form(register?'register':'login',(register?field('الاسم','name','text','required autocomplete="name"'):'')+
      field('البريد الإلكتروني','email','email','required dir="ltr" autocomplete="email"')+
      field('كلمة المرور','password','password',register?'required minlength="8" autocomplete="new-password"':'required autocomplete="current-password"'),register?'إنشاء الحساب':'دخول')+
    `${pharmacies?'':`<div class="buttons">${button(register?'لدي حساب بالفعل':'إنشاء حساب عميل',register?'show-login':'show-register','link')}</div>`}`);
}
async function signedIn(account){
  user=account;
  $('dialog').close();
  const continuation=afterLogin;
  afterLogin=null;
  if(continuation&&user.role==='customer') await continuation();
  else await go(user.account_type==='pharmacy'?'wholesale':user.role==='customer'?'home':'workspace');
  notify('أهلًا، '+user.name);
}
function account(){
  if(!user){login();return;}
  modal('حسابي',`<p><strong>${esc(user.account_type==='pharmacy'?user.business_name||user.name:user.name)}</strong> · ${user.account_type==='pharmacy'?'صيدلية':roles[user.role]}</p><p class="muted" dir="ltr">${esc(user.email)}</p><div class="buttons">
    ${['customer','agent'].includes(user.role)?button('تعديل بياناتي وموافقات الرسائل','profile','btn line'):''}
    ${button('تبديل الحساب','switch','btn line')}${button('تسجيل الخروج','logout','btn danger')}</div>`);
}
function editProfile(){
  modal('بيانات التوصيل الخاصة بي',form('profile',field('الاسم','name','text',`required maxlength="120" value="${esc(user.name)}"`)+
    field('رقم الهاتف','phone','tel',`maxlength="40" dir="ltr" value="${esc(user.phone||'')}"`)+
    `<label class="field">العنوان الافتراضي<textarea name="address" maxlength="350">${esc(user.address||'')}</textarea></label><div class="settings-grid"><label class="field"><span><input type="checkbox" name="notify_whatsapp" ${user.notify_whatsapp?'checked':''}> أوافق على إشعارات واتساب</span></label><label class="field"><span><input type="checkbox" name="notify_sms" ${user.notify_sms?'checked':''}> أوافق على رسائل SMS</span></label></div>`+
    locationFields(user.latitude,user.longitude),'حفظ بياناتي'));
}
function showCart(){
  const items=[...cart].map(([id,quantity])=>{const product=products.find(p=>p.id===id);return {...product,id,quantity,price:product?priceFor(product):0};});
  const total=items.reduce((sum,p)=>sum+(p.price||0)*p.quantity,0);
  const itemCount=items.reduce((sum,p)=>sum+p.quantity,0);
  const pharmacyUser=user?.account_type==='pharmacy';
  const content=items.length
    ? `<p class="muted">راجع المنتجات والكميات، ثم اضغط على إتمام الطلب للانتقال إلى بيانات التوصيل.</p>`
      +items.map(p=>`<div class="row cart-row"><div><strong>${esc(p.name||'منتج غير متاح')}</strong><br><small>${p.price===undefined?'غير متاح':money(p.price)} للوحدة</small></div><div class="buttons">
        ${button('−','minus','icon-button',`data-id="${p.id}" aria-label="إنقاص الكمية"`)} <span aria-label="الكمية">${p.quantity}</span> ${button('+','add-cart','icon-button',`data-id="${p.id}" aria-label="زيادة الكمية"`)}
      </div></div>`).join('')
      +`<div class="cart-total"><span>الإجمالي · ${itemCount} قطعة</span><strong>${money(total)}</strong></div>
        <div class="cart-actions">${button(pharmacyUser?'إرسال طلب الجملة':'إتمام الطلب الآن','checkout','btn')}${button('مواصلة التسوق','close','btn line')}</div>`
    :`<p class="empty">سلتك فارغة حالياً. اختر المنتجات التي تحتاجها من المتجر.</p>`;
  modal('سلة المشتريات',content);
}
function checkout(mode){
  if(!user){login(false,()=>checkout(mode));return;}
  const pharmacyUser=user.account_type==='pharmacy';
  if(user.role!=='customer'||pharmacyUser&&mode!=='wholesale'||!pharmacyUser&&mode==='wholesale'){modal('الحساب غير مناسب',`<p>افتح بوابة الحساب المناسبة لإرسال هذا الطلب.</p>${button('تبديل الحساب','switch')}`);return;}
  const named=mode==='named', prescription=mode==='prescription', medicinePhoto=mode==='medicine-photo', imageRequest=prescription||medicinePhoto;
  const requestField=`${field(prescription?'اسم الدواء أو وصف الوصفة (اختياري)':'اسم الدواء أو وصفه','request','text','maxlength="600" autocomplete="off" data-medicine-query')}<div id="medicine-suggestions" class="suggestions"></div>`;
  const controls=pharmacyUser?'<p class="muted">طلبات الجملة تُجهّز من الكتالوج. اختر طريقة تسديد نقدية.</p>':imageRequest?`${requestField}${field(prescription?'صورة الوصفة الطبية':'صورة عبوة الدواء','image','file','accept="image/png,image/jpeg" capture="environment"')}`:
    named?`${requestField}<p class="muted">اختر اقتراحًا من الأصناف الموجودة أو اكتب وصف الدواء إذا لم تجده.</p>`:'<p class="muted">اختر الأصناف من المتجر ثم أرسل الطلب.</p>';
  modal(pharmacyUser?'طلب توريد جملة':prescription?'إرسال صورة وصفة طبية':medicinePhoto?'إرسال صورة الدواء':named?'طلب دواء بالاسم':'إتمام الطلب',
    form('order',`<input type="hidden" name="mode" value="${mode}">${controls}${paymentSelect()}${field('اسم المستلم أو المسؤول','name','text',`value="${esc(pharmacyUser?user.business_name||user.name:user.name)}" required maxlength="120" autocomplete="name"`)}
    ${field('رقم الهاتف','phone','tel',`value="${esc(user.phone||'')}" required minlength="6" maxlength="40" dir="ltr" autocomplete="tel"`)}
    <label class="field">عنوان التوصيل<textarea name="address" required minlength="5" maxlength="350" autocomplete="street-address" placeholder="المدينة، الحي، الشارع، وأقرب معلم">${esc(user.address||'')}</textarea></label>${locationFields(user.latitude,user.longitude)}`,
    pharmacyUser?'إرسال طلب الجملة':'إرسال الطلب'));
  updatePaymentInfo(document.querySelector('[data-payment-select]'));
}
function status(order){return `<span class="badge ${order.state}">${states[order.state]}</span>`;}
function customerTrackingInfo(order){
  const messages={
    pending:'استلمنا طلبك، والصيدلية تراجعه الآن.',
    ready:'تم تجهيز طلبك، وسيتم تعيين مندوب التوصيل.',
    assigned:'تم تعيين مندوب لتوصيل طلبك.',
    delivering:'طلبك في الطريق إليك.',
    delivered:'تم تسليم طلبك بنجاح. شكرًا لثقتك بنا.',
    cancelled:'تم إلغاء هذا الطلب. تواصل مع الصيدلية عند الحاجة إلى المساعدة.'
  };
  if(order.state==='cancelled')return `<div class="customer-tracking cancelled"><strong>حالة الطلب: ملغي</strong><p>${messages.cancelled}</p></div>`;
  const steps=['استلام الطلب','التجهيز','التوصيل','تم التسليم'];
  const current={pending:0,ready:1,assigned:2,delivering:2,delivered:3}[order.state]??0;
  return `<div class="customer-tracking"><p>${messages[order.state]||'يمكنك متابعة تحديثات طلبك من هنا.'}</p><ol class="tracking-steps" aria-label="مراحل الطلب">${steps.map((label,index)=>`<li class="${index<current?'done':index===current?'current':''}"><span>${index<current?'✓':index+1}</span><small>${label}</small></li>`).join('')}</ol></div>`;
}
function orderCard(o){
  const management=user.role==='admin'&&canManage('orders.manage'), driver=user.role==='agent'&&accessConfig.agent_can_delivery_update!==false;
  const latestPayment=(o.payments||[])[0];
  let actions='';
  const extra=`data-id="${o.id}"`;
  if(management&&o.state==='pending') actions=button('مراجعة وتجهيز','ready','btn',extra)+button('إلغاء الطلب','cancel','btn danger',extra);
  if(management&&o.state==='ready') actions=button('تعيين وكيل','assign','btn',extra)+button('إلغاء الطلب','cancel','btn danger',extra);
  if(management&&o.state==='assigned') actions=button('إلغاء الطلب','cancel','btn danger',extra);
  if(driver&&o.state==='assigned') actions=button('بدء التوصيل','delivering','btn',extra);
  if(driver&&o.state==='delivering') actions=button('تأكيد التسليم','delivered','btn',extra);
  if(user.role==='customer'&&o.total>0&&o.state!=='cancelled'&&o.payment_kind!=='cash'&&latestPayment?.status!=='confirmed') actions+=button('إرسال / تحديث الدفع','submit-payment','btn',extra);
  if(o.has_image) actions+=button(icon('file')+' عرض الصورة المرفقة','image','btn line',extra);
  if(latestPayment?.has_proof) actions+=button('عرض إيصال التحويل','payment-proof','btn line',`data-id="${latestPayment.id}" data-order="${o.id}"`);
  const paymentLabel=latestPayment?.status==='confirmed'?'مدفوع ومؤكد':latestPayment?.status==='rejected'?'التحويل مرفوض ويحتاج إلى مراجعة':latestPayment?'بانتظار تأكيد الدفع':o.payment_method_name||'—';
  const paymentDetails=latestPayment&&latestPayment.kind!=='cash'?`${latestPayment.account_name?esc(latestPayment.account_name)+' ':''}${latestPayment.account_number?'<bdi>'+esc(latestPayment.account_number)+'</bdi>':''}${latestPayment.instructions?'<br>'+esc(latestPayment.instructions):''}${latestPayment.checkout_url&&latestPayment.mode==='direct'?`<br><a href="${esc(latestPayment.checkout_url)}" target="_blank" rel="noopener">فتح بوابة الدفع ↗</a>`:''}`:'';
  return `<article class="order"><div class="order-top"><div><h3>طلب <bdi>${orderNo(o.id)}</bdi></h3><small class="muted">${o.kind==='request'?'طلب خاص':'طلب من المتجر'} · <bdi>${esc(o.created.slice(0,10))}</bdi></small></div>${status(o)}</div>
    <div class="order-body"><p>${esc(o.name)} · <bdi>${esc(o.phone)}</bdi></p><p>${esc(o.address)}</p>
    ${o.request?`<p>اسم الدواء: ${esc(o.request)}</p>`:''}
    ${o.items.length&&!driver?`<p>${o.items.map(i=>esc(i.name)+' × '+i.quantity).join('، ')}</p>`:''}
    <p>${o.kind==='request'&&o.state==='pending'?'السعر بعد المراجعة':`<strong>${money(o.total)}</strong>`}${o.agent?' · '+esc(o.agent):''}</p>
    <p>طريقة الدفع: ${esc(latestPayment?.method||o.payment_method_name||'—')} · ${paymentLabel}</p>${paymentDetails?`<p>${paymentDetails}</p>`:''}</div>
    ${user.role==='customer'?customerTrackingInfo(o):`<div class="timeline" aria-label="سجل الحالات">${o.events.map(e=>`<span>${states[e.state]}</span>`).join('')}</div>`}
    ${actions?`<div class="order-actions">${actions}</div>`:''}</article>`;
}
function workspace(){
  if(!user) return;
  const boss=user.role==='admin';
  const title=boss?'لوحة الإدارة':user.role==='agent'?'طلبات التوصيل':'متابعة طلباتي';
  const allTabs=[['operations','مراقبة العمليات'],['orders','الطلبات'],['delivery','التوصيل'],['inventory','الأصناف والمخزون'],['categories','الأقسام'],['customers','العملاء'],['pharmacies','الصيدليات'],['agents','المندوبون'],['payments','الدفعات'],['payment-methods','طرق الدفع'],['accounting','المحاسبة'],['notifications','الإشعارات'],['notification-settings','إعدادات التنبيه'],['ui-settings','شكل الواجهة'],['ui-builder','منشئ الواجهات والمربعات'],['service-settings','الخدمات المتاحة'],['permissions','الموظفون والصلاحيات']];
  const tabs=allTabs.filter(([key])=>canSeeTab(key));
  let body='';
  if(!boss||tab==='orders'){
    const customer=user.role==='customer';
    const visible=orders.filter(o=>{
      if(customer){
        if(orderFilter==='active')return ['pending','ready','assigned','delivering'].includes(o.state);
        if(orderFilter==='completed')return ['delivered','cancelled'].includes(o.state);
        return true;
      }
      return orderFilter==='all'?(!boss?true:['pending','ready'].includes(o.state)):o.state===orderFilter;
    });
    const filters=customer?[['all','كل الطلبات'],['active','قيد التنفيذ'],['completed','منتهية']]:[['all','كل الحالات'],...Object.entries(states)];
    body=`${customer?`<div class="customer-orders-intro"><p>كل طلباتك وحالتها في مكان واحد.</p>${button('تحديث الحالة','refresh-orders','btn line')}</div>`:''}
    <div class="chips status-filter">${filters.map(([key,label])=>button(label,'status',`chip${key===orderFilter?' on':''}`,`data-id="${key}"`)).join('')}</div>
    <div class="orders">${visible.length?visible.map(orderCard).join(''):`<div class="empty">${customer?'لا توجد طلبات هنا حتى الآن. اختر منتجاتك من المتجر لإرسال أول طلب.':'لا توجد طلبات في هذه القائمة.'}</div>`}</div>`;
  } else if(tab==='operations'){
    const pending=orders.filter(o=>['pending','ready'].includes(o.state));
    const adminBlocks=(uiConfig.ui_blocks||[]).filter(b=>b.surface==='admin'&&b.visible);
    const blockTarget=action=>action.includes('payment')?'payments':action.includes('stock')?'inventory':'orders';
    body=`<div class="metrics"><div class="metric"><span>تحتاج مراجعة</span><strong>${orders.filter(o=>o.state==='pending').length}</strong></div><div class="metric"><span>بانتظار مندوب</span><strong>${orders.filter(o=>o.state==='ready').length}</strong></div><div class="metric"><span>دفعات معلقة</span><strong>${admin.payments.filter(p=>p.status==='pending').length}</strong></div><div class="metric"><span>تنبيهات ذكية</span><strong>${alertItems.length}</strong></div></div>
      <div class="panel"><div class="section-head"><div><h2>مربعات المتابعة</h2><p class="muted">مجموعات ومربعات قابلة للتخصيص من منشئ الواجهات.</p></div></div><div class="service-grid">${adminBlocks.map(b=>button(`<span class="quick-icon">${icon(b.icon)}</span><span><strong>${esc(b.title)}</strong><small>${esc(b.description)}</small></span><span class="end">${icon('next')}</span>`,'tab','quick service-card',`data-id="${blockTarget(b.action)}"`)).join('')}</div></div>
      <div class="panel"><div class="section-head"><div><h2>الطلبات المعلقة</h2><p class="muted">طلبات جديدة أو جاهزة تحتاج إجراء الإدارة.</p></div>${button('فتح قائمة الطلبات','tab','btn line','data-id="orders"')}</div><div class="orders">${pending.slice(0,8).map(orderCard).join('')||'<div class="empty">لا توجد طلبات معلقة.</div>'}</div></div>
      <div class="panel"><div class="section-head"><div><h2>تنبيهات مراقبة العمليات</h2><p class="muted">تتبع التأخير، الدفعات، التوصيل، والمخزون.</p></div>${button('تحديث المراقبة','refresh-monitor','btn line')}</div><div class="alert-list">${alertItems.map(a=>`<div class="alert-row ${a.severity}"><strong>${esc(a.title)}</strong><span>${esc(a.detail)}</span>${a.order_id?button('فتح الطلبات','tab','btn soft',`data-id="orders"`):''}</div>`).join('')||'<p class="muted">لا توجد تنبيهات حسب الحدود الحالية.</p>'}</div></div>
      <div class="panel"><div class="section-head"><h2>آخر الإشعارات</h2>${button('سجل الإشعارات','tab','btn line','data-id="notifications"')}</div>${notificationItems.slice(0,6).map(n=>`<div class="notification-row"><strong>${esc(n.recipient||'الحساب')}</strong> · ${esc(n.event)} · ${esc(n.body)} <small>${esc(n.channel)} — ${esc(n.status)}</small></div>`).join('')||'<p class="muted">لا توجد رسائل بعد.</p>'}</div>`;
  } else if(tab==='ui-builder'){
    const rows=uiBlocks||[];
    body=`<div class="panel"><div class="section-head"><div><h2>منشئ الواجهات والمربعات</h2><p class="muted">أضف مربعات ومجموعات، غيّر الاسم والوصف والترتيب، واختر مكان الظهور. إخفاء المربع لا يحذف الخدمة أو بياناتها.</p></div></div><div class="muted">يمكنك تعديل القائمة بصيغة JSON. احتفظ بمعرّف المربع عند تعديل عنصر موجود، واترك id فارغاً لإضافة مربع جديد.</div><form data-kind="ui-blocks"><label class="field">تعريف المربعات<textarea name="blocks_json" rows="18" dir="ltr" style="font-family:monospace">${esc(JSON.stringify(rows,null,2))}</textarea></label><p class="muted">surface: customer أو admin · visible: true/false · action: اسم الإجراء المرتبط بالمربع · sort_order: رقم الترتيب.</p><p class="error" role="alert"></p>${submit('حفظ ونشر الواجهات')}</form></div>`;
  } else if(tab==='ui-settings'){
    const s=uiConfig||{};
    body=`<div class="panel"><div class="section-head"><div><h2>تخصيص مظهر واجهة العميل</h2><p class="muted">عدّل اللون الرئيسي ونص الترحيب وطريقة عرض المنتجات. تظهر التغييرات لجميع المستخدمين بعد الحفظ.</p></div></div>${form('ui-settings',`<label class="field">اللون الرئيسي<input name="ui_accent" type="color" value="${esc(s.ui_accent||'#087b68')}"></label><label class="field">تخطيط المتجر<select name="ui_layout"><option value="cards" ${s.ui_layout==='cards'?'selected':''}>بطاقات واسعة</option><option value="compact" ${s.ui_layout==='compact'?'selected':''}>عرض مدمج</option></select></label>${field('عنوان الترحيب','ui_hero_title','text',`maxlength="100" required value="${esc(s.ui_hero_title||'صحتك أقرب مما تتخيّل.') }"`)}<label class="field">الوصف الترحيبي<textarea name="ui_hero_subtitle" maxlength="220">${esc(s.ui_hero_subtitle||'ابحث عن دوائك أو أرسل وصفتك واطلب التوصيل إلى منزلك.')}</textarea></label>`,'حفظ المظهر')}</div>`;
  } else if(tab==='service-settings'){
    const s=serviceConfig||{};const items=[['feature_catalog','كتالوج المنتجات والبحث'],['feature_prescription','رفع صور الوصفات'],['feature_photo_search','طلب الدواء بصورة'],['feature_named_order','طلب الدواء بالاسم'],['feature_location','تحديد موقع العميل'],['feature_delivery','استقبال طلبات التوصيل'],['feature_wholesale','طلبات الصيدليات بالجملة'],['feature_ai','مساعد العميل الذكي']];
    body=`<div class="panel"><div class="section-head"><div><h2>الخدمات الظاهرة للعملاء</h2><p class="muted">إيقاف خدمة يخفيها عن العميل ويوقف استخدامها من الخادم.</p></div></div>${form('service-settings',`<div class="settings-grid">${items.map(([key,label])=>`<label class="field"><span><input type="checkbox" name="${key}" ${s[key]==='1'?'checked':''}> ${label}</span></label>`).join('')}</div>`,'حفظ الخدمات')}</div>`;
  } else if(tab==='permissions'){
    const a=accessConfig||{},perms=[['orders.view','عرض الطلبات'],['orders.manage','إدارة الطلبات'],['catalog.manage','الأصناف والأقسام'],['catalog.import','استيراد الأصناف'],['customers.manage','قاعدة العملاء'],['pharmacies.manage','الصيدليات'],['staff.manage','الموظفون'],['payments.manage','المدفوعات'],['accounting.view','عرض المحاسبة'],['accounting.manage','تعديل المحاسبة'],['notifications.manage','الإشعارات'],['ui.manage','تخصيص الواجهة'],['services.manage','الخدمات']];
    body=`<div class="panel"><h2>صلاحيات مندوب التوصيل</h2><p class="muted">تفعيل عرض الطلبات أو تحديث حالة التوصيل لحسابات المندوبين.</p>${form('access-settings',`<div class="settings-grid"><label class="field"><span><input type="checkbox" name="agent_can_orders_view" ${a.agent_can_orders_view?'checked':''}> عرض الطلبات المسندة</span></label><label class="field"><span><input type="checkbox" name="agent_can_delivery_update" ${a.agent_can_delivery_update?'checked':''}> تحديث حالة التوصيل</span></label></div>`,'حفظ صلاحيات المندوبين')}</div><div class="panel"><div class="section-head"><div><h2>حسابات الإدارة وصلاحياتها</h2><p class="muted">أنشئ حسابات إدارة بصلاحيات محددة. حساب مالك النظام محمي من التقييد.</p></div>${button('إضافة حساب إدارة','new-admin-user')}</div><div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>البريد</th><th>الحالة</th><th>الصلاحيات</th><th></th></tr></thead><tbody>${adminUsers.map((u,i)=>`<tr><td>${esc(u.name)}${u.id===user.id?' · حسابك':''}</td><td>${esc(u.email)}</td><td>${u.active?'فعال':'موقوف'}</td><td>${i===0?'مالك النظام':permissionListUi(u.permissions_json).length+' صلاحيات'}</td><td>${i===0?'محمي':button('تعديل','admin-user-edit','btn line',`data-id="${u.id}"`)}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else if(tab==='notifications'){
    body=`<div class="panel"><div class="section-head"><div><h2>سجل التنبيهات والرسائل</h2><p class="muted">رسائل داخل التطبيق ونتائج الإرسال الخارجي لجميع الفئات.</p></div>${button('تحديث','tab','btn line','data-id="notifications"')}</div><div class="table-wrap"><table class="table"><thead><tr><th>التاريخ</th><th>المستلم</th><th>الفئة</th><th>القناة</th><th>الحدث والرسالة</th><th>الحالة</th><th></th></tr></thead><tbody>${notificationItems.map(n=>`<tr><td>${esc(n.created)}</td><td>${esc(n.recipient||'—')}<br><small>${esc(n.phone||'')}</small></td><td>${n.account_type==='pharmacy'?'صيدلية':roles[n.role]||'—'}</td><td>${esc(n.channel)}</td><td>${esc(n.event)}<br>${esc(n.body)}</td><td>${esc(n.status)}${n.error?`<br><small>${esc(n.error)}</small>`:''}</td><td>${n.status==='failed'?button('إعادة المحاولة','retry-notification','btn line',`data-id="${n.id}"`):''}</td></tr>`).join('')||'<tr><td colspan="7">لا توجد رسائل.</td></tr>'}</tbody></table></div></div>`;
  } else if(tab==='notification-settings'){
    const s=notificationConfig||{};
    body=`<div class="panel"><div class="section-head"><div><h2>قنوات الإشعار ومجموعات المستلمين</h2><p class="muted">فعّل واتساب أو الرسائل النصية، ثم اختر العملاء أو المندوبين أو الصيدليات أو الإدارة. يحتاج الإرسال الخارجي إلى بيانات مزود الخدمة في الخادم.</p></div></div>
      ${form('notification-settings',`<div class="settings-grid"><label class="field"><span><input type="checkbox" name="whatsapp_enabled" ${s.whatsapp_enabled==='1'?'checked':''}> تفعيل واتساب</span></label><label class="field"><span><input type="checkbox" name="sms_enabled" ${s.sms_enabled==='1'?'checked':''}> تفعيل SMS</span></label>${[['customers','العملاء'],['agents','المندوبون'],['pharmacies','الصيدليات'],['admins','الإدارة']].map(([k,n])=>`<label class="field"><span><input type="checkbox" name="group_${k}" ${s['group_'+k]==='1'?'checked':''}> إرسال إلى ${n}</span></label>`).join('')}</div>
      ${field('معرّف رقم واتساب','whatsapp_phone_number_id','text',`dir="ltr" value="${esc(s.whatsapp_phone_number_id||'')}"`)}<label class="field">إصدار WhatsApp Graph API<input name="whatsapp_api_version" dir="ltr" value="${esc(s.whatsapp_api_version||'v22.0')}"></label>${field('عنوان بوابة SMS (HTTPS)','sms_endpoint','url',`dir="ltr" value="${esc(s.sms_endpoint||'')}"`)}${field('اسم مرسل SMS','sms_sender','text',`value="${esc(s.sms_sender||'')}"`)}
      <hr><h2>تخصيص شاشة المراقبة وحدود التنبيه</h2><div class="settings-grid">${[['monitor_orders','مراقبة الطلبات'],['monitor_delivery','مراقبة التوصيل'],['monitor_payments','مراقبة الدفعات'],['monitor_stock','مراقبة المخزون']].map(([k,n])=>`<label class="field"><span><input type="checkbox" name="${k}" ${s[k]==='1'?'checked':''}> ${n}</span></label>`).join('')}</div>
      ${[['pending_minutes','تنبيه الطلب الجديد بعد (دقيقة)',20],['ready_minutes','تنبيه عدم تعيين مندوب بعد (دقيقة)',30],['delivery_minutes','تنبيه تأخر التوصيل بعد (دقيقة)',90],['payment_minutes','تنبيه الدفعة بعد (دقيقة)',30],['prescription_minutes','تنبيه الوصفة بعد (دقيقة)',20],['low_stock','حد المخزون المنخفض (وحدة)',5]].map(([k,n,d])=>field(n,k,'number',`min="1" max="10080" value="${esc(s[k]||d)}"`)).join('')}
      <p class="muted">بيانات اعتماد واتساب وSMS لا تُحفظ هنا؛ ضعها في متغيرات بيئة الخادم. WhatsApp: ${s.whatsapp_token_configured?'رمز مضبوط':'رمز غير مضبوط'} · SMS: ${s.sms_token_configured?'رمز مضبوط':'رمز غير مضبوط'}</p>`,'حفظ إعدادات المراقبة والإشعارات')}</div>`;
  } else if(tab==='pharmacies'){
    body=`<div class="panel"><div class="section-head"><div><h2>حسابات الصيدليات</h2><p class="muted">إدارة الحسابات ومعلومات الترخيص وإعداد موافقة الرسائل.</p></div>${button('إضافة صيدلية','new-pharmacy')}</div><div class="table-wrap"><table class="table"><thead><tr><th>الصيدلية</th><th>المسؤول</th><th>الهاتف</th><th>الترخيص</th><th>الحالة</th><th>موافقات الإشعار</th><th></th></tr></thead><tbody>${admin.pharmacies.map(p=>`<tr><td>${esc(p.business_name)}</td><td>${esc(p.name)}<br><small>${esc(p.email)}</small></td><td>${esc(p.phone||'—')}</td><td>${esc(p.license_no||'—')}</td><td>${p.active?'فعالة':'موقوفة'}</td><td>${p.notify_whatsapp?'واتساب ':''}${p.notify_sms?'SMS':''}</td><td>${button('تعديل','pharmacy-edit','btn line',`data-id="${p.id}"`)}</td></tr>`).join('')||'<tr><td colspan="7">لا توجد حسابات صيدليات.</td></tr>'}</tbody></table></div></div>`;
  } else if(tab==='delivery'){
    const deliveryOrders=orders.filter(o=>['ready','assigned','delivering'].includes(o.state));
    body=`<div class="panel"><div class="section-head"><div><h2>مركز إدارة التوصيل</h2><p class="muted">عيّن المندوبين، أعد التعيين، وتابع الطلب حتى تأكيد التسليم.</p></div><span class="badge">${deliveryOrders.length} طلب نشط</span></div><div class="table-wrap"><table class="table"><thead><tr><th>الطلب</th><th>العميل</th><th>الهاتف</th><th>العنوان</th><th>الحالة</th><th>المندوب</th><th>الإجراء</th></tr></thead><tbody>
      ${deliveryOrders.map(o=>`<tr><td>${orderNo(o.id)}</td><td>${esc(o.name)}</td><td><bdi>${esc(o.phone)}</bdi></td><td>${esc(o.address)}</td><td>${states[o.state]}</td><td>${esc(o.agent||'—')}</td><td>${o.state==='ready'?button('تعيين مندوب','assign','btn',`data-id="${o.id}"`):o.state==='assigned'?button('إعادة التعيين','reassign-agent','btn line',`data-id="${o.id}"`):'قيد التوصيل'}</td></tr>`).join('')||'<tr><td colspan="7">لا توجد طلبات جاهزة أو قيد التوصيل.</td></tr>'}
      </tbody></table></div></div><div class="panel delivery-agents"><div class="section-head"><h2>المندوبون الفعالون</h2>${button('إضافة مندوب','new-agent')}</div><div class="chips">${admin.agents.filter(a=>a.active).map(a=>`<span class="chip">${esc(a.name)} · ${orders.filter(o=>o.agent===a.name&&['assigned','delivering'].includes(o.state)).length} توصيل نشط</span>`).join('')||'<span class="muted">لا يوجد مندوبون فعالون.</span>'}</div></div>`;
  } else if(tab==='inventory'){
      body=`<div class="panel"><div class="section-head"><div><h2>كتالوج الأصناف والمخزون</h2><p class="muted">مجموعة رئيسية واحدة وفروع قابلة للتعديل. استورد أصناف الموردين والقوائم الرسمية بصيغة CSV.</p></div><div class="buttons"><a class="btn line" href="/catalog-template.csv" download>قالب CSV</a>${button('استيراد CSV','import-products','btn line')}${button(icon('plus')+' إضافة منتج','product')}</div></div><p class="muted">مرجع: <a href="https://www.who.int/publications/m/item/yemen--national-essential-medicines-list-2019-(english)" target="_blank" rel="noopener">القائمة الوطنية للأدوية الأساسية — WHO</a> · <a href="https://ysbda.com/تدشين-المنصة-الإلكترونية-الموحدة-للأمن-الدوائي-والواجب-الوطني-المشترك/" target="_blank" rel="noopener">منصة الهيئة العليا للأدوية اليمنية</a>.</p><div class="table-wrap">
      <table class="table"><thead><tr><th>الصنف</th><th>القسم</th><th>سعر الأفراد</th><th>سعر الجملة</th><th>التكلفة</th><th>المخزون</th><th>الظهور</th><th></th></tr></thead><tbody>
      ${admin.products.map(p=>`<tr><td>${esc(p.name)}</td><td>${categoryName(p.category)}</td><td>${money(p.price)}</td><td>${p.wholesale_price?money(p.wholesale_price):'غير مسعّر'}</td><td>${money(p.cost||0)}</td><td>${p.stock}</td><td>${p.active?'ظاهر':'مخفي'}</td><td>${button('تعديل','product','btn line',`data-id="${p.id}"`)}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  } else if(tab==='customers'){
    body=`<div class="panel"><div class="section-head"><div><h2>قاعدة بيانات العملاء</h2><p class="muted">بيانات الاتصال، سجل الطلبات، والقيمة الشرائية للعميل</p></div>${button(icon('plus')+' إضافة عميل','new-customer')}</div>
      <input id="customer-search" class="search-admin" placeholder="ابحث بالاسم أو البريد أو الهاتف" aria-label="بحث العملاء"><div class="table-wrap"><table class="table"><thead><tr><th>العميل</th><th>الهاتف</th><th>البريد الإلكتروني</th><th>الطلبات</th><th>مشتريات مسلّمة</th><th>آخر طلب</th><th>الإجراءات</th></tr></thead><tbody>
      ${admin.customers.map(c=>`<tr data-customer-row="${esc((c.name+' '+c.email+' '+c.phone).toLowerCase())}"><td>${esc(c.name)}</td><td><bdi>${esc(c.phone||'—')}</bdi></td><td><bdi>${esc(c.email)}</bdi></td><td>${c.order_count}</td><td>${money(c.lifetime_value)}</td><td>${c.last_order?esc(c.last_order.slice(0,10)):'—'}</td><td class="buttons">${button('تعديل','customer-edit','btn line',`data-id="${c.id}"`)}${button('التقرير','customer-report','btn soft',`data-id="${c.id}"`)}</td></tr>`).join('')||'<tr><td colspan="7">لا يوجد عملاء مسجلون.</td></tr>'}
      </tbody></table></div></div>`;
  } else if(tab==='categories'){
    body=`<div class="panel"><div class="section-head"><div><h2>الأقسام الرئيسية والفرعية</h2><p class="muted">أضف أقسامًا جديدة أو حرر الاسم والموقع. إيقاف القسم يخفي أصنافه من المتجر.</p></div>${button(icon('plus')+' إضافة قسم','new-category')}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>القسم</th><th>التصنيف</th><th>الحالة</th><th>الأصناف</th><th></th></tr></thead><tbody>
      ${admin.categories.map(c=>`<tr><td>${c.parent_id?'↳ ':''}${esc(c.name)}</td><td>${c.parent_id?'فرعي':'رئيسي'}</td><td>${c.active?'فعال':'متوقف'}</td><td>${admin.products.filter(p=>p.category===c.slug).length}</td><td>${button('تعديل','category-edit','btn line',`data-id="${c.id}"`)}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else if(tab==='accounting'){
    const a=accountingData||{from:'',to:'',income:0,expenses:0,net:0,entries:[]};
    body=`<form id="accounting-range" class="panel accounting-range"><label class="field">من تاريخ<input name="from" type="date" value="${esc(a.from)}"></label><label class="field">إلى تاريخ<input name="to" type="date" value="${esc(a.to)}"></label><button class="btn" type="submit">تحديث التقرير</button>${button('تصدير CSV','export-ledger','btn line')}</form>
      <div class="metrics accounting-metrics"><div class="metric"><span>الإيرادات المحصلة</span><strong>${money(a.income)}</strong></div><div class="metric"><span>المصروفات</span><strong>${money(a.expenses)}</strong></div><div class="metric"><span>صافي الفترة</span><strong>${money(a.net)}</strong></div></div>
      <div class="panel"><div class="section-head"><div><h2>دفتر القيود</h2><p class="muted">تُسجل مبيعات الطلب تلقائيًا عند تأكيد التسليم، والمصروفات من خلال الإدارة.</p></div>${button(icon('plus')+' تسجيل مصروف','new-expense')}</div><div class="table-wrap"><table class="table"><thead><tr><th>التاريخ</th><th>النوع</th><th>التصنيف</th><th>الوصف</th><th>رقم الطلب</th><th>المبلغ</th></tr></thead><tbody>
      ${a.entries.map(e=>`<tr><td>${esc(e.created)}</td><td>${e.type==='income'?'إيراد':'مصروف'}</td><td>${esc(e.category)}</td><td>${esc(e.description)}</td><td>${e.order_id?orderNo(e.order_id):'—'}</td><td>${money(e.amount)}</td></tr>`).join('')||'<tr><td colspan="6">لا توجد قيود في الفترة.</td></tr>'}
      </tbody></table></div></div>`;
  } else if(tab==='payments'){
    body=`<div class="panel"><div class="section-head"><div><h2>مراجعة الدفعات</h2><p class="muted">راجع أرقام العمليات وإيصالات التحويل قبل اعتماد الدفع.</p></div></div><div class="table-wrap"><table class="table"><thead><tr><th>رقم الطلب</th><th>العميل</th><th>طريقة الدفع</th><th>المبلغ</th><th>رقم العملية</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${admin.payments.map(p=>`<tr><td>${orderNo(p.order_id)}</td><td>${esc(p.customer_name)}<br><small>${esc(p.customer_phone||'')}</small></td><td>${esc(p.method)} · ${p.mode==='direct'?'مباشرة':'يدوية'}</td><td>${money(p.amount)}</td><td>${esc(p.reference||'—')}</td><td>${p.status==='pending'?'قيد المراجعة':p.status==='confirmed'?'مؤكدة':'مرفوضة'}</td><td class="buttons">${p.has_proof?button('الإيصال','payment-proof','btn line',`data-id="${p.id}" data-order="${p.order_id}"`):''}${p.status==='pending'?button('مراجعة','payment-review','btn',`data-id="${p.id}"`):''}</td></tr>`).join('')||'<tr><td colspan="7">لا توجد دفعات بعد.</td></tr>'}
      </tbody></table></div></div>`;
  } else if(tab==='payment-methods'){
    body=`<div class="panel"><div class="section-head"><div><h2>إدارة طرق الدفع</h2><p class="muted">أضف وسائل التحصيل، أدخل حسابات المحافظ، وفعّل الوضع اليدوي أو المباشر.</p></div>${button(icon('plus')+' إضافة طريقة','new-payment-method')}</div><div class="table-wrap"><table class="table"><thead><tr><th>الطريقة</th><th>النوع</th><th>التشغيل</th><th>حساب التحويل</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${admin.paymentMethods.map(m=>`<tr><td>${esc(m.name)}</td><td>${m.kind==='cash'?'نقدي':m.kind==='wallet'?'محفظة':'إلكتروني'}</td><td>${m.mode==='direct'?'مباشر':'يدوي'}</td><td>${esc(m.account_name||'')} ${esc(m.account_number||'')}</td><td>${m.active?'فعال':'متوقف'}</td><td>${button('تعديل','payment-method-edit','btn line',`data-id="${m.id}"`)}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else {
    body=`<div class="panel"><div class="section-head"><div><h2>إدارة مندوبي التوصيل</h2><p class="muted">إضافة حسابات المندوبين أو تعديلها وإيقاف الحسابات غير النشطة.</p></div>${button('إضافة مندوب','new-agent')}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>البريد الإلكتروني</th><th>الهاتف</th><th>الحالة</th><th>موافقات الرسائل</th><th>طلبات نشطة</th><th></th></tr></thead><tbody>
      ${admin.agents.map(a=>`<tr><td>${esc(a.name)}</td><td><bdi>${esc(a.email)}</bdi></td><td><bdi>${esc(a.phone||'—')}</bdi></td><td>${a.active?'فعال':'موقوف'}</td><td>${a.notify_whatsapp?'واتساب ':''}${a.notify_sms?'SMS':''}</td><td>${orders.filter(o=>o.agent===a.name&&['assigned','delivering'].includes(o.state)).length}</td><td>${button('تعديل','agent-edit','btn line',`data-id="${a.id}"`)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  $('main').innerHTML=`<section class="page"><div class="page-title"><h1>${title}</h1></div>
    ${boss&&canManage('dashboard.view')?`<div class="metrics"><div class="metric"><span>إجمالي الطلبات</span><strong>${orders.length}</strong></div>
    <div class="metric"><span>بانتظار المراجعة</span><strong>${orders.filter(o=>o.state==='pending').length}</strong></div>
    <div class="metric"><span>تم التسليم</span><strong>${orders.filter(o=>o.state==='delivered').length}</strong></div><div class="metric"><span>قاعدة العملاء</span><strong>${admin.customers.length}</strong></div></div>
    <details class="admin-menu"><summary>أقسام لوحة الإدارة <span>${tabs.length} أقسام</span></summary><div class="admin-menu-grid">${tabs.map(([key,name])=>button(name,'tab',`chip${key===tab?' on':''}`,`data-id="${key}"`)).join('')}</div></details>`:''}${body}</section>`;
}
function editProduct(id){
  const p=admin.products.find(p=>p.id===id)||{name:'',english:'',generic_name:'',brand:'',strength:'',dosage_form:'',package_size:'',manufacturer:'',registration_no:'',barcode:'',category:'analgesics',price:0,cost:0,wholesale_price:0,stock:0,active:1};
  const options=categories.filter(c=>c.active||p.category===c.slug).map(c=>`<option value="${esc(c.slug)}" ${p.category===c.slug?'selected':''}>${c.parent_id?'— ':''}${esc(c.name)}</option>`).join('');
  modal(id?'تعديل المنتج':'إضافة منتج',form('product',`<input type="hidden" name="id" value="${id||''}">`+
    field('الاسم بالعربية','name','text',`required maxlength="100" value="${esc(p.name)}"`)+
    field('الاسم بالإنجليزية','english','text',`dir="ltr" maxlength="100" value="${esc(p.english)}"`)+
    field('الاسم العلمي / المادة الفعالة','generic_name','text',`maxlength="120" value="${esc(p.generic_name||'')}"`)+field('الاسم التجاري','brand','text',`maxlength="100" value="${esc(p.brand||'')}"`)+field('التركيز','strength','text',`maxlength="80" value="${esc(p.strength||'')}"`)+field('الشكل الصيدلاني','dosage_form','text',`maxlength="80" placeholder="قرص، شراب، كريم..." value="${esc(p.dosage_form||'')}"`)+field('حجم العبوة','package_size','text',`maxlength="80" value="${esc(p.package_size||'')}"`)+field('الشركة المصنعة','manufacturer','text',`maxlength="120" value="${esc(p.manufacturer||'')}"`)+field('رقم تسجيل الهيئة','registration_no','text',`maxlength="80" dir="ltr" value="${esc(p.registration_no||'')}"`)+field('الباركود','barcode','text',`maxlength="80" dir="ltr" value="${esc(p.barcode||'')}"`)+
    `<label class="field">القسم<select name="category" required>${options}</select></label>`+
    field('السعر (ر.ي)','price','number',`required min="0" max="1000000" step=".01" value="${p.price/100}"`)+
    field('سعر الجملة (ر.ي)','wholesale_price','number',`required min="0" max="1000000" step=".01" value="${(p.wholesale_price||0)/100}"`)+
    field('تكلفة الشراء (ر.ي)','cost','number',`required min="0" max="1000000" step=".01" value="${(p.cost||0)/100}"`)+
    field('الكمية','stock','number',`required min="0" max="1000000" value="${p.stock}"`)+
    `<label class="field"><span><input type="checkbox" name="active" ${p.active?'checked':''}> عرض في المتجر</span></label>`,'حفظ المنتج'));
}
function customerForm(id){
  const c=admin.customers.find(x=>x.id===id)||{name:'',email:'',phone:'',address:''};
  modal(id?'تعديل بيانات العميل':'إضافة عميل إلى قاعدة البيانات',form(id?'customer-edit':'customer-new',`<input type="hidden" name="id" value="${id||''}">`+
    field('اسم العميل','name','text',`required maxlength="120" value="${esc(c.name)}"`)+field('البريد الإلكتروني','email','email',`required maxlength="200" dir="ltr" value="${esc(c.email)}"`)+
    field('رقم الهاتف','phone','tel',`maxlength="40" dir="ltr" value="${esc(c.phone)}"`)+
    `<label class="field">عنوان العميل<textarea name="address" maxlength="350">${esc(c.address)}</textarea></label>`+
    (id?'':field('كلمة مرور مؤقتة','password','password','required minlength="8" autocomplete="new-password"')),'حفظ بيانات العميل'));
}
function editCategory(id){
  const c=admin.categories.find(x=>x.id===id)||{name:'',parent_id:null,active:1};
  const roots=admin.categories.filter(x=>!x.parent_id&&x.id!==id);
  const parents=`<label class="field">القسم الرئيسي<select name="parent_id"><option value="">قسم رئيسي</option>${roots.map(x=>`<option value="${x.id}" ${c.parent_id===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`;
  modal(id?'تعديل القسم':'إضافة قسم',form(id?'category-edit':'category-new',`<input type="hidden" name="id" value="${id||''}">`+
    field('اسم القسم','name','text',`required maxlength="100" value="${esc(c.name)}"`)+parents+
    (id?`<label class="field"><span><input type="checkbox" name="active" ${c.active?'checked':''}> القسم متاح في المتجر</span></label>`:''),'حفظ القسم'));
}
function editAgent(id){
  const a=admin.agents.find(x=>x.id===id)||{name:'',email:'',phone:'',active:1,notify_whatsapp:0,notify_sms:0};
  modal(id?'تعديل المندوب':'إضافة مندوب توصيل',form(id?'agent-edit':'agent-new',`<input type="hidden" name="id" value="${id||''}">`+
    field('اسم المندوب','name','text',`required maxlength="120" value="${esc(a.name)}"`)+field('البريد الإلكتروني','email','email',`required maxlength="200" dir="ltr" value="${esc(a.email)}"`)+
    field('رقم الهاتف','phone','tel',`maxlength="40" dir="ltr" value="${esc(a.phone||'')}"`)+
    (id?field('كلمة مرور جديدة (اختياري)','password','password','minlength="8" autocomplete="new-password"'):
      field('كلمة المرور','password','password','required minlength="8" autocomplete="new-password"'))+
    (id?`<label class="field"><span><input type="checkbox" name="active" ${a.active?'checked':''}> حساب المندوب فعال</span></label>`:''),'حفظ المندوب'));
}
function editPharmacy(id){
  const p=admin.pharmacies.find(x=>x.id===id)||{name:'',business_name:'',license_no:'',email:'',phone:'',address:'',active:1,notify_whatsapp:0,notify_sms:0};
  modal(id?'تعديل حساب الصيدلية':'إضافة حساب صيدلية',form(id?'pharmacy-edit':'pharmacy-new',`<input type="hidden" name="id" value="${id||''}">`+
    field('اسم الصيدلية','business_name','text',`required maxlength="150" value="${esc(p.business_name)}"`)+field('اسم المسؤول','name','text',`required maxlength="120" value="${esc(p.name)}"`)+
    field('البريد الإلكتروني','email','email',`required maxlength="200" dir="ltr" value="${esc(p.email)}"`)+field('رقم الهاتف','phone','tel',`maxlength="40" dir="ltr" value="${esc(p.phone||'')}"`)+
    field('رقم الترخيص','license_no','text',`required maxlength="80" value="${esc(p.license_no)}"`)+field('العنوان','address','text',`maxlength="350" value="${esc(p.address||'')}"`)+
    (id?field('كلمة مرور جديدة (اختياري)','password','password','minlength="8" autocomplete="new-password"'):field('كلمة المرور','password','password','required minlength="8" autocomplete="new-password"'))+
    `<p class="muted">يمكن لمسؤول الصيدلية ضبط موافقته على الرسائل من صفحة الحساب بعد تسجيل الدخول.</p>${id?`<label class="field"><span><input type="checkbox" name="active" ${p.active?'checked':''}> حساب فعال</span></label>`:''}`,'حفظ حساب الصيدلية'));
}
function openAssistant(){
  if(!user){login(false,()=>openAssistant());return;}
  assistantHistory=[];
  modal('مساعد الصيدلية الإلكترونية الحديثة',`<p class="muted">اسأل عن البحث، الوصفات، الطلب، الدفع أو التوصيل. لا يقدم المساعد تشخيصًا أو جرعات دوائية.</p><div id="assistant-messages" class="assistant-messages"><div class="assistant-message">مرحبًا! يمكنني شرح استخدام التطبيق ومتابعة طلباتك.</div></div>${form('assistant',`<label class="field">سؤالك<textarea name="question" required maxlength="800" placeholder="اكتب سؤالك هنا"></textarea></label>`,'إرسال السؤال')}`);
}
function paymentMethodEditor(id){
  const m=(admin.paymentMethods||[]).find(x=>x.id===id)||{name:'',kind:'wallet',mode:'manual',account_name:'',account_number:'',instructions:'',checkout_url:'',active:1,sort_order:50};
  const option=(value,label,current)=>`<option value="${value}" ${current===value?'selected':''}>${label}</option>`;
  modal(id?'تعديل طريقة الدفع':'إضافة طريقة دفع',form(id?'payment-method-edit':'payment-method-new',`<input type="hidden" name="id" value="${id||''}">`+
    field('اسم الطريقة الظاهر للعميل','name','text',`required maxlength="100" value="${esc(m.name)}"`)+
    `<label class="field">نوع الدفع<select name="kind">${option('cash','نقدي عند الاستلام',m.kind)}${option('wallet','محفظة إلكترونية',m.kind)}${option('online','بوابة دفع إلكتروني',m.kind)}</select></label>`+
    `<label class="field">طريقة التحصيل<select name="mode">${option('manual','يدوي مع مراجعة الإدارة',m.mode)}${option('direct','مباشر عبر رابط الدفع',m.mode)}</select></label>`+
    field('اسم صاحب الحساب أو التاجر','account_name','text',`maxlength="120" value="${esc(m.account_name)}"`)+
    field('رقم الحساب أو المحفظة','account_number','text',`maxlength="100" value="${esc(m.account_number)}"`)+
    `<label class="field">تعليمات التحويل<textarea name="instructions" maxlength="500">${esc(m.instructions)}</textarea></label>`+
    field('رابط الدفع الآمن (HTTPS)','checkout_url','url',`maxlength="500" dir="ltr" value="${esc(m.checkout_url)}"`)+
    field('ترتيب العرض','sort_order','number',`min="0" max="999" step="1" value="${m.sort_order}"`)+
    (id?`<label class="field"><span><input type="checkbox" name="active" ${m.active?'checked':''}> إظهار طريقة الدفع للعميل</span></label>`:''), 'حفظ طريقة الدفع'));
}
function paymentReview(id){
  const p=admin.payments.find(x=>x.id===id);if(!p)return;
  modal('مراجعة تحويل العميل',`<p>الطلب ${orderNo(p.order_id)} · ${esc(p.customer_name)} · ${esc(p.method)}</p><p>المبلغ: <strong>${money(p.amount)}</strong> · رقم العملية: <bdi>${esc(p.reference||'—')}</bdi></p>
    ${p.has_proof?`<img class="thumb" src="/api/orders/${p.order_id}/payment-proof/${p.id}" alt="إيصال التحويل">`:''}
    ${form('payment-review',`<input type="hidden" name="id" value="${p.id}"><label class="field">قرار المراجعة<select name="status"><option value="confirmed">تأكيد استلام التحويل</option><option value="rejected">رفض التحويل</option></select></label>`,'حفظ القرار')}`);
}
function paymentSelect(selected=null,customerOnly=true,onlyNonCash=false){
  const source=customerOnly?paymentMethods:admin.paymentMethods||[], rows=source.filter(m=>m.active&&(onlyNonCash?m.kind!=='cash':user?.account_type==='pharmacy'?m.kind==='cash':true));
  return `<label class="field">طريقة الدفع<select name="payment_method_id" data-payment-select ${rows.length?'':'disabled'}>${rows.map(m=>`<option value="${m.id}" ${(selected?Number(selected)===m.id:m.kind==='cash')?'selected':''}>${esc(m.name)}${m.kind==='cash'?' · عند الاستلام':''}</option>`).join('')}</select></label><div class="pay-instructions" data-payment-info></div>`;
}
function updatePaymentInfo(select){
  if(!select)return;const container=select.closest('form')?.querySelector('[data-payment-info]');if(!container)return;
  const method=paymentMethods.find(m=>m.id===Number(select.value));if(!method){container.innerHTML='<p class="muted">تواصل مع الصيدلية لاختيار طريقة دفع.</p>';return;}
  let content=`<p><strong>${esc(method.name)}</strong> · ${method.mode==='direct'?'دفع مباشر':'تحويل يدوي'}</p>`;
  if(method.kind==='cash') content+='<p class="muted">تسدد المبلغ عند استلام الطلب.</p>';
  else {
    if(method.account_name||method.account_number)content+=`<p>حوّل إلى: <strong>${esc(method.account_name)}</strong> <bdi>${esc(method.account_number)}</bdi></p>`;
    else if(method.mode==='manual')content+='<p class="error">بيانات المحفظة لم تدخلها الإدارة بعد.</p>';
    if(method.instructions)content+=`<p>${esc(method.instructions)}</p>`;
    if(method.mode==='direct'&&method.checkout_url)content+=`<p><a class="btn" href="${esc(method.checkout_url)}" target="_blank" rel="noopener">فتح بوابة الدفع ↗</a></p>`;
    content+=`<div class="manual-payment-fields">${field('رقم العملية (إن وجد)','payment_reference','text','maxlength="100" dir="ltr"')}${field('صورة إيصال التحويل (اختياري)','payment_proof','file','accept="image/png,image/jpeg" capture="environment"')}</div>`;
  }
  container.innerHTML=content;
}
function paymentForm(orderId){
  const order=orders.find(o=>o.id===orderId);if(!order)return;
  modal('تأكيد دفع الطلب '+orderNo(orderId),form('order-payment',`<input type="hidden" name="order_id" value="${orderId}"><p>المبلغ المطلوب: <strong>${money(order.total)}</strong></p>${paymentSelect(null,true,true)}`,'إرسال إثبات الدفع'));
  updatePaymentInfo(document.querySelector('[data-payment-select]'));
}
function reassignAgent(orderId){
  const activeAgents=admin.agents.filter(a=>a.active);
  modal('تعيين أو إعادة تعيين المندوب',form('reassign',`<input type="hidden" name="id" value="${orderId}"><label class="field">مندوب التوصيل<select name="agent_id" required><option value="">اختر مندوبًا فعالًا</option>${activeAgents.map(a=>`<option value="${a.id}">${esc(a.name)} · ${esc(a.phone||'بدون هاتف')}</option>`).join('')}</select></label>`,'تأكيد التعيين'));
}
function customerReportView(report){
  lastCustomerReport=report;const c=report.customer;
  modal('تقرير العميل',`<div class="metrics"><div class="metric"><span>إجمالي الطلبات</span><strong>${report.order_count}</strong></div><div class="metric"><span>مشتريات مسلّمة</span><strong>${money(report.lifetime_value)}</strong></div><div class="metric"><span>طلبات مفتوحة</span><strong>${money(report.open_balance)}</strong></div></div>
    <p><strong>${esc(c.name)}</strong> · <bdi>${esc(c.phone||'—')}</bdi> · <bdi>${esc(c.email)}</bdi></p><div class="buttons">${button('تصدير التقرير CSV','export-customer','btn line')}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>الطلب</th><th>التاريخ</th><th>الحالة</th><th>الإجمالي</th></tr></thead><tbody>${report.orders.map(o=>`<tr><td>${orderNo(o.id)}</td><td>${esc(o.created)}</td><td>${states[o.state]||o.state}</td><td>${money(o.total)}</td></tr>`).join('')||'<tr><td colspan="4">لا توجد طلبات.</td></tr>'}</tbody></table></div>`);
}
function csvDownload(filename,rows){
  const text='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function csvParse(source){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<source.length;i++){const ch=source[i];if(ch==='"'){if(quoted&&source[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(ch===','&&!quoted){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}else cell+=ch;}
  if(cell||row.length){row.push(cell);rows.push(row);}if(!rows.length)return [];
  const keys=rows.shift().map(x=>x.replace(/^\uFEFF/,'').trim());return rows.map(values=>Object.fromEntries(keys.map((key,index)=>[key,(values[index]||'').trim()])));
}
function importProductsModal(){modal('استيراد أصناف CSV',form('catalog-import',`<p class="muted">ارفع ملف UTF-8 مفصولًا بفواصل. يتحدث الصنف عند تطابق الاسم والقسم؛ الأسعار بالريال والمخزون بوحدات صحيحة. القسم يجب أن يطابق رمز slug الظاهر في إدارة الأقسام.</p>${field('ملف الأصناف','csv','file','required accept=".csv,text/csv"')}<p><a href="/catalog-template.csv" download>تنزيل قالب الاستيراد</a></p>`,'معاينة واستيراد'));}
function adminUserEditor(id){
  const u=adminUsers.find(x=>x.id===id)||{name:'',email:'',phone:'',active:1,permissions_json:'[]'},selected=permissionListUi(u.permissions_json),items=[['dashboard.view','لوحة المتابعة'],['orders.view','عرض الطلبات'],['orders.manage','إدارة الطلبات'],['catalog.manage','الأصناف والأقسام'],['catalog.import','استيراد الأصناف'],['customers.manage','العملاء'],['pharmacies.manage','الصيدليات'],['staff.manage','إدارة الموظفين'],['payments.manage','المدفوعات'],['accounting.view','عرض المحاسبة'],['accounting.manage','تعديل المحاسبة'],['notifications.manage','الإشعارات'],['ui.manage','تخصيص الواجهة'],['services.manage','الخدمات']];
  modal(id?'تعديل صلاحيات الإدارة':'إضافة مستخدم إدارة',form(id?'admin-user-edit':'admin-user-new',`<input type="hidden" name="id" value="${id||''}">`+field('الاسم','name','text',`required maxlength="120" value="${esc(u.name)}"`)+field('البريد الإلكتروني','email','email',`required dir="ltr" value="${esc(u.email)}"`)+field('رقم الهاتف','phone','tel',`dir="ltr" value="${esc(u.phone||'')}"`)+(id?'':field('كلمة المرور','password','password','required minlength="8"'))+`<div class="settings-grid">${items.map(([cap,label])=>`<label class="field"><span><input type="checkbox" name="perm_${cap}" ${selected.includes(cap)||!id&&cap==='dashboard.view'?'checked':''} ${cap==='dashboard.view'?'disabled':''}> ${label}</span></label>`).join('')}</div>${id?`<label class="field"><span><input type="checkbox" name="active" ${u.active?'checked':''}> الحساب فعال</span></label>`:''}<p class="muted">صلاحية لوحة المتابعة مطلوبة لحسابات الإدارة. لا يمكن تقييد حساب مالك النظام.</p>`,'حفظ الصلاحيات'));
}
async function refreshAccounting(from,to){
  accountingData=await api('accounting?from='+encodeURIComponent(from||'')+'&to='+encodeURIComponent(to||''));
  page='workspace';workspace();
}
function changeOrder(id,state){
  const o=orders.find(o=>o.id===id);
  if(!o) return;
  let controls='';
  if(state==='assigned'){
    controls=`<label class="field">مندوب التوصيل<select name="agent_id" required><option value="">اختر مندوبًا</option>${admin.agents.filter(a=>a.active).map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>`;
  }
  if(state==='ready'&&o.kind==='request'){
    controls=field('الإجمالي (ر.ي)','total','number','required min="0" max="1000000" step=".01"');
  }
  modal('تحديث طلب '+orderNo(id),form('change',`<p>الحالة الجديدة: ${states[state]}</p><input type="hidden" name="id" value="${id}"><input type="hidden" name="state" value="${state}">${controls}`,'تأكيد'));
}
async function adjust(id,delta,fromCart=false){
  const p=products.find(p=>p.id===id), current=cart.get(id)||0;
  if(delta>0&&(!p||current>=p.stock||current>=99)){notify('لا تتوفر كمية إضافية.');return;}
  const next=current+delta;
  if(next>0) cart.set(id,next); else cart.delete(id);
  shell();
  showCart();
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-act]');
  if(!b) return;
  const act=b.dataset.act,key=b.dataset.id,id=Number(key);
  try {
    switch(act){
      case 'home': case 'catalog': case 'orders': case 'workspace': case 'wholesale': return await go(act);
      case 'reset-catalog': query='';filter='all';$('search-input').value='';return renderProducts();
      case 'category': filter=key;return renderProducts();
      case 'choose-medicine': {
        const p=products.find(x=>x.id===id),target=b.dataset.target;if(!p)return;
        if(target==='search-input'){$('search-input').value=p.name;query=p.name;filter=p.category;renderProducts();$('search-suggestions').innerHTML='';$('catalog').scrollIntoView({behavior:'smooth'});}
        else {const input=document.querySelector('[name="request"]');if(input){input.value=p.name;$('medicine-suggestions').innerHTML='';input.focus();}}
        return;
      }
      case 'locate': {
        const formEl=b.closest('form');if(!navigator.geolocation){notify('المتصفح لا يدعم تحديد الموقع. استخدم حقل الإحداثيات.');return;}
        b.disabled=true;navigator.geolocation.getCurrentPosition(pos=>{setLocation(formEl,pos.coords.latitude,pos.coords.longitude);b.disabled=false;notify('تم تحديد موقعك.');},()=>{b.disabled=false;notify('تعذر تحديد الموقع. اسمح بإذن الموقع أو الصق رابط الخريطة.');},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});return;
      }
      case 'login': afterLogin=null;return login(false,null,false,false);
      case 'employee-login': afterLogin=null;return login(false,null,true);
      case 'pharmacy-login': afterLogin=null;return login(false,null,false,true);
      case 'switch': afterLogin=null;return login(false,null,user&&user.role!=='customer',user?.account_type==='pharmacy');
      case 'show-login': return login();
      case 'show-register': return login(true);
      case 'demo': return await signedIn(await api('demo','POST',{role:key}));
      case 'account': return account();
      case 'logout': await api('logout','POST');user=null;cart.clear();tab='orders';orderFilter='all';$('dialog').close();return await go('home');
      case 'close': $('dialog').close();return;
      case 'cart': return showCart();
      case 'add': return await adjust(id,1);
      case 'add-cart': return await adjust(id,1,true);
      case 'minus': return await adjust(id,-1,true);
      case 'prescription': case 'medicine-photo': case 'named': case 'checkout': return checkout(act);
      case 'wholesale-checkout': return checkout('wholesale');
      case 'tab': tab=key;return await go('workspace');
      case 'assistant': return openAssistant();
      case 'refresh-monitor': return await go('workspace');
      case 'refresh-orders': await go('orders');notify('تم تحديث حالات طلباتك.');return;
      case 'new-pharmacy': return editPharmacy(null);
      case 'pharmacy-edit': return editPharmacy(id);
      case 'import-products': return importProductsModal();
      case 'new-admin-user': return adminUserEditor(null);
      case 'admin-user-edit': return adminUserEditor(id);
      case 'retry-notification': await api('notifications/'+id,'PATCH',{});notify('أعيدت الرسالة إلى قائمة الإرسال.');return await go('workspace');
      case 'status': orderFilter=key;return workspace();
      case 'product': return editProduct(id);
      case 'profile': return editProfile();
      case 'new-customer': return customerForm(null);
      case 'customer-edit': return customerForm(id);
      case 'customer-report': return customerReportView(await api('customers/'+id+'/report'));
      case 'new-category': return editCategory(null);
      case 'category-edit': return editCategory(id);
      case 'payment-method-edit': return paymentMethodEditor(id);
      case 'new-payment-method': return paymentMethodEditor(null);
      case 'new-expense': return modal('تسجيل مصروف',form('expense',field('التصنيف','category','text','required maxlength="80" value="مصروفات تشغيلية"')+
        field('الوصف','description','text','required maxlength="240" placeholder="إيجار، رواتب، مشتريات..."')+
        field('المبلغ (ر.ي)','amount','number','required min="0.01" max="1000000000" step=".01"'),'حفظ المصروف'));
      case 'payment-review': return paymentReview(id);
      case 'submit-payment': return paymentForm(id);
      case 'payment-proof': return modal('إيصال الدفع',`<img class="thumb" src="/api/orders/${Number(b.dataset.order)||Number(key)}/payment-proof/${id}" alt="صورة إيصال التحويل">`);
      case 'export-ledger': if(accountingData)return csvDownload('ledger-'+accountingData.from+'-'+accountingData.to+'.csv', [['التاريخ','النوع','التصنيف','الوصف','رقم الطلب','المبلغ'],...accountingData.entries.map(e=>[e.created,e.type==='income'?'إيراد':'مصروف',e.category,e.description,e.order_id||'',e.amount/100])]);return;
      case 'export-customer': if(lastCustomerReport){const r=lastCustomerReport;return csvDownload('customer-'+r.customer.id+'.csv',[['العميل','البريد','الهاتف','الطلب','التاريخ','الحالة','الإجمالي'],...r.orders.map(o=>[r.customer.name,r.customer.email,r.customer.phone,orderNo(o.id),o.created,states[o.state]||o.state,o.total/100])]);}return;
      case 'new-agent': return editAgent(null);
      case 'agent-edit': return editAgent(id);
      case 'reassign-agent': return reassignAgent(id);
      case 'image': return modal('صورة الوصفة',`<img class="thumb" src="/api/orders/${id}/image" alt="صورة الوصفة الطبية">`);
      case 'ready': case 'assign': case 'cancel': case 'delivering': case 'delivered':
        return changeOrder(id,{assign:'assigned',cancel:'cancelled'}[act]||act);
      default: break;
    }
  } catch(error){notify(error.message);}
});
function fileData(file){
  if(!file||file.size===0) return null;
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024) throw new Error('اختر صورة JPG أو PNG لا تتجاوز 5 ميغابايت.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('تعذر قراءة الصورة.'));
    reader.readAsDataURL(file);
  });
}
document.addEventListener('submit',async event=>{
  const target=event.target;
  event.preventDefault();
  if(target.id==='search-form'){query=$('search-input').value;filter='all';renderProducts();$('catalog').scrollIntoView({behavior:'smooth'});return;}
  if(target.id==='accounting-range'){const values=Object.fromEntries(new FormData(target));try{await refreshAccounting(values.from,values.to);}catch(error){notify(error.message);}return;}
  const kind=target.dataset.kind;
  if(!kind) return;
  const btn=target.querySelector('[type=submit]'), errorBox=target.querySelector('.error');
  if(btn.disabled) return;
  btn.disabled=true;errorBox.textContent='';
  const values=Object.fromEntries(new FormData(target));
  try{
    if(kind==='login'||kind==='register') return await signedIn(await api(kind,'POST',values));
    if(kind==='order'){
      const {mode,name,phone,address,request,image,payment_method_id,payment_reference,payment_proof,latitude,longitude}=values;
      const result=await api('orders','POST',{kind:mode==='wholesale'?'wholesale':mode==='checkout'?'catalog':'request',request_mode:mode,name,phone,address,request,
        latitude:latitude===''?null:Number(latitude),longitude:longitude===''?null:Number(longitude),payment_method_id:Number(payment_method_id),payment_reference,
        payment_proof:await fileData(payment_proof),image:await fileData(image),items:[...cart].map(([id,quantity])=>({id,quantity}))});
      if(mode==='checkout'||mode==='wholesale') cart.clear();
      $('dialog').close();
      await go('orders');notify('تم إرسال الطلب '+orderNo(result.id));return;
    }
    if(kind==='payment-review'){
      await api('payments/'+values.id,'PATCH',{status:values.status});
      $('dialog').close();
      await go('workspace');
      notify(values.status==='confirmed'?'تم اعتماد الدفعة وتسجيلها في الحسابات.':'تم رفض الدفعة وتحديث حالتها.');
      return;
    }
    if(kind==='change'){
      const payload={state:values.state,agent_id:Number(values.agent_id),total:values.total===undefined?undefined:Math.round(Number(values.total)*100)};
      await api('orders/'+values.id,'PATCH',payload);
    }
    if(kind==='product'){
      const {id,name,english,generic_name,brand,strength,dosage_form,package_size,manufacturer,registration_no,barcode,category,price,cost,wholesale_price,stock,active}=values;
      await api(id?'products/'+id:'products',id?'PATCH':'POST',{name,english,generic_name,brand,strength,dosage_form,package_size,manufacturer,registration_no,barcode,category,price:Math.round(Number(price)*100),cost:Math.round(Number(cost)*100),wholesale_price:Math.round(Number(wholesale_price)*100),stock:Number(stock),active:active==='on'});
    }
    if(kind==='catalog-import'){
      const file=target.querySelector('[name="csv"]').files[0];if(!file||file.size>6*1024*1024)throw new Error('اختر ملف CSV لا يتجاوز 6 ميغابايت.');
      const rows=csvParse(await file.text());const result=await api('products/import','POST',{rows});$('dialog').close();await go('workspace');notify(`تم استيراد الأصناف: إضافة ${result.inserted} وتحديث ${result.updated}.`);return;
    }
    if(kind==='agent-new'||kind==='agent-edit'){
      const {id,...data}=values;data.active=values.active==='on';
      await api(id?'agents/'+id:'agents',id?'PATCH':'POST',data);
    }
    if(kind==='profile'){
      user=await api('profile','PATCH',values);$('dialog').close();await go('home');notify('تم تحديث بياناتك.');return;
    }
    if(kind==='customer-new'||kind==='customer-edit'){
      const {id,...data}=values;await api(id?'customers/'+id:'customers',id?'PATCH':'POST',data);
    }
    if(kind==='category-new'||kind==='category-edit'){
      const {id,name,parent_id,active}=values;await api(id?'categories/'+id:'categories',id?'PATCH':'POST',{name,parent_id:parent_id||null,active:active==='on'});
    }
    if(kind==='expense') await api('accounting/expenses','POST',{category:values.category,description:values.description,amount:Math.round(Number(values.amount)*100)});
    if(kind==='pharmacy-new'||kind==='pharmacy-edit'){
      const {id,...data}=values;data.notify_whatsapp=values.notify_whatsapp==='on';data.notify_sms=values.notify_sms==='on';data.active=values.active==='on';
      await api(id?'pharmacies/'+id:'pharmacies',id?'PATCH':'POST',data);
    }
    if(kind==='notification-settings'){
      const settings=new FormData(target),payload={};
      for(const key of ['whatsapp_enabled','sms_enabled','group_customers','group_agents','group_pharmacies','group_admins','monitor_orders','monitor_stock','monitor_payments','monitor_delivery'])payload[key]=settings.has(key);
      for(const key of ['whatsapp_phone_number_id','whatsapp_api_version','sms_endpoint','sms_sender','pending_minutes','ready_minutes','delivery_minutes','payment_minutes','prescription_minutes','low_stock'])payload[key]=values[key];
      await api('notifications/settings','PATCH',payload);notify('تم حفظ إعدادات الإشعارات والمراقبة.');return await go('workspace');
    }
    if(kind==='ui-blocks'){let blocks;try{blocks=JSON.parse(values.blocks_json);}catch{throw new Error('صيغة JSON غير صحيحة.');}uiBlocks=await api('ui-blocks','PUT',{blocks});uiConfig.ui_blocks=uiBlocks.filter(b=>b.visible);notify('تم حفظ ونشر المربعات والواجهات.');return await go('workspace');}
    if(kind==='ui-settings'){uiConfig=await api('ui-settings','PATCH',values);document.documentElement.style.setProperty('--green',uiConfig.ui_accent);notify('تم تحديث مظهر الواجهة.');return await go('workspace');}
    if(kind==='service-settings'){
      const settings=new FormData(target),payload={};for(const key of ['feature_catalog','feature_prescription','feature_photo_search','feature_named_order','feature_location','feature_delivery','feature_wholesale','feature_ai'])payload[key]=settings.has(key);
      serviceConfig=await api('service-settings','PATCH',payload);notify('تم تحديث الخدمات الظاهرة للعملاء.');return await go('workspace');
    }
    if(kind==='access-settings'){
      const settings=new FormData(target),payload={agent_can_orders_view:settings.has('agent_can_orders_view'),agent_can_delivery_update:settings.has('agent_can_delivery_update')};
      accessConfig=await api('access-settings','PATCH',payload);notify('تم تحديث صلاحيات المندوبين.');return await go('workspace');
    }
    if(kind==='admin-user-new'||kind==='admin-user-edit'){
      const data={name:values.name,email:values.email,phone:values.phone,password:values.password,active:values.active==='on',permissions:Object.keys(values).filter(k=>k.startsWith('perm_')&&values[k]==='on').map(k=>k.slice(5))};
      if(kind==='admin-user-edit'){await api('admin-users/'+values.id,'PATCH',data);if(Number(values.id)===user.id)user.permissions_json=JSON.stringify(data.permissions);}else await api('admin-users','POST',data);
      $('dialog').close();await go('workspace');notify('تم حفظ حساب الإدارة وصلاحياته.');return;
    }
    if(kind==='assistant'){
      const question=values.question;assistantHistory.push({role:'user',content:question});
      const result=await api('assistant','POST',{question,history:assistantHistory.slice(0,-1).slice(-8)});assistantHistory.push({role:'assistant',content:result.answer});
      const box=$('assistant-messages');if(box){box.innerHTML=assistantHistory.map(m=>`<div class="assistant-message ${m.role}">${esc(m.content)}</div>`).join('');}
      target.reset();return;
    }
    $('dialog').close();await go('workspace');notify('تم حفظ التحديث.');
  }catch(error){errorBox.textContent=error.message;}
  finally{btn.disabled=false;}
});
document.addEventListener('input',e=>{
  if(e.target.id==='search-input'){query=e.target.value;filter='all';renderProducts();medicineSuggestions(e.target.value,'search-input',$('search-suggestions'));}
  if(e.target.id==='customer-search'){const q=searchKey(e.target.value);document.querySelectorAll('[data-customer-row]').forEach(row=>row.hidden=!searchKey(row.dataset.customerRow).includes(q));}
  if(e.target.dataset.medicineQuery!==undefined) medicineSuggestions(e.target.value,e.target.id==='search-input'?'search-input':'request',document.getElementById(e.target.id==='search-input'?'search-suggestions':'medicine-suggestions'));
  if(e.target.dataset.locationText!==undefined){const match=parseLocation(e.target.value);if(match)setLocation(e.target.closest('form'),match[0],match[1]);}
});
document.addEventListener('change',e=>{if(e.target.matches('[data-payment-select]'))updatePaymentInfo(e.target);if(e.target.id==='category-filter'){filter=e.target.value;renderProducts();}});
try{
  [user,products,categories,paymentMethods,uiConfig]=await Promise.all([api('me'),api('products'),api('categories'),api('payment-methods'),api('public-config')]);
  serviceConfig=uiConfig;accessConfig={agent_can_orders_view:uiConfig.agent_can_orders_view!=='0',agent_can_delivery_update:uiConfig.agent_can_delivery_update!=='0'};
  await go(user&&user.role!=='customer'?'workspace':'home');
}catch(error){$('main').textContent='تعذر الاتصال بالخادم.';notify(error.message);}
})();
