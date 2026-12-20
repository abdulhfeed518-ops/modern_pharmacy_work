export const categories = [['all','الكل','grid']];
// A single catalog root with editable, flat departments under it. Inventory itself
// is pharmacy-specific and should be imported from the owner's authorized list.
export const departmentSeed = [
 ['market','منتجات الصيدلية',null],
 ['med','الأدوية','market'], ['analgesics','المسكنات وخافضات الحرارة','market'], ['cold-flu','البرد والإنفلونزا','market'], ['digestive','الجهاز الهضمي','market'], ['allergy','الحساسية والربو','market'], ['antibiotics','المضادات الحيوية بوصفة','market'], ['heart','القلب والضغط','market'], ['diabetes','السكري والغدد','market'], ['skin-medicine','أدوية الجلدية','market'], ['eye-ear','أدوية العين والأذن','market'], ['women-health','صحة المرأة','market'], ['child-medicine','أدوية الأطفال','market'], ['first-aid','الإسعافات الأولية','market'],
 ['care','العناية الشخصية','market'], ['skin','العناية بالبشرة','market'], ['oral','العناية بالفم والأسنان','market'], ['hair','العناية بالشعر','market'], ['hygiene','النظافة الشخصية','market'], ['mother-baby','الأم والطفل','market'], ['baby-care','العناية بالطفل','market'], ['mother-care','العناية بالأم','market'], ['feeding','الرضاعة والتغذية','market'],
 ['tools','المستلزمات والأجهزة الطبية','market'], ['devices','الأجهزة الطبية','market'], ['dressings','الضمادات والشاش','market'], ['diagnostics','مستلزمات الفحص','market'], ['mobility','مستلزمات الحركة والرعاية المنزلية','market'],
 ['well','الفيتامينات والمكملات','market'], ['vitamins','الفيتامينات','market'], ['minerals','المعادن','market'], ['supplements','المكملات الغذائية','market'], ['nutrition','التغذية الصحية','market'], ['sports-nutrition','التغذية الرياضية','market'], ['healthy-food','الأغذية الصحية','market']
];
export const seed = [
 ['باراسيتامول','Paracetamol','analgesics',1200,16,1,650,900],
 ['فيتامين سي','Vitamin C','well',1800,12,2,950,1350],
 ['ميزان حرارة رقمي','Digital Thermometer','tools',2400,9,3,1550,1900],
 ['مرطب للبشرة','Moisturizing Cream','care',1600,14,4,850,1250],
 ['شاش طبي معقم','Sterile Gauze','tools',700,20,3,350,500],
 ['غسول لطيف للبشرة','Gentle Cleanser','care',1900,11,4,1050,1425],
 ['محلول ملحي','Saline Solution','med',850,13,1,420,650],
 ['مكمل متعدد الفيتامينات','Multivitamin','well',2700,8,2,1600,2050]
];
