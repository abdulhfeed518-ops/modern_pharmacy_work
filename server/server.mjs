import { createServer } from 'node:http';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categories, departmentSeed, seed } from './public/catalog.js';

const base = fileURLToPath(new URL('.', import.meta.url));
const data = process.env.PHARMACY_DATA || join(base, 'data');
mkdirSync(data, {recursive:true});
const db = new DatabaseSync(join(data, 'pharmacy.sqlite'));
db.exec(readFileSync(join(base,'schema.sql'),'utf8'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
const get = (sql,...args) => db.prepare(sql).get(...args);
const all = (sql,...args) => db.prepare(sql).all(...args);
const run = (sql,...args) => db.prepare(sql).run(...args);
db.exec(`CREATE TABLE IF NOT EXISTS ui_blocks (id INTEGER PRIMARY KEY, surface TEXT NOT NULL CHECK(surface IN ('customer','admin')), group_name TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', action TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT 'grid', visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0,1)), sort_order INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT (datetime('now')))`);
if (!get('SELECT id FROM ui_blocks LIMIT 1')) { const defaults=[['customer','خدمات الصيدلية','إرسال وصفة','ارفع صورة لمراجعتها','prescription','file',1,10],['customer','خدمات الصيدلية','البحث بصورة','صوّر عبوة الدواء','medicine-photo','pill',1,20],['customer','خدمات الصيدلية','طلب بالاسم','اكتب اسم الدواء','named','search',1,30],['customer','خدمات الصيدلية','تصفح الأصناف','اختر من الكتالوج','catalog','grid',1,40],['admin','مربعات الطلبات','طلبات جديدة','طلبات بانتظار المراجعة','orders-pending','clock',1,10],['admin','مربعات الطلبات','طلبات جاهزة','طلبات بانتظار التعيين','orders-ready','truck',1,20],['admin','مربعات الطلبات','الدفعات المعلقة','مراجعة التحويلات','payments-pending','wallet',1,30],['admin','مربعات الطلبات','المخزون المنخفض','أصناف تحتاج إعادة طلب','stock-low','pill',1,40]]; for(const [surface,group_name,title,description,action,icon,visible,sort_order] of defaults) run('INSERT INTO ui_blocks(surface,group_name,title,description,action,icon,visible,sort_order) VALUES(?,?,?,?,?,?,?,?)',surface,group_name,title,description,action,icon,visible,sort_order); }
const userColumns = all('PRAGMA table_info(users)').map(column=>column.name);
if (!userColumns.includes('phone')) db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
if (!userColumns.includes('address')) db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''");
if (!userColumns.includes('active')) db.exec('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))');
if (!userColumns.includes('account_type')) db.exec("ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'customer' CHECK(account_type IN ('customer','pharmacy'))");
if (!userColumns.includes('business_name')) db.exec("ALTER TABLE users ADD COLUMN business_name TEXT NOT NULL DEFAULT ''");
if (!userColumns.includes('license_no')) db.exec("ALTER TABLE users ADD COLUMN license_no TEXT NOT NULL DEFAULT ''");
if (!userColumns.includes('latitude')) db.exec('ALTER TABLE users ADD COLUMN latitude REAL');
if (!userColumns.includes('longitude')) db.exec('ALTER TABLE users ADD COLUMN longitude REAL');
if (!userColumns.includes('notify_whatsapp')) db.exec('ALTER TABLE users ADD COLUMN notify_whatsapp INTEGER NOT NULL DEFAULT 0 CHECK(notify_whatsapp IN (0,1))');
if (!userColumns.includes('notify_sms')) db.exec('ALTER TABLE users ADD COLUMN notify_sms INTEGER NOT NULL DEFAULT 0 CHECK(notify_sms IN (0,1))');
if (!userColumns.includes('permissions_json')) db.exec("ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '[]'");
const productColumns=all('PRAGMA table_info(products)').map(column=>column.name);
if (!productColumns.includes('cost')) db.exec('ALTER TABLE products ADD COLUMN cost INTEGER NOT NULL DEFAULT 0 CHECK(cost>=0)');
if (!productColumns.includes('wholesale_price')) db.exec('ALTER TABLE products ADD COLUMN wholesale_price INTEGER NOT NULL DEFAULT 0 CHECK(wholesale_price>=0)');
for(const [column,type] of [['generic_name',"TEXT NOT NULL DEFAULT ''"],['brand',"TEXT NOT NULL DEFAULT ''"],['strength',"TEXT NOT NULL DEFAULT ''"],['dosage_form',"TEXT NOT NULL DEFAULT ''"],['package_size',"TEXT NOT NULL DEFAULT ''"],['manufacturer',"TEXT NOT NULL DEFAULT ''"],['registration_no',"TEXT NOT NULL DEFAULT ''"],['barcode',"TEXT NOT NULL DEFAULT ''"]])if(!productColumns.includes(column))db.exec(`ALTER TABLE products ADD COLUMN ${column} ${type}`);
const itemColumns=all('PRAGMA table_info(order_items)').map(column=>column.name);
if (!itemColumns.includes('unit_cost')) db.exec('ALTER TABLE order_items ADD COLUMN unit_cost INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost>=0)');
const orderColumns=all('PRAGMA table_info(orders)').map(column=>column.name);
if (!orderColumns.includes('payment_method_id')) db.exec('ALTER TABLE orders ADD COLUMN payment_method_id INTEGER REFERENCES payment_methods(id)');
if (!orderColumns.includes('wholesale')) db.exec('ALTER TABLE orders ADD COLUMN wholesale INTEGER NOT NULL DEFAULT 0 CHECK(wholesale IN (0,1))');
if (!orderColumns.includes('latitude')) db.exec('ALTER TABLE orders ADD COLUMN latitude REAL');
if (!orderColumns.includes('longitude')) db.exec('ALTER TABLE orders ADD COLUMN longitude REAL');
const paymentMethodColumns=all('PRAGMA table_info(payment_methods)').map(column=>column.name);
if (!paymentMethodColumns.includes('requires_prepaid')) db.exec('ALTER TABLE payment_methods ADD COLUMN requires_prepaid INTEGER NOT NULL DEFAULT 0 CHECK(requires_prepaid IN (0,1))');
function tx(work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
function passwordHash(value, salt=randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(value,salt,64).toString('hex');
}
function correctPassword(raw, stored) {
  return timingSafeEqual(Buffer.from(stored),Buffer.from(passwordHash(raw,stored.split(':')[0])));
}
const demos = {
  customer:['عميل تجريبي','customer@demo.test'],
  admin:['إدارة الصيدلية','admin@demo.test'],
  agent:['وكيل التوصيل','agent@demo.test']
};
tx(() => {
  const defaults={whatsapp_enabled:'0',sms_enabled:'0',group_customers:'1',group_pharmacies:'1',group_agents:'1',group_admins:'1',whatsapp_phone_number_id:'',whatsapp_api_version:'v22.0',sms_endpoint:'',sms_sender:'',monitor_orders:'1',monitor_stock:'1',monitor_payments:'1',monitor_delivery:'1',pending_minutes:'20',ready_minutes:'30',delivery_minutes:'90',payment_minutes:'30',prescription_minutes:'20',low_stock:'5',feature_catalog:'1',feature_prescription:'1',feature_photo_search:'1',feature_named_order:'1',feature_location:'1',feature_delivery:'1',feature_wholesale:'1',feature_ai:'1',ui_accent:'#087b68',ui_layout:'cards',ui_hero_title:'صحتك أقرب مما تتخيّل.',ui_hero_subtitle:'ابحث عن دوائك أو أرسل وصفتك واطلب التوصيل إلى منزلك.',agent_can_orders_view:'1',agent_can_delivery_update:'1'};
  for (const [key,value] of Object.entries(defaults)) run('INSERT INTO app_settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO NOTHING',key,value);
  const defaultPaymentMethods=[
    ['cash-on-delivery','الدفع عند الاستلام','cash','manual','','','الدفع نقدًا عند استلام الطلب.','',1,0,0],
    ['cash-before-receipt','نقدًا قبل الاستلام','cash','manual','','','تسديد نقدي لدى الصيدلية قبل إرسال الطلب للتوصيل.','',1,1,5],
    ['jeeb','محفظة جيب','wallet','manual','','','أكمل التحويل إلى حساب الصيدلية، ثم أرسل رقم العملية أو صورة الإيصال.','',1,0,10],
    ['jawali','محفظة جوالي','wallet','manual','','','أكمل التحويل إلى حساب الصيدلية، ثم أرسل رقم العملية أو صورة الإيصال.','',1,0,20],
    ['flousak','محفظة فلوسك','wallet','manual','','','أكمل التحويل إلى حساب الصيدلية، ثم أرسل رقم العملية أو صورة الإيصال.','',1,0,30],
    ['one-cash','محفظة ون كاش','wallet','manual','','','أكمل التحويل إلى حساب الصيدلية، ثم أرسل رقم العملية أو صورة الإيصال.','',1,0,40]
  ];
  for (const row of defaultPaymentMethods) run('INSERT INTO payment_methods(code,name,kind,mode,account_name,account_number,instructions,checkout_url,active,requires_prepaid,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING',...row);
  for (const [slug,name,parent] of departmentSeed) {
    const parentId=parent?get('SELECT id FROM categories WHERE slug=?',parent)?.id:null;
    run('INSERT INTO categories(slug,name,parent_id) VALUES(?,?,?) ON CONFLICT(slug) DO UPDATE SET name=excluded.name,parent_id=excluded.parent_id',slug,name,parentId);
  }
  const marketId=get("SELECT id FROM categories WHERE slug='market'")?.id;
  if(marketId)run("UPDATE categories SET parent_id=? WHERE id<>?",marketId,marketId);
  if (!get('SELECT id FROM products LIMIT 1')) {
    for (const row of seed) run('INSERT INTO products(name,english,category,price,stock,image,cost,wholesale_price) VALUES(?,?,?,?,?,?,?,?)',...row);
  } else {
    for (const row of seed) run('UPDATE products SET cost=?,wholesale_price=? WHERE name=? AND wholesale_price=0 AND price=?',row[6],row[7],row[0],row[3]);
  }
  for (const [role,[name,email]] of Object.entries(demos)) {
    if (!get('SELECT id FROM users WHERE email=?',email)) {
      run('INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)',name,email,passwordHash('PharmacyDemo2026!'),role);
    }
  }
  const adminId=get("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1")?.id;
  if (adminId) run("INSERT OR IGNORE INTO ledger_entries(type,category,description,amount,order_id,created_by) SELECT 'income','مبيعات الطلبات','تحصيل الطلب #'||o.id,o.total,o.id,? FROM orders o LEFT JOIN ledger_entries l ON l.order_id=o.id WHERE o.state='delivered' AND o.total>0 AND l.id IS NULL",adminId);
});
const digest = token => createHash('sha256').update(token).digest('hex');
const ownerAdminId=Number(get("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1")?.id||0);
const agentCapabilities=['orders.view','delivery.update'];
const adminCapabilities=['dashboard.view','orders.view','orders.manage','catalog.manage','catalog.import','customers.manage','pharmacies.manage','staff.manage','payments.manage','accounting.view','accounting.manage','notifications.manage','ui.manage','services.manage'];
const capabilityList=()=>{const s=settingsMap();return agentCapabilities.filter(c=>s[c==='orders.view'?'agent_can_orders_view':'agent_can_delivery_update']==='1');};
function isOwnerAdmin(user){return user?.role==='admin'&&user.id===ownerAdminId;}
function hasCapability(user,cap){if(isOwnerAdmin(user))return true;if(user?.role==='admin'){let list=[];try{list=JSON.parse(user.permissions_json||'[]');}catch{}return list.includes('*')||list.includes(cap)||cap==='orders.view'&&list.includes('orders.manage')||cap==='accounting.view'&&list.includes('accounting.manage')||cap==='catalog.manage'&&list.includes('catalog.import');}return user?.role==='agent'&&capabilityList().includes(cap);}
function requireCapability(user,cap){if(!hasCapability(user,cap))fail(403,'صلاحية هذا القسم غير متاحة لحسابك. اطلب من الإدارة تعديل الصلاحيات.');}
function capabilityForRequest(path,method,user){
  if(path==='/api/admin'&&method==='GET')return 'dashboard.view';
  if(path==='/api/orders'&&method==='GET')return user?.role==='agent'?'orders.view':user?.role==='admin'?'orders.view':null;
  if(/^\/api\/orders\/\d+\/(?:agent|image|payment-proof\/\d+)$/.test(path)&&method==='GET')return path.includes('/payment-proof/')?'payments.manage':user?.role==='admin'?'orders.view':null;
  if(/^\/api\/orders\/\d+\/agent$/.test(path)&&method==='PATCH')return 'orders.manage';
  if(/^\/api\/orders\/\d+$/.test(path)&&method==='PATCH')return user?.role==='agent'?'delivery.update':'orders.manage';
  if(path==='/api/products/import')return 'catalog.import';
  if(/^\/api\/products(?:\/\d+)?$/.test(path)&&method!=='GET'||/^\/api\/categories(?:\/\d+)?$/.test(path)&&method!=='GET')return 'catalog.manage';
  if(path.startsWith('/api/customers'))return 'customers.manage';
  if(path.startsWith('/api/pharmacies'))return 'pharmacies.manage';
  if(path.startsWith('/api/agents')||path.startsWith('/api/admin-users'))return 'staff.manage';
  if(path.startsWith('/api/accounting'))return method==='GET'?'accounting.view':'accounting.manage';
  if(path.startsWith('/api/payments')||path.startsWith('/api/payment-methods'))return 'payments.manage';
  if(path==='/api/notifications/settings'||path==='/api/alerts'||path==='/api/notifications'&&user?.role==='admin'||/^\/api\/notifications\/\d+$/.test(path))return 'notifications.manage';
  if(path==='/api/ui-settings'||path==='/api/ui-blocks')return 'ui.manage';
  if(path==='/api/access-settings'||path.startsWith('/api/admin-users'))return 'staff.manage';
  if(path==='/api/service-settings')return 'services.manage';
  return null;
}
const cookieToken = req => /(?:^|;\s*)session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
function session(req) {
  const token = cookieToken(req);
  const user=token&&get('SELECT users.id,name,email,role,phone,address,account_type,business_name,license_no,latitude,longitude,notify_whatsapp,notify_sms,permissions_json FROM users JOIN sessions ON users.id=user_id WHERE token=? AND expires>? AND users.active=1',digest(token),Date.now());
  return user?{...user,is_owner:isOwnerAdmin(user)}:null;
}
function settingsMap(){return Object.fromEntries(all('SELECT setting_key,setting_value FROM app_settings').map(x=>[x.setting_key,x.setting_value]));}
function queueNotification(userId,event,message){
  const recipient=get('SELECT id,role,account_type,phone,notify_whatsapp,notify_sms,active FROM users WHERE id=?',userId);if(!recipient?.active)return;
  run("INSERT INTO notifications(user_id,channel,event,body,status,sent_at) VALUES(?,'inapp',?,?,'sent',datetime('now'))",userId,event,message);
  const conf=settingsMap(),group=recipient.role==='admin'?'admins':recipient.role==='agent'?'agents':recipient.account_type==='pharmacy'?'pharmacies':'customers';
  for(const [channel,enabled,consent] of [['whatsapp','whatsapp_enabled','notify_whatsapp'],['sms','sms_enabled','notify_sms']])
    if(conf[enabled]==='1'&&conf['group_'+group]==='1'&&recipient[consent]&&recipient.phone)run('INSERT INTO notifications(user_id,channel,event,body) VALUES(?,?,?,?)',userId,channel,event,message);
}
function notifyAdmins(event,message){for(const a of all("SELECT id FROM users WHERE role='admin' AND active=1"))queueNotification(a.id,event,message);}
function notificationRows(user){
  const sql=`SELECT n.id,n.user_id,n.channel,n.event,n.body,n.status,n.attempts,n.error,n.created,n.sent_at,u.name AS recipient,u.phone,u.role,u.account_type
    FROM notifications n LEFT JOIN users u ON u.id=n.user_id ${user.role==='admin'?'':'WHERE n.user_id=?'} ORDER BY n.id DESC LIMIT 300`;
  return all(sql,...(user.role==='admin'?[]:[user.id]));
}
let dispatchingNotifications=false;
async function dispatchOne(){
  if(dispatchingNotifications)return;dispatchingNotifications=true;
  let selectedRow=null;
  try{
    const conf=settingsMap();
    const waReady=Boolean(process.env.WHATSAPP_ACCESS_TOKEN&&conf.whatsapp_phone_number_id);
    const smsReady=Boolean(process.env.SMS_GATEWAY_TOKEN&&conf.sms_endpoint);
    const row=all("SELECT n.*,u.phone FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.status='pending' AND ((n.channel='whatsapp' AND ?=1) OR (n.channel='sms' AND ?=1)) ORDER BY n.id LIMIT 1",waReady?1:0,smsReady?1:0)[0];
    if(!row)return;selectedRow=row;
    const token=row.channel==='whatsapp'?process.env.WHATSAPP_ACCESS_TOKEN:process.env.SMS_GATEWAY_TOKEN;
    const endpoint=row.channel==='whatsapp'?`https://graph.facebook.com/${conf.whatsapp_api_version||'v22.0'}/${conf.whatsapp_phone_number_id}/messages`:conf.sms_endpoint;
    const body=row.channel==='whatsapp'?{messaging_product:'whatsapp',to:String(row.phone).replace(/\D/g,''),type:'text',text:{body:row.body}}:{to:row.phone,sender:conf.sms_sender||'',message:row.body,text:row.body};
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(body)});
    if(!response.ok)throw new Error('بوابة الإرسال أعادت HTTP '+response.status);
    run("UPDATE notifications SET status='sent',sent_at=datetime('now'),attempts=attempts+1,error='' WHERE id=?",row.id);
  }catch(error){
    if(selectedRow)run("UPDATE notifications SET status='failed',attempts=attempts+1,error=? WHERE id=?",str(String(error.message||error),400),selectedRow.id);
  }finally{dispatchingNotifications=false;}
}
function smartAlerts(){
  const s=settingsMap(),minute=(key,fallback)=>Math.max(1,Math.min(10080,Number.parseInt(s[key],10)||fallback)),alerts=[];
  if(s.monitor_orders==='1'){
    const t=minute('pending_minutes',20);for(const o of all("SELECT id,name,phone,created FROM orders WHERE state='pending' AND created<=datetime('now',?) ORDER BY created",'-'+t+' minutes'))alerts.push({kind:'order',severity:'urgent',title:'طلب بانتظار المراجعة',detail:`الطلب #${o.id} · ${o.name} · منذ ${o.created}`,order_id:o.id});
    const ready=minute('ready_minutes',30);for(const o of all("SELECT id,name,created FROM orders WHERE state='ready' AND created<=datetime('now',?) ORDER BY created",'-'+ready+' minutes'))alerts.push({kind:'dispatch',severity:'warning',title:'طلب جاهز بلا مندوب',detail:`الطلب #${o.id} · ${o.name} · منذ ${o.created}`,order_id:o.id});
  }
  if(s.monitor_delivery==='1'){const t=minute('delivery_minutes',90);for(const o of all("SELECT id,name,created FROM orders WHERE state='delivering' AND created<=datetime('now',?) ORDER BY created",'-'+t+' minutes'))alerts.push({kind:'delivery',severity:'urgent',title:'توصيل متأخر',detail:`الطلب #${o.id} · ${o.name} · بدأ ${o.created}`,order_id:o.id});}
  if(s.monitor_payments==='1'){const t=minute('payment_minutes',30);for(const p of all("SELECT p.id,p.order_id,o.name,p.created FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.status='pending' AND p.created<=datetime('now',?) ORDER BY p.created",'-'+t+' minutes'))alerts.push({kind:'payment',severity:'warning',title:'دفعة تنتظر التحقق',detail:`الطلب #${p.order_id} · ${p.name} · منذ ${p.created}`,order_id:p.order_id,payment_id:p.id});}
  if(s.monitor_stock==='1'){const t=minute('low_stock',5);for(const p of all('SELECT id,name,stock FROM products WHERE active=1 AND stock<=? ORDER BY stock,id',t))alerts.push({kind:'stock',severity:p.stock===0?'urgent':'warning',title:p.stock===0?'نفد المخزون':'مخزون منخفض',detail:`${p.name} · المتبقي ${p.stock}`,product_id:p.id});}
  const rx=minute('prescription_minutes',20);for(const o of all("SELECT o.id,o.name,o.created FROM orders o JOIN prescriptions p ON p.order_id=o.id WHERE o.state='pending' AND o.created<=datetime('now',?) ORDER BY o.created",'-'+rx+' minutes'))alerts.push({kind:'prescription',severity:'urgent',title:'وصفة تحتاج إلى مراجعة',detail:`الطلب #${o.id} · ${o.name}`,order_id:o.id});
  return alerts;
}
function authorize(user, ...roles) {
  if (!user) fail(401,'سجّل الدخول للمتابعة.');
  if (roles.length && !roles.includes(user.role)) fail(403,'ليست لديك صلاحية لهذه العملية.');
}
function fail(status,message) { throw Object.assign(new Error(message),{status}); }
const str = (v,max) => typeof v==='string' ? v.trim().slice(0,max) : '';
const orderNo=id=>'#'+String(id).padStart(4,'0');
function bounded(v,min,max) { return Number.isInteger(v) && v>=min && v<=max; }
function coordinates(input) {
  const hasLat=input.latitude!==undefined&&input.latitude!==null&&input.latitude!=='',hasLon=input.longitude!==undefined&&input.longitude!==null&&input.longitude!=='';
  if (!hasLat&&!hasLon) return {latitude:null,longitude:null};
  const latitude=Number(input.latitude),longitude=Number(input.longitude);
  if (!hasLat||!hasLon||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude< -90||latitude>90||longitude< -180||longitude>180) fail(400,'إحداثيات الموقع غير صحيحة.');
  return {latitude,longitude};
}
async function body(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) fail(415,'تنسيق الطلب غير مدعوم.');
  let size=0;
  const chunks=[];
  for await (const part of req) {
    size+=part.length;
    if (size>7_100_000) fail(413,'حجم الملف أكبر من الحد المسموح.');
    chunks.push(part);
  }
  try {
    const result=JSON.parse(Buffer.concat(chunks).toString());
    if (result && typeof result==='object' && !Array.isArray(result)) return result;
  } catch {}
  fail(400,'تعذر قراءة الطلب.');
}
function photo(data) {
  if (!data) return null;
  const parsed=/^data:(image\/(?:jpeg|png));base64,([a-zA-Z0-9+/]+={0,2})$/.exec(data);
  if (!parsed) fail(400,'اختر صورة بصيغة JPG أو PNG.');
  const bytes=Buffer.from(parsed[2],'base64');
  if (bytes.length>5*1024*1024) fail(413,'الحد الأقصى للصورة 5 ميغابايت.');
  const header=parsed[1]==='image/png' ? '89504e470d0a1a0a' : 'ffd8ff';
  if (!bytes.toString('hex',0,header.length/2).startsWith(header)) fail(400,'تعذر قراءة صورة الوصفة.');
  return [parsed[1],bytes];
}
function createOrder(user, input) {
  const name=str(input.name,120), phone=str(input.phone,40), address=str(input.address,350);
  if (!name || !/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone) || address.length<5) fail(400,'أدخل الاسم ورقم الهاتف وعنوان التوصيل.');
  const wholesale=user.account_type==='pharmacy';
  const conf=settingsMap();
  if(conf.feature_delivery!=='1')fail(403,'استقبال الطلبات والتوصيل متوقف حاليًا.');
  if(wholesale&&conf.feature_wholesale!=='1')fail(403,'خدمة طلبات الجملة متوقفة حاليًا.');
  if(!wholesale&&input.kind==='catalog'&&conf.feature_catalog!=='1')fail(403,'كتالوج المنتجات متوقف حاليًا.');
  if(input.kind==='request'&&input.image&&input.request_mode==='medicine-photo'&&conf.feature_photo_search!=='1')fail(403,'البحث بصورة الدواء متوقف حاليًا.');
  if(input.kind==='request'&&input.image&&input.request_mode!=='medicine-photo'&&conf.feature_prescription!=='1')fail(403,'رفع الوصفات متوقف حاليًا.');
  if(input.kind==='request'&&!input.image&&conf.feature_named_order!=='1')fail(403,'طلبات الدواء بالاسم متوقفة حاليًا.');
  if (wholesale&&input.kind!=='wholesale') fail(403,'حساب الصيدلية يرسل طلبات الجملة من بوابة الصيدليات.');
  if (!wholesale&&input.kind==='wholesale') fail(403,'طلب الجملة متاح لحسابات الصيدليات فقط.');
  const requestedKind=input.kind,kind=requestedKind==='wholesale'?'catalog':requestedKind;
  if (!['catalog','request'].includes(kind)||wholesale&&kind!=='catalog') fail(400,'نوع الطلب غير صالح.');
  const request=kind==='request'?str(input.request,600):'';
  const {latitude,longitude}=conf.feature_location==='1'?coordinates(input):{latitude:null,longitude:null};
  const image=kind==='request'?photo(input.image):null;
  const paymentProof=photo(input.payment_proof), transferReference=str(input.payment_reference,100);
  const method=get('SELECT * FROM payment_methods WHERE id=? AND active=1',Number(input.payment_method_id)||0);
  if (!method) fail(400,'اختر طريقة دفع متاحة.');
  if (wholesale&&method.kind!=='cash') fail(400,'طلبات الجملة تقبل الدفع عند الاستلام أو نقدًا قبل خروج الطلب فقط.');
  if (method.mode==='direct'&&!method.checkout_url) fail(409,'طريقة الدفع المباشر غير مكتملة الإعداد من الإدارة.');
  if (kind==='catalog'&&method.kind==='wallet'&&method.mode==='manual'&&!method.account_number) fail(409,'بيانات هذه المحفظة غير مكتملة. تواصل مع إدارة الصيدلية.');
  if (kind==='catalog'&&method.kind==='wallet'&&method.mode==='manual'&&!paymentProof&&!transferReference) fail(400,'أرفق إيصال التحويل أو أدخل رقم العملية.');
  if (kind==='request' && !request && !image) fail(400,'أدخل اسم الدواء أو أرفق صورة الوصفة أو العبوة.');
  const items=kind==='catalog'?input.items:[];
  if (!Array.isArray(items) || (kind==='catalog' && (!items.length || items.length>50))) fail(400,'أضف منتجات إلى السلة.');
  return tx(() => {
    run('UPDATE users SET phone=?,address=?,latitude=COALESCE(?,latitude),longitude=COALESCE(?,longitude) WHERE id=?',phone,address,latitude,longitude,user.id);
    const unique=new Set();
    const rows=items.map(({id,quantity}={})=>{
      if (!bounded(id,1,Number.MAX_SAFE_INTEGER) || !bounded(quantity,1,99) || unique.has(id)) fail(400,'تحقق من كميات السلة.');
      unique.add(id);
      const p=get('SELECT * FROM products WHERE id=? AND active=1',id);
      if (!p || p.stock<quantity) fail(409,'تغيّر توفر أحد المنتجات. راجع السلة.');
      const unitPrice=wholesale?p.wholesale_price:p.price;
      if (wholesale&&unitPrice<=0) fail(409,`سعر الجملة للصنف ${p.name} غير محدد من الإدارة.`);
      return {...p,price:unitPrice,quantity};
    });
    const total=rows.reduce((sum,p)=>sum+p.price*p.quantity,0);
    const id=Number(run('INSERT INTO orders(customer_id,kind,name,phone,address,request,latitude,longitude,total,payment_method_id,wholesale) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      user.id,kind,name,phone,address,request,latitude,longitude,total,method.id,wholesale?1:0).lastInsertRowid);
    for (const p of rows) {
      run('INSERT INTO order_items(order_id,product_id,name,unit_price,unit_cost,quantity) VALUES(?,?,?,?,?,?)',id,p.id,p.name,p.price,p.cost,p.quantity);
      run('UPDATE products SET stock=stock-? WHERE id=?',p.quantity,p.id);
    }
    if (image) run('INSERT INTO prescriptions VALUES(?,?,?)',id,...image);
    if (total>0) run('INSERT INTO payments(order_id,method_id,amount,reference,proof_mime,proof_image) VALUES(?,?,?,?,?,?)',id,method.id,total,transferReference,paymentProof?.[0]||'',paymentProof?.[1]||null);
    run('INSERT INTO order_events(order_id,actor_id,state) VALUES(?,?,?)',id,user.id,'pending');
    queueNotification(user.id,'order-created',`استلمنا طلبك رقم ${id}. ستظهر تحديثاته في صفحة «طلباتي».`);
    notifyAdmins('new-order',`وصل طلب جديد رقم ${id} من ${name}.`);
    return {id};
  });
}
function listOrders(user) {
  const filter={customer:'WHERE o.customer_id=?',agent:'WHERE o.agent_id=?',admin:''}[user.role];
  const args=filter?[user.id]:[];
  return all('SELECT o.*, u.name AS agent, pm.name AS payment_method_name,pm.kind AS payment_kind,pm.mode AS payment_mode,EXISTS(SELECT 1 FROM prescriptions WHERE order_id=o.id) AS has_image FROM orders o LEFT JOIN users u ON u.id=o.agent_id LEFT JOIN payment_methods pm ON pm.id=o.payment_method_id '+filter+' ORDER BY o.id DESC',...args).map(o=>{
    if (user.role==='agent') { delete o.request; delete o.has_image; }
    const payments=user.role==='agent'?[]:all(`SELECT p.id,p.amount,p.reference,p.status,p.created,CASE WHEN p.proof_image IS NULL THEN 0 ELSE 1 END AS has_proof,m.name AS method,m.kind,m.mode,m.account_name,m.account_number,m.instructions,m.checkout_url
      FROM payments p JOIN payment_methods m ON m.id=p.method_id WHERE p.order_id=? ORDER BY p.id DESC`,o.id);
    return {...o,payments,items:all('SELECT name,unit_price,quantity FROM order_items WHERE order_id=?',o.id),
      events:all('SELECT state,created FROM order_events WHERE order_id=? ORDER BY id',o.id)};
  });
}
function updateOrder(user,id,{state,agent_id,total}) {
  return tx(() => {
    const order=get('SELECT * FROM orders WHERE id=?',id);
    if (!order || (user.role==='agent' && order.agent_id!==user.id)) fail(404,'الطلب غير موجود.');
    const transitions=user.role==='agent'?{assigned:['delivering'],delivering:['delivered']}:
      {pending:['ready','cancelled'],ready:['assigned','cancelled'],assigned:['cancelled']};
    if (!transitions[order.state]?.includes(state)) fail(409,'لا يمكن الانتقال إلى هذه الحالة.');
    if (state==='cancelled'&&get("SELECT id FROM payments WHERE order_id=? AND status='confirmed' LIMIT 1",id)) fail(409,'تم تحصيل دفعة لهذا الطلب. عالج الاسترداد من الحسابات قبل الإلغاء.');
    let agent=order.agent_id, price=order.total;
    if (state==='assigned') {
      if (!get("SELECT id FROM users WHERE id=? AND role='agent' AND active=1",Number(agent_id)||0)) fail(400,'اختر وكيل توصيل فعالًا.');
      const selectedMethod=get('SELECT code,kind,requires_prepaid FROM payment_methods WHERE id=?',order.payment_method_id||0);
      const requiresPriorConfirmation=selectedMethod&&(selectedMethod.kind!=='cash'||selectedMethod.requires_prepaid&&selectedMethod.code!=='cash-on-delivery');
      if (requiresPriorConfirmation&&!get("SELECT id FROM payments WHERE order_id=? AND status='confirmed'",id)) fail(409,'يجب اعتماد الدفع المسبق من الإدارة قبل تعيين مندوب التوصيل.');
      agent=Number(agent_id);
    }
    if (state==='ready' && order.kind==='request') {
      if (!bounded(total,0,100000000)) fail(400,'أدخل إجمالي الطلب.');
      price=total;
    }
    if (state==='cancelled') run('UPDATE products SET stock=stock+(SELECT quantity FROM order_items WHERE order_id=? AND product_id=products.id) WHERE id IN (SELECT product_id FROM order_items WHERE order_id=?)',id,id);
    run('UPDATE orders SET state=?,agent_id=?,total=? WHERE id=?',state,agent,price,id);
    if (state==='ready'&&price>0&&!get("SELECT id FROM payments WHERE order_id=? AND status='pending'",id)) run('INSERT INTO payments(order_id,method_id,amount) VALUES(?,?,?)',id,order.payment_method_id||get("SELECT id FROM payment_methods WHERE code='cash-on-delivery'").id,price);
    run('INSERT INTO order_events(order_id,actor_id,state) VALUES(?,?,?)',id,user.id,state);
    const label={ready:'تم تجهيز طلبك وهو بانتظار التعيين.',assigned:'تم تعيين مندوب لطلبك.',delivering:'بدأ المندوب توصيل طلبك.',delivered:'تم تسليم طلبك.',cancelled:'تم إلغاء الطلب.'}[state];
    if(label)queueNotification(order.customer_id,'order-status',`الطلب ${orderNo(id)}: ${label}`);
    if(state==='assigned')queueNotification(agent,'delivery-assigned',`تم إسناد الطلب ${orderNo(id)} إليك. افتح واجهة المندوب لمتابعة التوصيل.`);
    if (state==='delivered') {
      const cash=get("SELECT p.* FROM payments p JOIN payment_methods m ON m.id=p.method_id WHERE p.order_id=? AND p.status='pending' AND m.kind='cash' ORDER BY p.id DESC LIMIT 1",id);
      if (cash) {
        run("UPDATE payments SET status='confirmed',verified_at=datetime('now'),verified_by=? WHERE id=?",user.id,cash.id);
        run("INSERT OR IGNORE INTO ledger_entries(type,category,description,amount,order_id,payment_id,created_by) VALUES('income','مبيعات الطلبات',?,?,?,?,?)",`تحصيل الطلب #${id}`,cash.amount,id,cash.id,user.id);
      } else if (!get("SELECT id FROM ledger_entries WHERE order_id=? AND type='income'",id)&&price>0) {
        run("INSERT OR IGNORE INTO ledger_entries(type,category,description,amount,order_id,created_by) VALUES('income','مبيعات الطلبات',?,?,?,?)",`تحصيل الطلب #${id}`,price,id,user.id);
      }
      const cost=get('SELECT COALESCE(SUM(unit_cost*quantity),0) AS amount FROM order_items WHERE order_id=?',id).amount;
      if (cost>0) run("INSERT OR IGNORE INTO ledger_entries(type,category,description,amount,order_id,created_by) VALUES('expense','تكلفة البضاعة المباعة',?,?,?,?)",`تكلفة أصناف الطلب #${id}`,cost,id,user.id);
    }
    return {ok:true};
  });
}
function reassignOrder(user,id,agentId) {
  const order=get("SELECT * FROM orders WHERE id=? AND state='assigned'",id);
  if (!order) fail(404,'الطلب غير موجود أو لم يُسند بعد.');
  if (!get("SELECT id FROM users WHERE id=? AND role='agent' AND active=1",agentId)) fail(400,'اختر مندوبًا فعالًا.');
  run('UPDATE orders SET agent_id=? WHERE id=?',agentId,id);
  run("INSERT INTO order_events(order_id,actor_id,state) VALUES(?,?,'assigned')",id,user.id);
  queueNotification(agentId,'delivery-assigned',`أعيد تعيين الطلب ${orderNo(id)} إليك. راجع تفاصيل التوصيل.`);
  return {ok:true};
}
function product(input,id) {
  const name=str(input.name,100), english=str(input.english,100);
  const {category,price,cost=0,wholesale_price=0,stock}=input;
  const meta=[str(input.generic_name,120),str(input.brand,100),str(input.strength,80),str(input.dosage_form,80),str(input.package_size,80),str(input.manufacturer,120),str(input.registration_no,80),str(input.barcode,80)];
  if (!name || !get('SELECT id FROM categories WHERE slug=? AND active=1',category) || !bounded(price,0,100000000) || !bounded(cost,0,100000000) || cost>price || !bounded(wholesale_price,0,100000000) || wholesale_price>price || (wholesale_price>0&&wholesale_price<cost) || !bounded(stock,0,1000000)) fail(400,'تحقق من أسعار الصنف والتكلفة والمخزون. سعر الجملة يجب أن يغطي التكلفة وألا يتجاوز سعر البيع.');
  let root=category, node=get('SELECT parent_id FROM categories WHERE slug=?',category);
  while (node?.parent_id) { const parent=get('SELECT slug,parent_id FROM categories WHERE id=?',node.parent_id); if (!parent) break; root=parent.slug; node=parent; }
  const image={med:1,well:2,tools:3,care:4,'mother-baby':2,nutrition:2}[root]||1;
  const fields=[name,english,...meta.slice(0,2),category,price,cost,wholesale_price,stock,image,input.active===false?0:1,...meta.slice(2)];
  if (!id) { run('INSERT INTO products(name,english,generic_name,brand,category,price,cost,wholesale_price,stock,image,active,strength,dosage_form,package_size,manufacturer,registration_no,barcode) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',...fields); return {ok:true}; }
  if (!run('UPDATE products SET name=?,english=?,generic_name=?,brand=?,category=?,price=?,cost=?,wholesale_price=?,stock=?,image=?,active=?,strength=?,dosage_form=?,package_size=?,manufacturer=?,registration_no=?,barcode=? WHERE id=?',...fields,id).changes) fail(404,'الصنف غير موجود.');
  return {ok:true};
}
function categoryRows(includeInactive=false) {
  return all(`SELECT c.id,c.slug,c.name,c.parent_id,p.slug AS parent_slug,c.active
    FROM categories c LEFT JOIN categories p ON p.id=c.parent_id ${includeInactive?'':'WHERE c.active=1 AND (c.parent_id IS NULL OR p.active=1)'} ORDER BY COALESCE(c.parent_id,c.id),c.parent_id IS NOT NULL,c.name`);
}
function category(input,id=null) {
  const name=str(input.name,100),marketId=get("SELECT id FROM categories WHERE slug='market'")?.id||null,existing=id?get('SELECT slug FROM categories WHERE id=?',id):null;
  const parentId=existing?.slug==='market'?null:(input.parent_id?Number(input.parent_id):marketId);
  if (!name) fail(400,'أدخل اسم القسم.');
  if(existing?.slug==='market'&&input.active===false)fail(400,'لا يمكن إيقاف المجموعة الرئيسية للكتالوج.');
  if (parentId && !get('SELECT id FROM categories WHERE id=? AND active=1',parentId)) fail(400,'القسم الرئيسي غير موجود.');
  if (parentId && get('SELECT parent_id FROM categories WHERE id=?',parentId)?.parent_id) fail(400,'القسم الفرعي يجب أن يتبع قسمًا رئيسيًا مباشرة.');
  if (id && parentId) {
    let cursor=parentId;
    while (cursor) {
      if (cursor===id) fail(400,'لا يمكن جعل القسم تابعًا لنفسه أو لأحد فروعه.');
      cursor=get('SELECT parent_id FROM categories WHERE id=?',cursor)?.parent_id||null;
    }
  }
  if (!id) {
    const slug='section-'+Date.now().toString(36)+'-'+randomBytes(3).toString('hex');
    run('INSERT INTO categories(slug,name,parent_id) VALUES(?,?,?)',slug,name,parentId);
    return {ok:true};
  }
  const active=input.active===false?0:1;
  if (!run('UPDATE categories SET name=?,parent_id=?,active=? WHERE id=?',name,parentId,active,id).changes) fail(404,'القسم غير موجود.');
  return {ok:true};
}
function customerList() {
  return all(`SELECT u.id,u.name,u.email,u.phone,u.address,u.latitude,u.longitude,COUNT(o.id) AS order_count,
    COALESCE(SUM(CASE WHEN o.state='delivered' THEN o.total ELSE 0 END),0) AS lifetime_value,
    MAX(o.created) AS last_order
    FROM users u LEFT JOIN orders o ON o.customer_id=u.id
    WHERE u.role='customer' AND u.account_type='customer' GROUP BY u.id ORDER BY u.id DESC`);
}
function customerReport(id) {
  const customer=get("SELECT id,name,email,phone,address,latitude,longitude FROM users WHERE id=? AND role='customer' AND account_type='customer'",id);
  if (!customer) fail(404,'العميل غير موجود.');
  const orders=all("SELECT id,kind,total,state,created FROM orders WHERE customer_id=? ORDER BY id DESC",id);
  const totals=get("SELECT COUNT(*) AS order_count,COALESCE(SUM(CASE WHEN state='delivered' THEN total ELSE 0 END),0) AS lifetime_value,COALESCE(SUM(CASE WHEN state IN ('pending','ready','assigned','delivering') THEN total ELSE 0 END),0) AS open_balance FROM orders WHERE customer_id=?",id);
  return {customer,...totals,orders};
}
function pharmacyList() {
  return all(`SELECT u.id,u.name,u.business_name,u.license_no,u.email,u.phone,u.address,u.latitude,u.longitude,u.active,u.notify_whatsapp,u.notify_sms,
    COUNT(o.id) AS order_count,COALESCE(SUM(CASE WHEN o.state='delivered' THEN o.total ELSE 0 END),0) AS purchases
    FROM users u LEFT JOIN orders o ON o.customer_id=u.id WHERE u.role='customer' AND u.account_type='pharmacy' GROUP BY u.id ORDER BY u.active DESC,u.id DESC`);
}
function pharmacy(input,id=null) {
  const name=str(input.name,120),business=str(input.business_name,150),license=str(input.license_no,80),email=str(input.email,200).toLowerCase(),phone=str(input.phone,40),address=str(input.address,350),password=str(input.password,200),active=input.active===false?0:1;
  if (!name||!business||!license||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone)) fail(400,'أدخل اسم الصيدلية وبيانات الدخول والترخيص ورقم هاتف صحيحًا.');
  if(get('SELECT id FROM users WHERE email=? AND id<>?',email,id||0))fail(409,'هذا البريد الإلكتروني مستخدم بالفعل.');
  const {latitude,longitude}=coordinates(input);
  if(!id){if(password.length<8)fail(400,'كلمة المرور يجب أن تكون 8 أحرف على الأقل.');run("INSERT INTO users(name,email,password,role,phone,address,account_type,business_name,license_no,latitude,longitude) VALUES(?,?,?,'customer',?,?,'pharmacy',?,?,?,?)",name,email,passwordHash(password),phone,address,business,license,latitude,longitude);return {ok:true};}
  const old=get("SELECT id FROM users WHERE id=? AND role='customer' AND account_type='pharmacy'",id);if(!old)fail(404,'حساب الصيدلية غير موجود.');
  if(password)run("UPDATE users SET name=?,email=?,phone=?,address=?,business_name=?,license_no=?,latitude=COALESCE(?,latitude),longitude=COALESCE(?,longitude),active=?,password=? WHERE id=?",name,email,phone,address,business,license,latitude,longitude,active,passwordHash(password),id);
  else run("UPDATE users SET name=?,email=?,phone=?,address=?,business_name=?,license_no=?,latitude=COALESCE(?,latitude),longitude=COALESCE(?,longitude),active=? WHERE id=?",name,email,phone,address,business,license,latitude,longitude,active,id);
  return {ok:true};
}
function customer(input,id=null) {
  const name=str(input.name,120),email=str(input.email,200).toLowerCase(),phone=str(input.phone,40),address=str(input.address,350);
  if (!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone)) fail(400,'تحقق من اسم العميل والبريد ورقم الهاتف.');
  if (get('SELECT id FROM users WHERE email=? AND id<>?',email,id||0)) fail(409,'هذا البريد الإلكتروني مستخدم بالفعل.');
  if (!id) {
    const password=str(input.password,200);
    if (password.length<8) fail(400,'كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.');
    run("INSERT INTO users(name,email,password,role,phone,address) VALUES(?,?,?,'customer',?,?)",name,email,passwordHash(password),phone,address);
    return {ok:true};
  }
  if (!run("UPDATE users SET name=?,email=?,phone=?,address=? WHERE id=? AND role='customer' AND account_type='customer'",name,email,phone,address,id).changes) fail(404,'العميل غير موجود.');
  return {ok:true};
}
function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value||'')) return false;
  const d=new Date(value+'T00:00:00Z'); return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;
}
function accounting(from,to) {
  const today=new Date().toISOString().slice(0,10), start=isoDate(from)?from:today.slice(0,8)+'01', end=isoDate(to)?to:today;
  if (start>end) fail(400,'تاريخ البداية يجب أن يسبق تاريخ النهاية.');
  const totals=get("SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE 0 END),0) AS income,COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS expenses FROM ledger_entries WHERE date(created)>=date(?) AND date(created)<=date(?)",start,end);
  const entries=all('SELECT id,type,category,description,amount,order_id,created FROM ledger_entries WHERE date(created)>=date(?) AND date(created)<=date(?) ORDER BY created DESC,id DESC',start,end);
  return {from:start,to:end,...totals,net:totals.income-totals.expenses,entries};
}
function methods(includeInactive=false) {
  return all(`SELECT * FROM payment_methods ${includeInactive?'':'WHERE active=1'} ORDER BY sort_order,id`);
}
function saveMethod(input,id=null) {
  const name=str(input.name,100),kind=input.kind,mode=input.mode==='direct'?'direct':'manual';
  const accountName=str(input.account_name,120),accountNumber=str(input.account_number,100),instructions=str(input.instructions,500),checkoutUrl=str(input.checkout_url,500);
  if (!name||!['cash','wallet','online'].includes(kind)) fail(400,'أدخل اسم طريقة الدفع ونوعها.');
  if (kind==='cash'&&mode==='direct') fail(400,'الدفع النقدي عند الاستلام لا يستخدم وضع الدفع المباشر.');
  if (mode==='direct') { let parsed; try { parsed=new URL(checkoutUrl); } catch {} if (!parsed||parsed.protocol!=='https:') fail(400,'رابط الدفع المباشر يجب أن يبدأ بـ HTTPS.'); }
  if (kind==='wallet'&&mode==='manual'&&input.active!==false&&!accountNumber) fail(400,'أدخل رقم أو حساب المحفظة قبل تفعيلها.');
  const active=input.active===false?0:1,requiresPrepaid=kind==='cash'&&input.requires_prepaid===true?1:0,sortOrder=Number.isInteger(input.sort_order)?input.sort_order:0;
  if (!id) {
    const code='pay-'+Date.now().toString(36)+'-'+randomBytes(3).toString('hex');
    run('INSERT INTO payment_methods(code,name,kind,mode,account_name,account_number,instructions,checkout_url,active,requires_prepaid,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?,?)',code,name,kind,mode,accountName,accountNumber,instructions,checkoutUrl,active,requiresPrepaid,sortOrder);
  } else if (!run('UPDATE payment_methods SET name=?,kind=?,mode=?,account_name=?,account_number=?,instructions=?,checkout_url=?,active=?,requires_prepaid=?,sort_order=? WHERE id=?',name,kind,mode,accountName,accountNumber,instructions,checkoutUrl,active,requiresPrepaid,sortOrder,id).changes) fail(404,'طريقة الدفع غير موجودة.');
  return {ok:true};
}
const settingKeys=new Set(['whatsapp_enabled','sms_enabled','group_customers','group_pharmacies','group_agents','group_admins','whatsapp_phone_number_id','whatsapp_api_version','sms_endpoint','sms_sender','monitor_orders','monitor_stock','monitor_payments','monitor_delivery','pending_minutes','ready_minutes','delivery_minutes','payment_minutes','prescription_minutes','low_stock']);
function notificationSettings(){return {...settingsMap(),whatsapp_token_configured:Boolean(process.env.WHATSAPP_ACCESS_TOKEN),sms_token_configured:Boolean(process.env.SMS_GATEWAY_TOKEN),ai_configured:Boolean(process.env.OPENAI_API_KEY)};}
function saveNotificationSettings(input){
  for(const [key,value] of Object.entries(input)){
    if(!settingKeys.has(key))continue;let stored=String(value);
    if(/^(whatsapp_enabled|sms_enabled|group_|monitor_)/.test(key)){if(value===true||value==='on')stored='1';else if(value===false||value===''||value==='off')stored='0';else if(value!=='0'&&value!=='1')fail(400,'قيمة إعداد التنبيهات غير صحيحة.');}
    if(/_minutes$/.test(key)||key==='low_stock'){const n=Number(value);if(!Number.isInteger(n)||n<1||n>10080)fail(400,'أدخل حدًا صحيحًا للتنبيه.');stored=String(n);}
    if(key==='whatsapp_api_version'&&!/^v\d+\.\d+$/.test(stored))fail(400,'صيغة إصدار واجهة واتساب غير صحيحة.');
    if(key==='whatsapp_phone_number_id'&&!/^\d{5,30}$/.test(stored)&&stored!=='')fail(400,'معرّف رقم واتساب يجب أن يكون أرقامًا.');
    if(key==='sms_endpoint'&&stored){let url;try{url=new URL(stored);}catch{}if(!url||url.protocol!=='https:')fail(400,'عنوان بوابة الرسائل يجب أن يستخدم HTTPS.');}
    run('INSERT INTO app_settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value',key,stored);
  }
  return notificationSettings();
}
const uiKeys=new Set(['ui_accent','ui_layout','ui_hero_title','ui_hero_subtitle']);
const serviceKeys=new Set(['feature_catalog','feature_prescription','feature_photo_search','feature_named_order','feature_location','feature_delivery','feature_wholesale','feature_ai']);
const accessKeys=new Set(['agent_can_orders_view','agent_can_delivery_update']);
function configValues(keys){const s=settingsMap(),out={};for(const key of keys)out[key]=s[key];return out;}
function saveConfig(input,keys){for(const [key,value]of Object.entries(input)){if(!keys.has(key))continue;let stored=String(value);if(/^(feature_|agent_can_)/.test(key)){if(value===true||value==='on')stored='1';else if(value===false||value===''||value==='off')stored='0';else if(!['0','1'].includes(value))fail(400,'قيمة إعداد غير صحيحة.');}if(key==='ui_accent'&&!/^#[0-9a-fA-F]{6}$/.test(stored))fail(400,'اختر لونًا سداسيًا صالحًا.');if(key==='ui_layout'&&!['cards','compact'].includes(stored))fail(400,'اختر تخطيطًا مدعومًا.');if(key==='ui_hero_title')stored=str(stored,100);if(key==='ui_hero_subtitle')stored=str(stored,220);run('INSERT INTO app_settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value',key,stored);}return configValues(keys);}
function saveProducts(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>5000)fail(400,'ارفع ملف CSV يحتوي من صنف واحد إلى 5000 صنف في المرة.');
  let inserted=0,updated=0;
  return tx(()=>{for(const raw of rows){if(!raw||typeof raw!=='object'||Array.isArray(raw))fail(400,'تنسيق ملف الأصناف غير صالح.');const name=str(raw.name,100),english=str(raw.english,100),generic=str(raw.generic_name,120),brand=str(raw.brand,100),categorySlug=str(raw.category,80),price=Math.round(Number(raw.price)*100),cost=Math.round(Number(raw.cost||0)*100),wholesale=Math.round(Number(raw.wholesale_price||0)*100),stock=Number(raw.stock||0),cat=get('SELECT id FROM categories WHERE slug=? AND active=1',categorySlug);
    if(!name||!cat||!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(cost)||cost<0||!Number.isSafeInteger(wholesale)||wholesale<0||!Number.isInteger(stock)||stock<0||cost>price||wholesale>price||(wholesale>0&&wholesale<cost))fail(400,`بيانات غير صالحة للصنف: ${name||'بلا اسم'}. راجع القسم والأسعار والمخزون.`);
    const fields=[generic,brand,str(raw.strength,80),str(raw.dosage_form,80),str(raw.package_size,80),str(raw.manufacturer,120),str(raw.registration_no,80),str(raw.barcode,80)];
    const current=get('SELECT id FROM products WHERE name=? AND category=?',name,categorySlug);
    if(current){run('UPDATE products SET english=?,generic_name=?,brand=?,category=?,price=?,cost=?,wholesale_price=?,stock=?,strength=?,dosage_form=?,package_size=?,manufacturer=?,registration_no=?,barcode=? WHERE id=?',english,...fields.slice(0,2),categorySlug,price,cost,wholesale,stock,...fields.slice(2),current.id);updated++;}
    else{run('INSERT INTO products(name,english,generic_name,brand,category,price,cost,wholesale_price,stock,strength,dosage_form,package_size,manufacturer,registration_no,barcode) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',name,english,...fields.slice(0,2),categorySlug,price,cost,wholesale,stock,...fields.slice(2));inserted++;}
  }return{inserted,updated};});
}
function localAssistantAnswer(question,user){
  const q=String(question).toLowerCase(),orders=all('SELECT id,state,total,created FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 3',user.id);
  if(/جرع|تشخيص|اعراض|أعراض|تفاعل|حامل|حساسيه|حساسية|دواء آخذ|تناول/.test(q))return 'أشرح استخدام التطبيق وخدمات الصيدلية، لكن لا أقدّم تشخيصًا أو جرعات أو توصية علاجية. أرسل سؤالك إلى صيدلي مرخّص عبر صورة الوصفة أو تواصل مع الصيدلية. إذا كانت الحالة طارئة فاتصل بخدمات الطوارئ المحلية.';
  if(/طلب|تتبع|حاله|حالة|وصل|مندوب/.test(q))return orders.length?'آخر طلب لك '+orderNo(orders[0].id)+' وحالته «'+({pending:'بانتظار مراجعة الصيدلي',ready:'جاهز للتجهيز والتعيين',assigned:'أُسند إلى مندوب',delivering:'في الطريق إليك',delivered:'تم تسليمه',cancelled:'ملغي'}[orders[0].state]||orders[0].state)+'». افتح «طلباتي» لعرض جميع الطلبات.':'لا توجد طلبات مرتبطة بحسابك حتى الآن. ابحث عن صنف أو أرسل صورة وصفة لإنشاء طلب.';
  if(/دفع|محفظه|محفظة|جيب|جوال|فلوسك|ون كاش|نقد/.test(q)){const rows=methods().filter(m=>m.active);return 'طرق الدفع المتاحة: '+rows.map(m=>m.name).join('، ')+'. اختر الطريقة عند إرسال الطلب؛ وإذا كان التحويل لمحفظة فأرسل رقم العملية أو صورة الإيصال.';}
  if(/وصفه|وصفة|صوره|صورة|كاميرا|ارفع|رفع|دواء|اسم/.test(q))return 'اختر «ارفع صورة الوصفة» أو «صورة الدواء»، أو اكتب بداية اسم الصنف لتظهر اقتراحات من الأصناف المسجلة. يمكنك أيضًا كتابة اسم دواء غير موجود ليُراجعه الصيدلي.';
  if(/توصيل|عنوان|موقع|خريطه|خريطة/.test(q))return 'أدخل عنوان التوصيل عند الطلب، ويمكنك تحديد موقع GPS اختياريًا أو لصق إحداثيات/رابط خريطة. تابع حالة الطلب من «طلباتي». التوصيل يعتمد على إدارة الصيدلية ومندوبيها.';
  if(user.account_type==='pharmacy')return 'استخدم كتالوج الجملة لاختيار الأصناف والكميات، ثم افتح السلة وأرسل الطلب. اختر الدفع نقدًا عند الاستلام أو نقدًا قبل خروج الطلب، وتابع التوصيل من «طلباتي».';
  return 'أنا مساعد الصيدلية الإلكترونية الحديثة. أشرح البحث ورفع الوصفات والطلبات والدفع والتوصيل. اكتب سؤالك عن إحدى هذه الخدمات أو تواصل مع الصيدلي للأسئلة الطبية.';
}
async function assistantAnswer(user,input){
  const question=str(input.question,800);if(!question)fail(400,'اكتب سؤالك للمساعد.');
  const history=Array.isArray(input.history)?input.history.slice(-8).filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').map(x=>({role:x.role,content:x.content.slice(0,500)})):[];
  const accountType=user.account_type==='pharmacy'?'pharmacy':'customer';
  const products=all('SELECT name,english,category,price,wholesale_price FROM products WHERE active=1 ORDER BY name LIMIT 120').map(p=>({name:p.name,english:p.english,category:categoryRows().find(c=>c.slug===p.category)?.name||p.category,price:accountType==='pharmacy'?p.wholesale_price:p.price}));
  const orders=all('SELECT id,state,total,created FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 8',user.id);
  const paymentMethods=methods().map(m=>({name:m.name,kind:m.kind,mode:m.mode,account_name:m.account_name,account_number:m.account_number,instructions:m.instructions}));
  if(!process.env.OPENAI_API_KEY)return {answer:localAssistantAnswer(question,user),mode:'local',notice:'المساعد المحلي جاهز. فعّل مفتاح OpenAI في بيئة الخادم لاستخدام الذكاء التوليدي.'};
  const instructions=`أنت مساعد خدمة عملاء عربي لتطبيق الصيدلية الإلكترونية الحديثة. اشرح ميزات التطبيق والطلب والدفع والتوصيل. استخدم سياق الحساب الحالي فقط ولا تكشف بيانات غير موجودة فيه. لا تقدّم تشخيصًا أو جرعات أو توصية علاجية؛ وجّه الأسئلة الطبية إلى صيدلي مرخص والطوارئ إلى خدمات الطوارئ المحلية. لا تخترع توفر منتج أو سعرًا أو حالة، ولا تطلب كلمات مرور أو بيانات دفع سرية. أجب بوضوح واختصار. السياق: ${JSON.stringify({accountType,products,orders,paymentMethods})}`;
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.PHARMACY_AI_MODEL||'gpt-4.1-mini',instructions,input:[...history,{role:'user',content:question}],max_output_tokens:450,store:false})});
  const data=await response.json();if(!response.ok)fail(502,'تعذر الوصول للمساعد الذكي. تحقق من إعداد مفتاح الخدمة.');
  const answer=data.output_text||data.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text;
  return {answer:answer||'لم أتمكن من صياغة إجابة الآن. أعد السؤال أو تواصل مع خدمة العملاء.',mode:'ai'};
}
function allPayments() {
  return all(`SELECT p.id,p.order_id,p.amount,p.reference,p.status,p.created,p.verified_at,CASE WHEN p.proof_image IS NULL THEN 0 ELSE 1 END AS has_proof,m.name AS method,m.kind,m.mode,m.account_name,m.account_number,m.instructions,m.checkout_url,
      o.name AS customer_name,o.phone AS customer_phone FROM payments p JOIN payment_methods m ON m.id=p.method_id JOIN orders o ON o.id=p.order_id ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END,p.id DESC`);
}
function submitPayment(user,orderId,input) {
  const order=get('SELECT * FROM orders WHERE id=? AND customer_id=?',orderId,user.id);
  if (!order||order.state==='cancelled'||order.total<=0) fail(404,'الطلب غير موجود أو لا يقبل الدفع.');
  if (get("SELECT id FROM payments WHERE order_id=? AND status='confirmed'",orderId)) fail(409,'تم تأكيد دفعة هذا الطلب بالفعل.');
  const method=get("SELECT * FROM payment_methods WHERE id=? AND active=1",Number(input.method_id)||0);
  if (!method||method.kind==='cash') fail(400,'اختر محفظة أو وسيلة دفع إلكترونية.');
  if (method.mode==='direct'&&!method.checkout_url) fail(409,'رابط الدفع المباشر غير مهيأ.');
  const reference=str(input.reference,100),proof=photo(input.proof);
  if (method.mode==='manual'&&method.kind==='wallet'&&!reference&&!proof) fail(400,'أدخل رقم العملية أو أرفق إيصال التحويل.');
  const pending=get("SELECT id FROM payments WHERE order_id=? AND status='pending' ORDER BY id DESC LIMIT 1",orderId);
  if (pending) run('UPDATE payments SET method_id=?,amount=?,reference=?,proof_mime=?,proof_image=?,created=datetime(\'now\') WHERE id=?',method.id,order.total,reference,proof?.[0]||'',proof?.[1]||null,pending.id);
  else run('INSERT INTO payments(order_id,method_id,amount,reference,proof_mime,proof_image) VALUES(?,?,?,?,?,?)',orderId,method.id,order.total,reference,proof?.[0]||'',proof?.[1]||null);
  queueNotification(user.id,'payment-submitted',`أرسلنا إثبات الدفع للطلب ${orderNo(orderId)} إلى الإدارة للمراجعة.`);
  notifyAdmins('payment-review',`إثبات دفع جديد للطلب ${orderNo(orderId)} من ${user.name}.`);
  return {ok:true};
}
function verifyPayment(user,id,status) {
  if (!['confirmed','rejected'].includes(status)) fail(400,'حالة مراجعة الدفع غير صالحة.');
  const payment=get('SELECT * FROM payments WHERE id=?',id);
  if (!payment||payment.status!=='pending') fail(404,'دفعة معلقة غير موجودة.');
  return tx(()=>{
    run("UPDATE payments SET status=?,verified_at=datetime('now'),verified_by=? WHERE id=?",status,user.id,id);
    if (status==='confirmed') run("INSERT OR IGNORE INTO ledger_entries(type,category,description,amount,order_id,payment_id,created_by) VALUES('income','مبيعات الطلبات',?,?,?,?,?)",`تحصيل الطلب #${payment.order_id}`,payment.amount,payment.order_id,id,user.id);
    const order=get('SELECT customer_id FROM orders WHERE id=?',payment.order_id);
    if(order)queueNotification(order.customer_id,status==='confirmed'?'payment-confirmed':'payment-rejected',status==='confirmed'?`تأكد استلام دفعتك للطلب ${orderNo(payment.order_id)}.`:`تعذر تأكيد دفعتك للطلب ${orderNo(payment.order_id)}. افتح الطلب وأعد إرسال الإثبات.`);
    return {ok:true};
  });
}
function send(res,status,value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.csv':'text/csv; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  try {
    const path=new URL(req.url,'http://localhost').pathname, method=req.method;
    if (!path.startsWith('/api/')) {
      const filename=path==='/'?'index.html':path.slice(1);
      if (method!=='GET' || !/^[\w.-]+$/.test(filename) || !mime[extname(filename)]) fail(404,'الصفحة غير موجودة.');
      let bytes;
      try { bytes=readFileSync(join(base,'public',filename)); } catch { fail(404,'الملف غير موجود.'); }
      res.writeHead(200,{'Content-Type':mime[extname(filename)]}); res.end(bytes); return;
    }
    if(path==='/api/public-config'&&method==='GET')return send(res,200,{...configValues(new Set([...uiKeys,...serviceKeys,...accessKeys])),ui_blocks:all("SELECT id,surface,group_name,title,description,action,icon,visible,sort_order FROM ui_blocks WHERE visible=1 ORDER BY surface,sort_order,id")});
    const user=session(req);
    if (method==='GET' && path==='/api/me') return send(res,200,user||null);
    if (method==='GET' && path==='/api/products') {
      const publicConfig=settingsMap();
      if(user?.account_type==='pharmacy'?publicConfig.feature_wholesale!=='1':publicConfig.feature_catalog!=='1')return send(res,200,[]);
      const fields=hasCapability(user,'catalog.manage')?'p.*':user?.account_type==='pharmacy'?'p.id,p.name,p.english,p.generic_name,p.brand,p.strength,p.dosage_form,p.category,p.price,p.wholesale_price AS display_price,p.stock,p.image,p.active':'p.id,p.name,p.english,p.generic_name,p.brand,p.strength,p.dosage_form,p.category,p.price,p.stock,p.image,p.active';
      return send(res,200,all(`SELECT ${fields} FROM products p JOIN categories c ON c.slug=p.category LEFT JOIN categories parent ON parent.id=c.parent_id WHERE p.active=1 AND c.active=1 AND (c.parent_id IS NULL OR parent.active=1) ORDER BY p.id`));
    }
    if (method==='GET' && path==='/api/categories') return send(res,200,categoryRows(hasCapability(user,'catalog.manage')));
    if (method==='GET' && path==='/api/payment-methods') return send(res,200,methods(hasCapability(user,'payments.manage')));
    if (method==='POST' && ['/api/login','/api/register','/api/demo'].includes(path)) {
      const data=await body(req);
      let account;
      if (path==='/api/demo') {
        const demo=Object.hasOwn(demos,data.role)?demos[data.role]:null;
        if (!demo) fail(400,'اختر الحساب التجريبي.');
        account=get('SELECT id,name,email,role,phone,address,account_type,business_name,license_no,latitude,longitude,notify_whatsapp,notify_sms,permissions_json FROM users WHERE email=?',demo[1]);
      } else {
        const email=str(data.email,200).toLowerCase(), password=str(data.password,200);
        if (path==='/api/register') {
          const name=str(data.name,120);
          if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length<8) fail(400,'أدخل الاسم والبريد وكلمة مرور من 8 أحرف على الأقل.');
          if (get('SELECT id FROM users WHERE email=?',email)) fail(409,'هذا البريد مسجل بالفعل.');
          run("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'customer')",name,email,passwordHash(password));
        }
        account=get('SELECT id,name,email,role,password,active,phone,address,account_type,business_name,license_no,latitude,longitude,notify_whatsapp,notify_sms,permissions_json FROM users WHERE email=?',email);
        if (!account || !account.active || !correctPassword(password,account.password)) fail(401,'البريد أو كلمة المرور غير صحيحة.');
        delete account.password;
        delete account.active;
      }
      account.is_owner=isOwnerAdmin(account);
      const token=randomBytes(32).toString('hex');
      const old=cookieToken(req);
      if (old) run('DELETE FROM sessions WHERE token=?',digest(old));
      run('DELETE FROM sessions WHERE expires<=?',Date.now());
      run('INSERT INTO sessions VALUES(?,?,?)',digest(token),account.id,Date.now()+86400000);
      res.setHeader('Set-Cookie','session='+token+'; Path=/; SameSite=Strict; HttpOnly; Max-Age=86400');
      return send(res,200,account);
    }
    if (method==='POST' && path==='/api/logout') {
      const token=cookieToken(req);
      if (token) run('DELETE FROM sessions WHERE token=?',digest(token));
      res.setHeader('Set-Cookie','session=; Path=/; SameSite=Strict; HttpOnly; Max-Age=0');
      return send(res,200,{ok:true});
    }
    authorize(user);
    const requiredCapability=capabilityForRequest(path,method,user);if(requiredCapability)requireCapability(user,requiredCapability);
    if(path==='/api/access-settings'&&method==='GET')return send(res,200,{agent_can_orders_view:settingsMap().agent_can_orders_view==='1',agent_can_delivery_update:settingsMap().agent_can_delivery_update==='1',adminCapabilities});
    if(path==='/api/access-settings'&&method==='PATCH')return send(res,200,saveConfig(await body(req),accessKeys));
    if(path==='/api/ui-blocks'&&method==='GET'){authorize(user,'admin');return send(res,200,all('SELECT * FROM ui_blocks ORDER BY surface,sort_order,id'));}
    if(path==='/api/ui-blocks'&&method==='PUT'){authorize(user,'admin');const input=await body(req),blocks=input.blocks;if(!Array.isArray(blocks)||blocks.length>100)fail(400,'أرسل قائمة صحيحة لا تتجاوز 100 مربع.');tx(()=>{for(const b of blocks){const id=Number(b.id||0),surface=['customer','admin'].includes(b.surface)?b.surface:'customer',groupName=str(b.group_name,80),title=str(b.title,80),description=str(b.description,160),action=str(b.action,50),iconName=str(b.icon,24),visible=b.visible===true||b.visible===1?1:0,sort=Math.max(0,Math.min(9999,Number(b.sort_order)||0));if(!title||!action)fail(400,'اسم المربع والإجراء مطلوبان.');if(id)run("UPDATE ui_blocks SET surface=?,group_name=?,title=?,description=?,action=?,icon=?,visible=?,sort_order=?,updated=datetime(\'now\') WHERE id=?",surface,groupName,title,description,action,iconName,visible,sort,id);else run('INSERT INTO ui_blocks(surface,group_name,title,description,action,icon,visible,sort_order) VALUES(?,?,?,?,?,?,?,?)',surface,groupName,title,description,action,iconName,visible,sort);}});return send(res,200,all('SELECT * FROM ui_blocks ORDER BY surface,sort_order,id'));}
    if(path==='/api/ui-settings'&&method==='GET'){authorize(user,'admin');return send(res,200,configValues(uiKeys));}
    if(path==='/api/ui-settings'&&method==='PATCH'){authorize(user,'admin');return send(res,200,saveConfig(await body(req),uiKeys));}
    if(path==='/api/service-settings'&&method==='GET'){authorize(user,'admin');return send(res,200,configValues(serviceKeys));}
    if(path==='/api/service-settings'&&method==='PATCH'){authorize(user,'admin');return send(res,200,saveConfig(await body(req),serviceKeys));}
    if(path==='/api/admin-users'&&method==='GET'){authorize(user,'admin');return send(res,200,all("SELECT id,name,email,phone,active,permissions_json FROM users WHERE role='admin' ORDER BY id"));}
    if(path==='/api/admin-users'&&method==='POST'){
      authorize(user,'admin');const input=await body(req),name=str(input.name,120),email=str(input.email,200).toLowerCase(),phone=str(input.phone,40),password=str(input.password,200),permissions=Array.isArray(input.permissions)?input.permissions.filter(x=>adminCapabilities.includes(x)):[];if(!permissions.includes('dashboard.view'))permissions.push('dashboard.view');
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone))fail(400,'تحقق من الاسم والبريد ورقم الهاتف وكلمة المرور.');if(get('SELECT id FROM users WHERE email=?',email))fail(409,'البريد الإلكتروني مستخدم بالفعل.');
      run("INSERT INTO users(name,email,password,role,phone,permissions_json) VALUES(?,?,?,'admin',?,?)",name,email,passwordHash(password),phone,JSON.stringify(permissions));return send(res,201,{ok:true});
    }
    const adminUserRoute=/^\/api\/admin-users\/(\d+)$/.exec(path);if(adminUserRoute&&method==='PATCH'){authorize(user,'admin');const id=Number(adminUserRoute[1]);if(id===ownerAdminId)fail(403,'صلاحيات مالك النظام محمية.');const input=await body(req),name=str(input.name,120),email=str(input.email,200).toLowerCase(),phone=str(input.phone,40),permissions=Array.isArray(input.permissions)?input.permissions.filter(x=>adminCapabilities.includes(x)):[],active=input.active===true?1:0;if(id===user.id&&!active)fail(400,'لا يمكنك إيقاف الحساب الذي تستخدمه حاليًا.');if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone))fail(400,'تحقق من اسم وبريد ورقم الهاتف.');if(get('SELECT id FROM users WHERE email=? AND id<>?',email,id))fail(409,'البريد الإلكتروني مستخدم بالفعل.');if(!permissions.includes('dashboard.view'))permissions.push('dashboard.view');const updated=run("UPDATE users SET name=?,email=?,phone=?,permissions_json=?,active=? WHERE id=? AND role='admin'",name,email,phone,JSON.stringify(permissions),active,id);if(!updated.changes)fail(404,'حساب الإدارة غير موجود.');return send(res,200,{ok:true});}
    if (path==='/api/assistant'&&method==='POST') { authorize(user,'customer');if(settingsMap().feature_ai!=='1')fail(403,'المساعد الذكي متوقف حاليًا.'); return send(res,200,await assistantAnswer(user,await body(req))); }
    if (path==='/api/notifications'&&method==='GET') return send(res,200,notificationRows(user));
    if (path==='/api/notifications/settings'&&method==='GET') { authorize(user,'admin'); return send(res,200,notificationSettings()); }
    if (path==='/api/notifications/settings'&&method==='PATCH') { authorize(user,'admin'); return send(res,200,saveNotificationSettings(await body(req))); }
    if (path==='/api/alerts'&&method==='GET') { authorize(user,'admin'); return send(res,200,smartAlerts()); }
    const notificationRoute=/^\/api\/notifications\/(\d+)$/.exec(path);
    if(notificationRoute&&method==='PATCH') { authorize(user,'admin'); const row=get("SELECT id FROM notifications WHERE id=? AND status='failed' AND channel IN ('whatsapp','sms')",Number(notificationRoute[1]));if(!row)fail(404,'الرسالة الفاشلة غير موجودة.');run("UPDATE notifications SET status='pending',error='' WHERE id=?",row.id);return send(res,200,{ok:true}); }
    if (path==='/api/orders' && method==='GET') return send(res,200,listOrders(user));
    if (path==='/api/orders' && method==='POST') {
      authorize(user,'customer'); return send(res,201,createOrder(user,await body(req)));
    }
    if(path==='/api/products/import'&&method==='POST'){authorize(user,'admin');return send(res,200,saveProducts((await body(req)).rows));}
    if (path==='/api/admin' && method==='GET') {
      authorize(user,'admin');
      return send(res,200,{products:hasCapability(user,'catalog.manage')?all('SELECT * FROM products ORDER BY id'):[],agents:hasCapability(user,'staff.manage')?all("SELECT id,name,email,phone,active,notify_whatsapp,notify_sms FROM users WHERE role='agent' ORDER BY active DESC,id"):[],customers:hasCapability(user,'customers.manage')?customerList():[],pharmacies:hasCapability(user,'pharmacies.manage')?pharmacyList():[],categories:hasCapability(user,'catalog.manage')?categoryRows(true):[],paymentMethods:hasCapability(user,'payments.manage')?methods(true):[],payments:hasCapability(user,'payments.manage')?allPayments():[]});
    }
    if (path==='/api/payments' && method==='GET') { authorize(user,'admin'); return send(res,200,allPayments()); }
    const paymentMethodRoute=/^\/api\/payment-methods(?:\/(\d+))?$/.exec(path);
    if (paymentMethodRoute && ((method==='POST'&&!paymentMethodRoute[1])||(method==='PATCH'&&paymentMethodRoute[1]))) {
      authorize(user,'admin'); return send(res,200,saveMethod(await body(req),paymentMethodRoute[1]?Number(paymentMethodRoute[1]):null));
    }
    const paymentRoute=/^\/api\/payments\/(\d+)$/.exec(path);
    if (paymentRoute&&method==='PATCH') { authorize(user,'admin'); const input=await body(req); return send(res,200,verifyPayment(user,Number(paymentRoute[1]),input.status)); }
    if (path==='/api/profile' && method==='PATCH') {
      authorize(user,'customer','agent'); const input=await body(req),name=str(input.name,120),phone=str(input.phone,40),address=str(input.address,350);
      if (!name||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone)) fail(400,'تحقق من الاسم ورقم الهاتف.');
      const {latitude,longitude}=coordinates(input);
      const wa=input.notify_whatsapp===true||input.notify_whatsapp==='on'?1:0,sms=input.notify_sms===true||input.notify_sms==='on'?1:0;
      run("UPDATE users SET name=?,phone=?,address=?,latitude=COALESCE(?,latitude),longitude=COALESCE(?,longitude),notify_whatsapp=?,notify_sms=? WHERE id=? AND role IN ('customer','agent')",name,phone,address,latitude,longitude,wa,sms,user.id);
      return send(res,200,get('SELECT id,name,email,role,phone,address,account_type,business_name,license_no,latitude,longitude,notify_whatsapp,notify_sms FROM users WHERE id=?',user.id));
    }
    if (path==='/api/customers' && method==='GET') { authorize(user,'admin'); return send(res,200,customerList()); }
    if (path==='/api/customers' && method==='POST') { authorize(user,'admin'); return send(res,201,customer(await body(req))); }
    if (path==='/api/pharmacies' && method==='GET') { authorize(user,'admin'); return send(res,200,pharmacyList()); }
    if (path==='/api/pharmacies' && method==='POST') { authorize(user,'admin'); return send(res,201,pharmacy(await body(req))); }
    const pharmacyRoute=/^\/api\/pharmacies\/(\d+)$/.exec(path);
    if(pharmacyRoute&&method==='PATCH'){authorize(user,'admin');return send(res,200,pharmacy(await body(req),Number(pharmacyRoute[1])));}
    const customerRoute=/^\/api\/customers\/(\d+)(\/report)?$/.exec(path);
    if (customerRoute && customerRoute[2] && method==='GET') { authorize(user,'admin'); return send(res,200,customerReport(Number(customerRoute[1]))); }
    if (customerRoute && !customerRoute[2] && method==='PATCH') { authorize(user,'admin'); return send(res,200,customer(await body(req),Number(customerRoute[1]))); }
    if (path==='/api/accounting' && method==='GET') {
      authorize(user,'admin'); const url=new URL(req.url,'http://localhost');
      return send(res,200,accounting(url.searchParams.get('from'),url.searchParams.get('to')));
    }
    if (path==='/api/accounting/expenses' && method==='POST') {
      authorize(user,'admin'); const input=await body(req),category=str(input.category,80),description=str(input.description,240),amount=Number(input.amount);
      if (!category||!description||!bounded(amount,1,100000000000)) fail(400,'أدخل تصنيف المصروف ووصفه ومبلغًا صحيحًا.');
      run("INSERT INTO ledger_entries(type,category,description,amount,created_by) VALUES('expense',?,?,?,?)",category,description,amount,user.id);
      return send(res,201,{ok:true});
    }
    const customerPaymentRoute=/^\/api\/orders\/(\d+)\/payments$/.exec(path);
    if (customerPaymentRoute&&method==='POST') { authorize(user,'customer'); return send(res,201,submitPayment(user,Number(customerPaymentRoute[1]),await body(req))); }
    const paymentProofRoute=/^\/api\/orders\/(\d+)\/payment-proof\/(\d+)$/.exec(path);
    if (paymentProofRoute&&method==='GET') {
      authorize(user,'customer','admin'); const payment=get('SELECT p.proof_mime,p.proof_image,o.customer_id FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.id=? AND p.order_id=?',Number(paymentProofRoute[2]),Number(paymentProofRoute[1]));
      if (!payment?.proof_image||(user.role!=='admin'&&payment.customer_id!==user.id)) fail(404,'إيصال الدفع غير موجود.');
      res.writeHead(200,{'Content-Type':payment.proof_mime,'Cache-Control':'private, no-store'});res.end(payment.proof_image);return;
    }
    const categoryRoute=/^\/api\/categories(?:\/(\d+))?$/.exec(path);
    if (categoryRoute && ((method==='POST'&&!categoryRoute[1])||(method==='PATCH'&&categoryRoute[1]))) {
      authorize(user,'admin'); return send(res,200,category(await body(req),categoryRoute[1]?Number(categoryRoute[1]):null));
    }
    if (path==='/api/agents' && method==='POST') {
      authorize(user,'admin');
      const input=await body(req);
      const name=str(input.name,120), email=str(input.email,200).toLowerCase(), phone=str(input.phone,40), password=str(input.password,200);
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length<8 || phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone)) fail(400,'تحقق من بيانات الوكيل وكلمة المرور.');
      if (get('SELECT id FROM users WHERE email=?',email)) fail(409,'هذا البريد مسجل بالفعل.');
      run("INSERT INTO users(name,email,password,role,phone) VALUES(?,?,?,'agent',?)",name,email,passwordHash(password),phone);
      return send(res,201,{ok:true});
    }
    const agentRoute=/^\/api\/agents\/(\d+)$/.exec(path);
    if (agentRoute&&method==='PATCH') {
      authorize(user,'admin');const id=Number(agentRoute[1]),input=await body(req),name=str(input.name,120),email=str(input.email,200).toLowerCase(),phone=str(input.phone,40),active=input.active===false?0:1,password=str(input.password,200);
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^[+\d٠-٩۰-۹()\s-]{6,40}$/.test(phone)||password&&password.length<8) fail(400,'تحقق من بيانات الوكيل.');
      if(get("SELECT id FROM users WHERE email=? AND id<>?",email,id)) fail(409,'هذا البريد الإلكتروني مستخدم بالفعل.');
      const agent=get("SELECT id FROM users WHERE id=? AND role='agent'",id);if(!agent)fail(404,'المندوب غير موجود.');
      if(password)run("UPDATE users SET name=?,email=?,phone=?,active=?,password=? WHERE id=?",name,email,phone,active,passwordHash(password),id);
      else run("UPDATE users SET name=?,email=?,phone=?,active=? WHERE id=?",name,email,phone,active,id);
      return send(res,200,{ok:true});
    }
    const order=/^\/api\/orders\/(\d+)(\/image)?$/.exec(path);
    const assignRoute=/^\/api\/orders\/(\d+)\/agent$/.exec(path);
    if (assignRoute&&method==='PATCH') { authorize(user,'admin');const input=await body(req);return send(res,200,reassignOrder(user,Number(assignRoute[1]),Number(input.agent_id))); }
    if (order && method==='GET' && order[2]) {
      authorize(user,'customer','admin');
      const owner=get('SELECT customer_id FROM orders WHERE id=?',Number(order[1]));
      if (!owner || (user.role!=='admin' && owner.customer_id!==user.id)) fail(404,'الصورة غير موجودة.');
      const image=get('SELECT mime,image FROM prescriptions WHERE order_id=?',Number(order[1]));
      if (!image) fail(404,'الصورة غير موجودة.');
      res.writeHead(200,{'Content-Type':image.mime,'Cache-Control':'private, no-store'}); res.end(image.image); return;
    }
    if (order && method==='PATCH' && !order[2]) {
      authorize(user,'admin','agent'); return send(res,200,updateOrder(user,Number(order[1]),await body(req)));
    }
    const item=/^\/api\/products(?:\/(\d+))?$/.exec(path);
    if (item && ((method==='POST' && !item[1]) || (method==='PATCH' && item[1]))) {
      authorize(user,'admin'); return send(res,200,product(await body(req),item[1]?Number(item[1]):null));
    }
    fail(404,'الصفحة غير موجودة.');
  } catch (error) {
    if (!error.status) console.error(error);
    send(res,error.status||500,{error:error.status?error.message:'حدث خطأ. حاول مجددًا.'});
  }
});
const port=Number(process.env.PHARMACY_PORT||3210);
const host=process.env.PHARMACY_HOST||'127.0.0.1';
setInterval(dispatchOne,5000).unref();
server.listen(port,host,()=>console.log('Pharmacy running at http://'+host+':'+server.address().port));
