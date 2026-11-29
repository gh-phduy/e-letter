// Adapt the reference's content in-place while preserving its components/layout.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const parser=require('@babel/parser');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../public/thu-demo/maison');
const event=JSON.parse(fs.readFileSync(path.join(root,'../event.json'),'utf8'));
event.mapsUrl='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(event.venue+', '+event.address);
event.calendarUrl='../acta-7-nam.ics?v='+createHash('sha256').update(JSON.stringify(event)).digest('hex').slice(0,10);
const eventModuleVersion=createHash('sha256').update(fs.readFileSync(path.join(root,'shareholder-event.js'))).digest('hex').slice(0,10);
const recipientName='Nguyễn Phương Duy'; // Preview recipient; production must use verified recipient data.
const source=fs.readFileSync(path.join(root,'maison-reference.js'),'utf8');
const ast=parser.parse(source,{sourceType:'module'});
const nodes=new Map();
function visit(node){if(!node||typeof node!=='object')return;if(node.type==='VariableDeclarator'&&node.id.type==='Identifier')nodes.set(node.id.name,node.init);for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value)}}visit(ast);
const translations=nodes.get('u2');
const base=vm.runInNewContext('('+source.slice(translations.start,translations.end)+')').en;
const c=JSON.parse(JSON.stringify(base));
const update=(key,values)=>Object.assign(c[key],values);
update('hero',{tapToOpen:'Chạm để mở',gettingMarried:'Thư mời từ Acta',date:'Đại tiệc tri ân',confirmAttendance:'Kính mời Quý Cổ đông tham dự',scrollDown:'Xem thư mời',names:'Đại hội\nCổ đông',recipientLabel:'Trân trọng kính mời',recipientName});
update('countdown',{title:'Ngày hội ngộ',subtitle:'Thời gian chính thức sẽ được cập nhật',days:'Ngày',hours:'Giờ',minutes:'Phút',seconds:'Giây'});
update('invitation',{subtitle:'Trân trọng kính mời',title:'Quý Cổ đông cùng Acta\ngặp gỡ, đối thoại và kết nối\ntại Đại hội cổ đông và Đại tiệc tri ân'});
const journey=[
 {year:'Niềm tin',title:'Cùng đồng hành',text:'Trân trọng sự tin tưởng và gắn bó của Quý Cổ đông trên hành trình phát triển của Acta.'},
 {year:'Chia sẻ',title:'Cùng nhìn lại',text:'Một dịp để cùng cập nhật hoạt động, trao đổi thông tin và nhìn lại những dấu mốc đã qua.'},
 {year:'Tầm nhìn',title:'Cùng hướng tới',text:'Lắng nghe những góc nhìn và thảo luận về định hướng phát triển trong chặng đường sắp tới.'},
 {year:'Hội ngộ',title:'Cùng kết nối',text:'Gặp gỡ tại Đại hội cổ đông và Đại tiệc tri ân, cùng nâng ly cho sự đồng hành và những giá trị dài lâu.'}
];
update('ourStory',{journey:'Hành trình',title:'Đồng hành',events:journey});
update('ourJourney',{title:'Đồng hành',subtitle:'Chung tầm nhìn, chung một hành trình',events:journey});
const programme=[
 {time:'Phần I',title:'Đón tiếp',description:'Đón tiếp và hướng dẫn Quý Cổ đông tham dự.'},
 {time:'Phần II',title:'Khai mạc',description:'Phát biểu chào mừng và giới thiệu chương trình.'},
 {time:'Phần III',title:'Chia sẻ',description:'Cập nhật hoạt động và định hướng phát triển của Acta.'},
 {time:'Phần IV',title:'Đối thoại',description:'Lắng nghe và trao đổi cùng Quý Cổ đông.'},
 {time:'Phần V',title:'Đồng hành',description:'Chia sẻ những góc nhìn cho chặng đường phía trước.'},
 {time:'Phần V',title:'Đại tiệc tri ân',description:'Thưởng tiệc, nâng ly và kết nối cộng đồng cổ đông.'},
 {time:'Phần VII',title:'Khép lại',description:'Lưu giữ những khoảnh khắc của ngày hội ngộ.'}
];
update('dayProgram',{label:'Chương trình dự kiến',title:'Ngày hội ngộ',subtitle:'Thời gian và địa điểm sẽ được cập nhật',events:programme});
update('gifts',{title:'Chương trình',description:'',description2:'Tài liệu và thông tin phục vụ đại hội sẽ được cập nhật tại đây.',viewGiftList:'Xem tài liệu',downloadHere:'Tài liệu đang cập nhật',sectionTitle:'Chương trình',sectionSubtitle:'Đại hội cổ đông & Đại tiệc tri ân',event1Title:'Đại hội cổ đông',event1Desc:'Cập nhật hoạt động và trao đổi định hướng cùng Quý Cổ đông.',event1Location:'Địa điểm chờ cập nhật',event2Title:'Đại tiệc tri ân',event2Desc:'Thưởng tiệc, chia sẻ và kết nối cộng đồng cổ đông.',event2Location:'Địa điểm chờ cập nhật',event3Title:'Giao lưu',event3Desc:'Cùng trò chuyện và lưu giữ những khoảnh khắc đáng nhớ.',event3Location:'Địa điểm chờ cập nhật'});
update('registry',{label:'Thông tin dành cho cổ đông',title:'Tài liệu đại hội',intro:'Thông tin rõ ràng để Quý Cổ đông thuận tiện theo dõi và chuẩn bị trước khi tham dự.',intro2:'Chương trình, tài liệu và hướng dẫn sẽ được bổ sung khi công bố chính thức.',showDetails:'Xem thông tin',hideDetails:'Thu gọn',bankTitle:'Tài liệu & hướng dẫn',bankNote:'Các tài liệu dưới đây đang chờ cập nhật.',bankFields:[{label:'Chương trình',value:'Chờ cập nhật'},{label:'Tài liệu đại hội',value:'Chờ cập nhật'},{label:'Hướng dẫn tham dự',value:'Chờ cập nhật'}],copy:'Sao chép',copied:'Đã sao chép'});
update('accommodation',{label:'Chuẩn bị tham dự',title:'Thông tin hỗ trợ',intro:'Một vài thông tin để Quý Cổ đông chủ động sắp xếp việc tham dự đại hội và buổi tiệc.',hotels:[
 {name:'Địa điểm tổ chức',tier:'Không gian hội ngộ',distance:'Chờ xác nhận',description:'Địa chỉ và không gian sự kiện sẽ được cập nhật trong thư mời chính thức.',price:'',url:'#pending'},
 {name:'Hướng dẫn di chuyển',tier:'Thuận tiện tham dự',distance:'Chờ cập nhật',description:'Bản đồ, thông tin gửi xe và hướng dẫn đón tiếp sẽ được bổ sung sau.',price:'',url:'#pending'},
 {name:'Hỗ trợ cổ đông',tier:'Đồng hành cùng Quý vị',distance:'Chờ cập nhật',description:'Đầu mối liên hệ của Ban tổ chức sẽ được công bố cùng chương trình.',price:'',url:'#pending'}
],codeLabel:'Thông tin',bookLabel:'Chờ cập nhật',copied:'Đã sao chép',note:'Ban tổ chức sẽ cập nhật khi có thông tin chính thức.'});
update('details',{subtitle:'Trân trọng kính mời',title:'Thông tin tham dự',description:'Đại hội cổ đông và Đại tiệc tri ân Acta.',ceremony:'Đại hội cổ đông',ceremonyDesc:'Cùng nhìn lại hành trình và trao đổi về định hướng phát triển.',openMaps:'Địa điểm chờ cập nhật',addCalendar:'Thời gian chờ cập nhật',dressCode:'Trang phục',breakfastLabel:'Đón tiếp cổ đông',breakfastDesc:'Hướng dẫn tham dự và ổn định chỗ ngồi.',arrivalTitle:'Di chuyển & đón tiếp',parkingInfo:'Thông tin gửi xe tại ',parkingStreet:'địa điểm tổ chức',parkingExtra:' sẽ được cập nhật.',importantNote:'Thông tin cần biết',parkingRestriction:'Hướng dẫn đón tiếp sẽ được thông báo khi địa điểm được xác nhận.',carpoolNote:'Quý Cổ đông vui lòng theo dõi các cập nhật từ Ban tổ chức.',ceremonyLabel:'Đại hội cổ đông',ceremonyVenueName:'Địa điểm chờ cập nhật',ceremonyAddress:'Thông tin chính thức sẽ được công bố sau.',receptionLabel:'Đại tiệc tri ân',receptionVenueName:'Địa điểm chờ cập nhật',receptionAddress:'Thông tin chính thức sẽ được công bố sau.'});
update('menu',{label:'Đại tiệc tri ân',title:'Thưởng tiệc',intro:'Một buổi tiệc để sẻ chia niềm vui và gửi lời tri ân đến Quý Cổ đông.',courses:[{course:'Mở đầu',name:'Chào đón',description:'Gặp gỡ và cùng chia sẻ những câu chuyện trong không gian ấm cúng.'},{course:'Thưởng tiệc',name:'Đồng hành',description:'Nâng ly cho sự tin tưởng và những giá trị chung trên hành trình phát triển.'},{course:'Kết nối',name:'Hội ngộ',description:'Giao lưu, kết nối và lưu giữ những khoảnh khắc đáng nhớ.'}],note:'Thực đơn chính thức sẽ được cập nhật. Quý Cổ đông có thể nêu nhu cầu ăn uống trong phần phản hồi.'});
update('thingsToDo',{label:'Trước ngày hội ngộ',title:'Chuẩn bị tham dự',intro:'Một vài lưu ý để Quý Cổ đông thuận tiện theo dõi thông tin sự kiện.',places:[{tag:'Thư mời',name:'Thông tin cá nhân',description:'Kiểm tra thông tin trên thư mời và phản hồi nếu cần hỗ trợ.',distance:'Trước khi tham dự'},{tag:'Tài liệu',name:'Theo dõi cập nhật',description:'Theo dõi chương trình và tài liệu đại hội khi được công bố.',distance:'Trong thư mời này'},{tag:'Kết nối',name:'Nhu cầu hỗ trợ',description:'Ghi chú nhu cầu di chuyển, chế độ ăn hoặc hỗ trợ khác trong phần phản hồi.',distance:'Gửi đến Ban tổ chức'}]});
update('transport',{title:'Hướng dẫn tham dự',subtitle:'Di chuyển & đón tiếp',cards:[{title:'Địa điểm & di chuyển',when:'Chờ cập nhật',detail:'Thông tin địa điểm chính thức',note:'Địa chỉ, bản đồ và hướng dẫn di chuyển sẽ được bổ sung sau.'},{title:'Đón tiếp & gửi xe',when:'Chờ cập nhật',detail:'Hướng dẫn từ Ban tổ chức',note:'Thông tin đón tiếp và gửi xe sẽ được gửi đến Quý Cổ đông trước sự kiện.'}]});
update('dressCode',{subtitle:'Gợi ý trang phục',men:'Nam',menCode:'Lịch thiệp',menDesc:'Vest, sơ mi hoặc trang phục công sở trang trọng.',women:'Nữ',womenCode:'Thanh lịch',womenDesc:'Trang phục công sở hoặc dạ tiệc thanh lịch.',note:'',title:'Trang phục',dressCodeLabel:'Trang trọng',description:'Quý Cổ đông lựa chọn trang phục lịch thiệp, phù hợp với không gian đại hội và buổi tiệc.'});
update('rsvp',{subtitle:'Hẹn gặp Quý Cổ đông',title:'Phản hồi thư mời',confirmAttendance:'Xác nhận dự kiến tham dự',deadline:'Thời gian và địa điểm chính thức sẽ được cập nhật.',thankYouTitle:'Trân trọng cảm ơn',thankYouDesc1:'Cảm ơn Quý Cổ đông đã phản hồi thư mời.',thankYouDesc2:'Acta trân trọng sự đồng hành của Quý Cổ đông.',thankYouVenue:'Hẹn gặp tại đại hội.',thankYouSignature:'Ban tổ chức Acta',addCalendar:'Thời gian chờ cập nhật',cantAttendNote:'Nếu có thay đổi, Quý Cổ đông vui lòng thông báo đến Ban tổ chức khi đầu mối liên hệ được công bố.',declineTitle:'Cảm ơn Quý Cổ đông',declineDesc1:'Ban tổ chức trân trọng ghi nhận phản hồi.',declineDesc2:'Mong được đồng hành cùng Quý Cổ đông trong những hoạt động sắp tới.',submitAnother:'Phản hồi lại',fullName:'Họ và tên cổ đông *',fullNamePlaceholder:'Họ và tên',email:'Email *',emailPlaceholder:'Địa chỉ email',attending:'Quý Cổ đông dự kiến tham dự? *',accept:'Tôi dự kiến tham dự',decline:'Tôi chưa thể tham dự',guests:'Số người tham dự',guest:'Khách',guestsLabel:'Khách',message:'Ý kiến dành cho Ban tổ chức',messagePlaceholder:'Ý kiến hoặc nhu cầu hỗ trợ…',sending:'Đang gửi phản hồi…',send:'Gửi phản hồi tham dự',mealLabel:'Nhu cầu ăn uống *',mealPlaceholder:'Chọn nhu cầu',mealMeat:'Thực đơn thông thường',mealFish:'Thực đơn cá',mealVegan:'Thuần chay',mealVegetarian:'Ăn chay',mealGluten:'Không gluten',mealAllergies:'Dị ứng',allergiesLabel:'Dị ứng / nhu cầu hỗ trợ',allergiesPlaceholder:'Ghi chú nhu cầu ăn uống…',companionsTitle:'Người đi cùng',companionsDescription:'Thông tin người đi cùng sẽ thực hiện theo hướng dẫn chính thức của Ban tổ chức.',addAdult:'Thêm người lớn',addChild:'Thêm trẻ em',adultsCount:'Người lớn',childrenCount:'Trẻ em',adultLabel:'Người lớn',childLabel:'Trẻ em',companionNamePlaceholder:'Họ và tên',companionAllergiesPlaceholder:'Nhu cầu hỗ trợ (nếu có)',validationPrimaryMeal:'Vui lòng chọn nhu cầu ăn uống',validationCompanion:'Vui lòng nhập đủ thông tin người đi cùng'});
update('welcome',{title:'Trân trọng kính mời',description:'Acta trân trọng kính mời Quý Cổ đông tham dự Đại hội cổ đông và Đại tiệc tri ân.'});
Object.assign(c.rsvp.dietary,{title:'Nhu cầu ăn uống',description:'Quý Cổ đông vui lòng ghi chú nhu cầu hỗ trợ về ăn uống:',glutenFree:'Không gluten',lactoseFree:'Không lactose',vegetarian:'Ăn chay',vegan:'Thuần chay',nutAllergy:'Dị ứng các loại hạt',fruitAllergy:'Dị ứng trái cây',otherLabel:'Nhu cầu khác:',otherPlaceholder:'Ghi chú dị ứng hoặc nhu cầu ăn uống…'});
update('faq',{preTitle:'Thông tin dành cho cổ đông',title:'Một vài giải đáp',items:[{question:'Chương trình gồm những hoạt động nào?',answer:'Đại hội cổ đông và Đại tiệc tri ân, cùng các hoạt động trao đổi thông tin và kết nối. Lịch trình chính thức sẽ được cập nhật.'},{question:'Khi nào có địa điểm và tài liệu?',answer:'Thông tin sẽ được cập nhật trong thư mời khi được Ban tổ chức xác nhận.'}]});
update('footer',{madeWith:'Trân trọng',forOurDay:'Đại hội cổ đông & Đại tiệc tri ân',by:'từ'});
update('extras',{tagline:'Trân trọng kính mời\nQuý Cổ đông '+recipientName+'\ntham dự Đại hội cổ đông Acta',countdownTitle:'Ngày hội ngộ',countdownSubtitle:'Thời gian chính thức sẽ được cập nhật',countdownMessage:'Cùng nhìn lại hành trình.\nCùng kiến tạo tương lai.',daysLabel:'Ngày',hoursLabel:'Giờ',minutesLabel:'Phút',glimpseTitle:'Khoảnh khắc',journeyTitle:'Đồng hành',orderTitle:'Chương trình',orderSubtitle:'Đại hội cổ đông & Đại tiệc tri ân',orderEvents:[{title:'Đại hội cổ đông',phrase:'Địa điểm chờ cập nhật'},{title:'Đại tiệc tri ân',phrase:'Địa điểm chờ cập nhật'}],eventSubtitle:'Trân trọng kính mời',eventTitle:'Thông tin tham dự',ceremonyLabel:'Đại hội cổ đông',ceremonyTimePrefix:'Thời gian',openMaps:'Địa điểm chờ cập nhật',addCalendar:'Thời gian chờ cập nhật'});
// Legacy travel content is not mounted, but no wedding/location fixtures are retained.
c.travel={...c.travel,subtitle:'Thông tin tham dự',title:'Di chuyển & lưu trú',description:'Thông tin sẽ được cập nhật.',whereToStay:'Lưu trú',gettingThere:'Di chuyển',byAir:'Đường hàng không',byAirDesc:'Thông tin sẽ được cập nhật.',byCar:'Đường bộ',byCarDesc:'Thông tin sẽ được cập nhật.',thingsToDo:'Chuẩn bị tham dự',thingsToDoDesc:'Theo dõi các thông báo từ Ban tổ chức.',attractions:[],questions:'Cần hỗ trợ?',questionsDesc:'Đầu mối liên hệ sẽ được công bố sau.',hotels:[]};
require('./shareholder-event-content.cjs')(c,event,recipientName);
const changes=[];
function replaceNode(id,text){const n=nodes.get(id);if(!n)throw Error('Missing reference node '+id);changes.push({start:n.start,end:n.end,text})}
replaceNode('u2',JSON.stringify({en:c,es:c}));
replaceNode('Ht',JSON.stringify({time:event.timeLabel,venueName:event.venue,venueAddress:event.address,mapsUrl:event.mapsUrl,receptionName:event.venue,receptionMapsUrl:event.mapsUrl,calStart:stamp(event.startsAt),calEnd:stamp(event.endsAt),calSummary:event.title+' – '+event.community}));
replaceNode('Ym','()=>{const e=Math.max(0,Date.parse('+JSON.stringify(event.startsAt)+')-Date.now());return {days:Math.floor(e/864e5),hours:Math.floor(e/36e5%24),minutes:Math.floor(e/6e4%60)}}');
replaceNode('W4','()=>{const [remaining,setRemaining]=v.useState(Ym),{t}=Qe();v.useEffect(()=>{const timer=setInterval(()=>setRemaining(Ym()),3e4);return()=>clearInterval(timer)},[]);return createCountdown(d,remaining,t.extras)}');
replaceNode('f4','()=>createEventDetails(d,'+JSON.stringify(event)+')');
// Keep recipient text live and separate from the shared opening film.
const heroNode=nodes.get('tR');
let heroCode=source.slice(heroNode.start,heroNode.end);
const curtainSlot='children:[null,d.jsx("img"';
if(!heroCode.includes(curtainSlot))throw Error('Missing physical curtain slot');
heroCode=heroCode.replace(curtainSlot,'children:[createHeroCurtains(d),d.jsx("img"');
const divider='d.jsxs("div",{className:"hero-divider';
if(!heroCode.includes(divider))throw Error('Missing hero recipient insertion point');
replaceNode('tR',heroCode.replace(divider,'d.jsx("p",{className:"hero-motto",children:l.hero.motto}),d.jsxs("div",{className:"hero-recipient",children:[d.jsx("p",{className:"hero-recipient-label",children:l.hero.recipientLabel}),d.jsx("p",{className:"hero-recipient-name",children:l.hero.recipientName})]}),d.jsx("p",{className:"hero-event-meta",children:l.hero.meta}),'+divider).replace('className:"hero-heading uppercase font-semibold hero-ink"', 'className:"hero-heading uppercase font-semibold hero-ink"').replace('d.jsxs("div",{className:"hero-artboard",children:[', 'd.jsxs("div",{className:"hero-artboard",children:[d.jsx("img",{src:"./corporate/crest.svg?v=2",alt:"Acta",className:"hero-desktop-crest","aria-hidden":"true"}),'));
// Keep the closing event title, remove the reference provider's credit row.
const footerNode=nodes.get('jO');
let creditNode;
function findCredit(node){
  if(!node||typeof node!=='object')return;
  if(node.type==='CallExpression'&&node.arguments[1]?.type==='ObjectExpression'&&node.arguments[1].properties.some(p=>p.key?.name==='className'&&p.value?.value==='flex items-center justify-center gap-2 text-white/40 text-sm'))creditNode=node;
  for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(findCredit);else if(value&&typeof value==='object')findCredit(value)}
}
findCredit(footerNode);
if(!creditNode)throw Error('Missing provider credit row');
replaceNode('jO',source.slice(footerNode.start,creditNode.start)+'null'+source.slice(creditNode.end,footerNode.end));
let result=source;
for(const n of changes.sort((a,b)=>b.start-a.start))result=result.slice(0,n.start)+n.text+result.slice(n.end);
// Preserve the original hero, section components, art placement and interactions.
result=result.replace('e.split(/(&)/)','e.split(/(&|\\n)/)');
result=result.replace('src:"./optimized/maison-opening-final.jpg.webp"','src:"./optimized/shareholder-stage-bare-v2.webp"');
result=result.replace('setInterval(()=>t(Ym()),1e3)','setInterval(()=>t(Ym()),3e4)');
result=result.replace('d.jsx(fI,{}),d.jsx(W4,{})','createDesktopNav(d,'+JSON.stringify(event)+'),createAnniversary(d,'+JSON.stringify(event)+'),d.jsx(fI,{}),d.jsx(W4,{})');
result=result.replace('d.jsx(H3,{}),d.jsx(n$,{}),d.jsx(I$,{}),d.jsx(NO,{}),d.jsx(n4,{}),d.jsx(jO,{})','d.jsx(NO,{}),createGalaFooter(d,'+JSON.stringify(event)+')');
for(const [from,to] of [['Banquete','Đại tiệc tri ân'],['A las 18:00','Thời gian chờ cập nhật'],['Av. las Bajas, 89, 35558','Địa điểm chờ cập nhật'],['Caleta de Famara, Lanzarote, España','Thông tin chính thức sẽ được công bố sau.'],['Abrir Hacienda La Rosaleda en Google Maps','Địa điểm chờ cập nhật'],['THERE IS A MESSAGE FOR YOU. TAP TO OPEN IT.','CÓ MỘT LỜI MỜI DÀNH CHO QUÝ CỔ ĐÔNG.'],['Close the invitation','Gấp thư mời'],['Open the invitation','Mở thư mời']]) result=result.replaceAll(JSON.stringify(from),JSON.stringify(to));
result=result.replaceAll('./optimized/journey-ring-box-embr-4k.webp.webp','./optimized/journey-flowers-emb-4k.webp.webp').replaceAll('./optimized/birds-with-ring.png.webp','./optimized/getting-there-icon-4k.webp.webp');
// Replace baked-in wedding illustrations as well as the translated copy.
const corporateArt={
  'timeline-background-4k.webp.webp':'timeline.webp?v=2',
  'linen-bg.jpg.webp':'linen.svg',
  'countdown-linen-bg.jpg.webp':'linen.svg',
  'dress-code-linen-bg.jpg.webp':'linen.svg',
  'countdown-column-left-v3-4k.webp.webp':'column-left.svg',
  'countdown-column-right-v3-4k.webp.webp':'column-right.svg',
  'background-try.png.webp':'event-frame.svg',
  'journey-flowers-emb-4k.webp.webp':'report.webp',
  'journey-fan-4k.webp.webp':'crest.svg?v=2',
  'journey-trees-4k.webp.webp':'growth.svg',
  'gift-rose-4k.webp.webp':'report.webp',
  'rsvp-ornament-4k.webp.webp':'crest.svg?v=2',
  'dress-code-attire-4k.webp.webp':'attire.webp',
  'accommodation-building-4k.webp.webp':'hall.webp',
  'getting-there-icon-4k.webp.webp':'transport.svg',
  'things-to-do-fountain-4k.webp.webp':'dialogue.svg',
  'floral-staircase-D328f6-T.png.webp':'hall.webp',
  'envelope-closed-4k.webp.webp':'report.webp',
  'envelope-open-4k.webp.webp':'report.webp'
};
for(const [from,to] of Object.entries(corporateArt))result=result.replaceAll('./optimized/'+from,'./corporate/'+to);
result=result.replaceAll('rgba(246,241,233,0.58)','rgba(52,9,18,0.82)');
result=result.replaceAll('Embroidered lace wedding envelope, closed','Phong bì thư mời, đang đóng').replaceAll('Embroidered lace envelope opened, reading You are invited','Phong bì thư mời, đã mở');
result=result.replaceAll('Embroidered floral staircase','Không gian đại hội và đại tiệc');
result=result.replaceAll('Valentina & Mateo Wedding Celebration — Ceremony begins at','Đại hội cổ đông Acta — Thời gian');
result=result.replaceAll('There is a message for you. Tap to open it.','Chạm để xem lời mời dành riêng cho bạn.').replaceAll('Tienes un mensaje. Toca para abrirlo.','Chạm để xem lời mời dành riêng cho bạn.');
result=result.replace('d.jsx(gd,{path:"/",element:d.jsx($$,{})}),d.jsx(gd,{path:"*",element:d.jsx(L$,{})})',()=> 'd.jsx(gd,{path:"*",element:d.jsx($$,{})})');
result='import {createDesktopNav,createEventDetails,createAnniversary,createCountdown,createHeroCurtains,createGalaFooter} from "./shareholder-event.js?v='+eventModuleVersion+'";\n'+result;
fs.writeFileSync(path.join(root,'maison-shareholder.js'),result);
fs.writeFileSync(path.join(root,'shareholder-content.json'),JSON.stringify(c,null,2)+'\n');
const version=createHash('sha256').update(result).digest('hex').slice(0,10);
const cssVersion=createHash('sha256').update(fs.readFileSync(path.join(root,'shareholder-maison.css'))).digest('hex').slice(0,10);
const revealVersion=createHash('sha256').update(fs.readFileSync(path.join(root,'shareholder-reveal.js'))).digest('hex').slice(0,10);
const curtainsVersion=createHash('sha256').update(fs.readFileSync(path.join(root,'hero-curtains.css'))).digest('hex').slice(0,10);
let html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('lang="en"','lang="vi"').replace('content="width=device-width,initial-scale=1"','content="width=device-width,initial-scale=1,viewport-fit=cover"').replace("connect-src 'none'","connect-src 'self' https://wvtckxuunobjijcrhmot.supabase.co").replace('<title>The Maison · Local reference</title>','<meta name="theme-color" content="#340912"><link rel="icon" type="image/png" href="/favicon.png?v=1"><title>Thư mời đại tiệc 7 năm · Acta</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600&display=swap"><script src="/config.js"></script>').replace('./maison-reference.js','./maison-shareholder.js?v='+version).replace('</head>','<link rel="stylesheet" href="./shareholder-maison.css?v='+cssVersion+'"></head>').replace("note.textContent='Local preview — no response sent.'","const p=new URLSearchParams(location.search),slug=window.__ACTA_SLUG__||p.get('slug'),cfg=window.ACTA_CONFIG||{};const yesEl=e.target.querySelector('#yes'),noEl=e.target.querySelector('#no');const isYes=yesEl&&yesEl.getAttribute('data-state')==='checked',isNo=noEl&&noEl.getAttribute('data-state')==='checked';if(!isYes&&!isNo){note.style.color='#f5b8b8';note.textContent='Vui lòng chọn dự kiến tham dự hoặc chưa thể tham dự.';return}const mealEl=e.target.querySelector('[role=\"combobox\"]');const mealTxt=isYes&&mealEl?mealEl.textContent.trim():'';const rsvp_meal=mealTxt&&mealTxt!=='Chọn nhu cầu'?mealTxt:null;const dietEl=e.target.querySelector('#primaryDietary'),msgEl=e.target.querySelector('#message');const rsvp_dietary=isYes&&dietEl&&dietEl.value.trim()?dietEl.value.trim():null;const rsvp_note=msgEl&&msgEl.value.trim()?msgEl.value.trim():null;if(slug&&cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY){const btn=e.target.querySelector('button[type=\"submit\"]');if(btn)btn.disabled=true;note.style.color='#e9c477';note.textContent='Đang gửi phản hồi đến Ban tổ chức…';fetch(cfg.SUPABASE_URL.replace(/\\/+$/,'')+'/rest/v1/rpc/submit_invitation_rsvp',{method:'POST',headers:{apikey:cfg.SUPABASE_ANON_KEY,Authorization:'Bearer '+cfg.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_slug:slug,p_status:isNo?'declined':'attending',p_meal:rsvp_meal,p_dietary:rsvp_dietary,p_note:rsvp_note})}).then(r=>{if(btn)btn.disabled=false;if(r.ok){note.style.color='#8ce0a8';note.textContent=isNo?'Cảm ơn Quý vị đã phản hồi. Hẹn đồng hành cùng Quý vị ở những dịp sắp tới!':'Cảm ơn Quý vị đã xác nhận tham dự! Ban tổ chức rất hân hạnh đón tiếp.'}else{note.style.color='#f5b8b8';note.textContent='Không gửi được phản hồi (HTTP '+r.status+'), vui lòng thử lại.'}}).catch(()=>{if(btn)btn.disabled=false;note.style.color='#f5b8b8';note.textContent='Lỗi kết nối, vui lòng thử lại.'})}else{note.style.color='#e9c477';note.textContent='Bản xem thử: phản hồi chưa được gửi đến Ban tổ chức (hãy mở bằng link thư mời riêng).'}");
html=html.replace('</head>','<link rel="stylesheet" href="./hero-curtains.css?v='+curtainsVersion+'"><script src="./shareholder-reveal.js?v='+revealVersion+'"></script></head>');
fs.writeFileSync(path.join(root,'shareholder.html'),html);
// Synchronize the opener's labels/live status with the same preview recipient.
const parentPath=path.join(root,'../index.html');
let parent=fs.readFileSync(parentPath,'utf8');
const oldName=parent.match(/(?:const|let) recipientName = ['"]([^'"\n]+)['"];/)?.[1];
if(!oldName)throw Error('Missing parent recipient fixture');
parent=parent.replaceAll(oldName,recipientName);
const motionStyleVersion=createHash('sha256').update(fs.readFileSync(path.join(root,'../letter-transition.css'))).digest('hex').slice(0,10);
parent=parent.replace(/(?:\.|\/thu-demo)\/letter-transition\.css\?v=[^"\s]+/,'/thu-demo/letter-transition.css?v='+motionStyleVersion);
parent=parent.replaceAll('Thư mời Đại hội cổ đông Acta','Thư mời đại tiệc 7 năm');
parent=parent.replace(/\s*sandbox="[^"]*"/,'');
fs.writeFileSync(parentPath,parent);
// A shared event calendar contains no recipient data. UTF-8 lines fold at 75 octets.
const escapeIcs=s=>String(s).replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
function stamp(s){return new Date(s).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');}
const foldIcs=line=>{let out='',part='';for(const char of line){if(Buffer.byteLength(part+char)>75){out+=part+'\r\n';part=' ';}part+=char;}return out+part;};
const calendar=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Acta//Anniversary Invitation//VI','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:acta-7-nam-20261205@acta.local','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(event.startsAt),'DTEND:'+stamp(event.endsAt),'SUMMARY:'+escapeIcs(event.title+' – '+event.community),'LOCATION:'+escapeIcs(event.venue+', '+event.address),'DESCRIPTION:'+escapeIcs(event.message+'\n'+event.theme),'END:VEVENT','END:VCALENDAR'];
fs.writeFileSync(path.join(root,'../acta-7-nam.ics'),calendar.map(foldIcs).join('\r\n')+'\r\n');
console.log('Maison components preserved; shareholder content applied.');
