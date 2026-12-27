(function(){
  const params = new URLSearchParams(location.search), mode = params.get('m') || 'home';
  window.__netFail = +(params.get('net') || 0); window.__rtFail = params.get('rt') === '1'; window.__tf = +(params.get('tf') || 0);
  window.__subs = 0; window.__rt = []; window.__stFail = false; window.__uploads = []; window.__notify = [];
  // Falla de red simulada: N consultas seguidas, o cualquiera mientras navigator.onLine sea false.
  const netDown = () => { if (window.__netFail > 0) { window.__netFail--; return true; } return navigator.onLine === false; };
  const netErr = { data: null, error: { message: 'TypeError: Failed to fetch' } };
  const A='u-a', B='u-b', now=Date.now(), iso=m=>new Date(now-m*60000).toISOString();
  const td = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Monterrey'}).format(new Date());
  const ya = (y)=> (+td.slice(0,4)-y)+td.slice(4);
  const fut = d => new Date(now+d*864e5).toISOString();
  const T = {
    members:[{user_id:A,couple_id:'c1',name:'Bolillo',tz:'America/Monterrey'},{user_id:B,couple_id:'c1',name:'Concha',tz:'Europe/Madrid'}],
    couples:[{id:'c1',code:'15B3C41D',start_date:params.get('ns')?null:'2025-10-24',meet_at:new Date(now+2*864e5+5*3600e3).toISOString(),meet_note:'Te recojo en el aeropuerto'}],
    expenses:[{id:1,paid_by:A,title:'Cena italiana',amount:'860.00',split:'mitad',spent_on:'2026-12-19',settled:false},{id:2,paid_by:B,title:'Boletos del cine',amount:'240.00',split:'todo',spent_on:'2026-12-18',settled:false},{id:3,paid_by:B,title:'Súper',amount:'1200.00',split:'mitad',spent_on:'2026-12-01',settled:true}],
    moods:[{user_id:A,mood:'cansado',updated_at:iso(12),energy:params.get('k')?'media':undefined},{user_id:B,mood:'abrazo',updated_at:iso(3),energy:params.get('k')?'baja':undefined}],
    activity:[{user_id:B,kind:'ping',value:'beso',created_at:iso(1)},{user_id:B,kind:'mood',value:'abrazo',created_at:iso(3)}],
    phrases:[{id:1,user_id:B,text:'Eres mi bolillo favorito'}],
    events:[{id:1,name:'Cumpleaños de Concha',date:'2026-05-14',yearly:true},{id:2,name:'Viaje a Monterrey',date:'2027-01-09',yearly:false}],
    photos:[1,2,3,4,5,6,7].map(i=>({id:i,path:'c1/p'+i+'.jpg',caption:i===1?'La playa':null,taken_on:i<3?ya(1):'2026-0'+(i%9+1)+'-1'+i,private:false,width:1200,height:900,user_id:i%2?A:B})).concat([{id:9,path:'c1/p9.jpg',taken_on:'2026-11-02',private:true,width:900,height:1200,user_id:B}]),
    moments:[{id:1,title:'Primera cita',date:'2025-10-24',note:'Tacos y una caminata larga',photo_id:3},{id:2,title:'Nuestro primer viaje',date:'2026-03-15',note:null,photo_id:null}],
    letters:[
      {id:10,user_id:B,to_user:A,kind:'carta',title:'Para cuando leas esto',body:'Hola amor,\nte escribo porque…',open_at:null,when_text:'cuando estés triste',opened_at:iso(600),created_at:iso(3000)},
      {id:11,user_id:A,to_user:B,kind:'carta',title:'Feliz Navidad',body:'…',open_at:fut(4),opened_at:null,created_at:iso(100)},
      {id:12,user_id:A,to_user:B,kind:'nota',title:null,body:'Te amo',open_at:null,opened_at:iso(20),created_at:iso(200)},
      {id:13,user_id:B,to_user:A,kind:'privada',body:'Esta noche… 😏',open_at:null,opened_at:iso(5),created_at:iso(30)},
      {id:14,user_id:A,to_user:B,kind:'privada',body:'Cuenta conmigo',open_at:null,opened_at:null,created_at:iso(10)}],
    sealed: mode==='nota' ? [{id:20,kind:'nota',from_name:'Concha',created_at:iso(1)}] : [
      {id:15,kind:'carta',title:'Nuestro aniversario',when_text:null,open_at:fut(40),from_name:'Concha',created_at:iso(50)},
      {id:16,kind:'carta',title:null,when_text:'cuando no puedas dormir',open_at:null,from_name:'Concha',created_at:iso(70)}],
    answers: mode==='answered' ? [{user_id:A,qday:td,answer:'En la playa, viendo el atardecer contigo'},{user_id:B,qday:td,answer:'Cuando me cocinaste por primera vez'}] : [],
    plans:[{id:31,title:'Abrazo largo en el aeropuerto',kind:'visita',done_on:null},{id:32,title:'Ir por tacos',kind:'visita',done_on:'2026-12-10'},{id:33,title:'2026-12-14',kind:'reto',done_on:'2026-12-15',user_id:B},{id:1,title:'Ir a la playa',kind:'plan',done_on:null},{id:2,title:'Ver la aurora boreal',kind:'plan',done_on:null},{id:3,title:'Cocinar ramen',kind:'plan',done_on:'2026-11-20',photo_id:4},{id:4,title:'Karaoke',kind:'cita'},{id:5,title:'Leche',kind:'compra',user_id:B},{id:6,title:'Pasta de dientes',kind:'compra',user_id:A},{id:7,title:'Aguacates',kind:'compra',user_id:B,done_on:'2026-12-20'}],
    wishes:[{id:1,user_id:B,title:'Audífonos inalámbricos',link:'https://example.com',note:'Blancos'},{id:2,user_id:B,title:'Una planta para la sala'},{id:3,user_id:A,title:'Tenis para correr',note:'Talla 27'}],
    wish_bought:[{wish_id:1}],
    cycle_days: (()=>{ const cy=params.get('cy'); if(!cy) return []; const own=cy==='me'?A:B, back=+(params.get('d')||10); const d=n=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Monterrey'}).format(new Date(now-n*864e5));
      return [back,back+29,back+57,back+86].map((n,i)=>({id:i+1,user_id:own,start_date:d(n),end_date:(i||n>5)?d(n-5):null})); })(),
    cycle_settings: params.get('cy')==='me'?[{user_id:A,share:true,remind:true,mode:'normal',precise:!!params.get('p'),share_mood:true,share_symptoms:true}]:params.get('cy')==='her'?[{user_id:B,share:true,remind:true,mode:'normal'}]:[],
    cycle_logs: params.get('cy')==='me'?(()=>{ const d=n=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Monterrey'}).format(new Date(now-n*864e5)), back=+(params.get('d')||10), t=[36.40,36.45,36.38,36.42,36.44,36.41,36.62,36.68,36.70,36.66];
      return [{user_id:A,day:d(0),flow:null,pain:1,moods:['sensible'],symptoms:['cabeza'],help:['abrazo'],note:null},...(params.get('p')?t.map((x,i)=>({user_id:A,day:d(back-8-i),temp:x,moods:[],symptoms:[],help:[]})).filter(r=>r.day<=d(0)&&r.day!==d(0)):[])]; })():[],
    cycle_predictions: [],
    manuals: params.get('k')?[{user_id:A,calma:'Que me abracen sin hablar',molesta:'Que me interrumpan cuando cocino',consuelo:'Té y una película',comida:'Tacos al pastor'},{user_id:B,calma:'Música suave y un baño caliente, y que me dejen estar un rato sola sin preguntas',molesta:'Los gritos',consuelo:'Un abrazo largo',comida:'Enchiladas suizas'}]:[],
    checkins: params.get('k')?[{user_id:A,week:'2000-01-03',semana:'Pesada pero bien',necesito:'Tiempo juntos',agradezco:'Tu paciencia'}].concat(params.get('k')==='2'?[{user_id:B,week:'2000-01-03',semana:'Muy cansada, mucho trabajo y poco sueño pero feliz de verte pronto',necesito:'Un abrazo',agradezco:'Que me cuidas'}]:[]):[],
    thanks: params.get('k')?[{user_id:B,day:td,text:'Me hiciste el café sin que te lo pidiera'},{user_id:B,day:'2026-12-18',text:'Me escuchaste cuando estaba estresada'},{user_id:A,day:td,text:'Tu abrazo de ayer'}]:[],
    choices: params.get('k')?[{user_id:A,idx:0,pick:0},{user_id:B,idx:0,pick:0},{user_id:A,idx:1,pick:1},{user_id:B,idx:1,pick:0},{user_id:A,idx:2,pick:0}]:[],
    quiz_q: params.get('k')?[{id:1,user_id:B,question:'¿Cuál es mi postre favorito?'},{id:2,user_id:B,question:'¿Dónde quiero vivir algún día?'},{id:3,user_id:B,question:'¿Qué canción me hace llorar?'},{id:4,user_id:A,question:'¿Mi color favorito?'}]:[],
    quiz_a: params.get('k')?[{quiz_id:1,user_id:B,answer:'Flan napolitano'},{quiz_id:2,user_id:B,answer:'Junto al mar'},{quiz_id:4,user_id:A,answer:'Verde'}]:[],
    quiz_guess: params.get('k')?[{quiz_id:1,user_id:A,guess:'Pastel de chocolate',ok:null},{quiz_id:2,user_id:A,guess:'Junto al mar',ok:true},{quiz_id:4,user_id:B,guess:'Azul',ok:null}]:[],
    vouchers: params.get('k')?[{id:1,user_id:B,to_user:A,text:'Vale por un masaje de 20 minutos',status:'disponible'},{id:2,user_id:B,to_user:A,text:'Tú eliges la película',status:'cumplido'},{id:3,user_id:A,to_user:B,text:'Vale por una cena en tu lugar favorito',status:'canjeado'}]:[],
    walks: params.get('k')?[{id:1,user_id:A,day:td,place:'Café del parque',note:'Se nos pasó el tiempo',stars:5},{id:2,user_id:B,day:'2026-12-10',place:'Tacos de la esquina',stars:4}]:[],
    comfort_items: params.get('k')?[{id:1,user_id:A,text:'Chocolate caliente y una peli'},{id:2,user_id:B,text:'Que me llames un ratito'}]:[],
    recipes: params.get('k')?[{id:1,user_id:A,title:'Sopa de tortilla',notes:'Caldo de jitomate, tortilla frita, aguacate y queso fresco.\n1. Asar jitomate y cebolla.\n2. Licuar y freír.',created_at:iso(900)},{id:2,user_id:B,title:'Tacos de canasta',notes:null,created_at:iso(300)},{id:3,user_id:A,title:'Enchiladas verdes',notes:'Pollo, tomatillo y crema.',created_at:iso(100)}]:[],recipe_cooks: params.get('k')?[{id:1,recipe_id:1,user_id:B,day:'2026-12-10'},{id:2,recipe_id:1,user_id:A,day:'2026-11-20'},{id:3,recipe_id:2,user_id:A,day:td},{id:4,recipe_id:2,user_id:B,day:'2026-12-01'}]:[],
  songs: params.get('k')?(()=>{const t=Date.parse(td+'T12:00:00Z'),wk=n=>new Date(t-((new Date(t).getUTCDay()+6)%7)*864e5+n*7*864e5).toISOString().slice(0,10);return [{id:1,user_id:A,week:wk(0),title:'Lo que sea que nos pase',artist:'Natalia Lafourcade',url:'https://example.com/cancion',note:'Para el viaje'},{id:2,user_id:B,week:wk(0),title:'Bésame mucho',artist:'Consuelo Velázquez'},{id:3,user_id:A,week:wk(-1),title:'Tacos al pastor',artist:'Los Gatos'},{id:4,user_id:B,week:wk(-1),title:'Cuando me enamoro',note:'La de la cena'}];})():[],
  todo_places: params.get('k') ? [{id:1,user_id:A,name:'Tacos Lupita',kind:'comer',note:'El de la esquina',done_on:null,created_at:iso(90)},{id:2,user_id:B,name:'Café Lobo',kind:'cafe',note:null,done_on:null,created_at:iso(60)},{id:3,user_id:B,name:'Parque Fundidora',kind:'paseo',note:'Llevar algo para el sol',done_on:'2026-12-10',created_at:iso(400)}] : [],
  routine_items: params.get('k')?[{id:1,user_id:A,couple_id:'c1',label:'Tomar agua',slot:'manana',created_at:iso(14400)},{id:2,user_id:A,couple_id:'c1',label:'Estirar 5 minutos',slot:'manana',created_at:iso(14400)},{id:3,user_id:B,couple_id:'c1',label:'Mandar un mensaje bonito',slot:'manana',created_at:iso(14400)},{id:4,user_id:B,couple_id:'c1',label:'Lavar los trastes',slot:'noche',created_at:iso(14400)},{id:5,user_id:A,couple_id:'c1',label:'Leer 10 páginas',slot:'noche',created_at:iso(14400)}]:[], routine_checks: params.get('k')?(()=>{const r=[];for(let n=1;n<=4;n++){const d=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Monterrey'}).format(new Date(now-n*864e5));for(const u of [A,B])for(const id of [1,2,3,4,5])r.push({user_id:u,item_id:id,day:d});}r.push({user_id:A,item_id:1,day:td},{user_id:A,item_id:2,day:td},...[1,2,3,4,5].map(id=>({user_id:B,item_id:id,day:td})));return r;})():[],
    traditions: params.get('k')?[{id:1,user_id:A,title:'Primer café del año',month:1,day:1,note:'En la cafetería de la esquina'},{id:2,user_id:B,title:'Nuestro aniversario',month:new Date(now+10*864e5).getUTCMonth()+1,day:new Date(now+10*864e5).getUTCDate()},{id:3,user_id:A,title:'Día de playa',month:2,day:29}]:[], tradition_done: params.get('k')?[{id:1,tradition_id:2,user_id:A,year:+td.slice(0,4)-1},{id:2,tradition_id:2,user_id:B,year:+td.slice(0,4)-2},{id:3,tradition_id:1,user_id:A,year:+td.slice(0,4)}]:[],
    goals: params.get('k')?[{id:1,user_id:A,title:'Viaje a Oaxaca',target:'12000.00'},{id:2,user_id:B,title:'Fondo de emergencia',target:'30000.00'}]:[],
    goal_adds: params.get('k')?[{id:1,goal_id:1,user_id:A,amount:'2500.00'},{id:2,goal_id:1,user_id:B,amount:'4000.00'},{id:3,goal_id:2,user_id:B,amount:'31000.00'}]:[],
    voices: params.get('k')?[{id:1,user_id:B,path:'c1/b-1.m4a',secs:14,created_at:iso(25)},{id:2,user_id:A,path:'c1/a-1.m4a',secs:6,created_at:iso(300)}]:[],
    likes:[{id:1,user_id:B,text:'Cómo te ríes cuando algo te da mucha risa'},{id:2,user_id:A,text:'Su manera de cuidar a todos'}],
  };
  if (params.get('p')) T.members=T.members.slice(0,1); // p=1: pareja sola (solo yo en members)
  if (mode==='nota') T.letters.push({id:20,user_id:B,to_user:A,kind:'nota',body:'Eres lo mejor que me ha pasado. Que tengas un día bonito 🌷',open_at:null,opened_at:iso(0),created_at:iso(1)});
  if (mode==='empty') for (const k of ['expenses','photos','moments','letters','sealed','answers','plans','wishes','wish_bought','likes']) T[k]=[];
  const colors=['#f6a','#7af','#fc6','#6d9','#c8f','#f86','#5cd','#e7a','#aaa'];
  const img = i => 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[i%9]}"/><stop offset="1" stop-color="#335"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/><circle cx="850" cy="300" r="140" fill="#fff8"/></svg>`);
  const NEWT=new Set(['cycle_logs','cycle_predictions','manuals','checkins','thanks','quiz_q','quiz_a','quiz_guess','choices','goals','goal_adds','voices','vouchers','walks','comfort_items','recipes','recipe_cooks','songs','todo_places','routine_items','routine_checks','traditions','tradition_done']);
  window.__writes=[]; const w=(k,row)=>{ const r=Object.assign({id:Date.now()},row); window.__writes.push([k,window.__t,r]); const o={select(){return o},single(){return Promise.resolve({data:r,error:null})},then(f,g){return Promise.resolve({data:[r],error:null}).then(f,g)}}; return o; };
  const q = (table) => { let rows=(T[table]||[]).slice(); const api={select(c){api._c=c;return api},eq(c,v){rows=rows.filter(r=>r[c]===undefined||r[c]===v||c==='week');return api},gte(){return api},is(c,v){rows=rows.filter(r=>v===null?r[c]==null:r[c]===v);return api},not(){return api},in(){return api},order(){return api},limit(){return api},neq(){return api},
    single(){return Promise.resolve({data:rows[0]||null})},maybeSingle(){if(netDown())return Promise.resolve(netErr);return Promise.resolve({data:table==='members'?T.members.find(m=>m.user_id===A)||null:rows[0]||null})},
    then(r){if(netDown())return Promise.resolve(netErr).then(r);return Promise.resolve(params.get('e')&&(NEWT.has(table)||(table==='moods'||table==='members')&&api._c&&api._c!=='*')?{data:null,error:{message:'relation does not exist'}}:{data:rows}).then(r)},upsert(row){return w('upsert',row)},insert(row){return w('insert',row)},update(){return api},delete(){return api}}; return api; };
  window.supabase={createClient(){return {
    auth:{getSession:()=>Promise.resolve({data:{session:{user:{id:A}}}}),onAuthStateChange(){},signOut(){}},
    from:t=>{window.__t=t;return q(t)}, rpc:(n)=>{if(n==='streak'&&window.__stFail)return Promise.resolve({data:null,error:{message:'boom'}});if(netDown())return Promise.resolve(netErr);return Promise.resolve({data:n==='streak'?5:n==='sealed_letters'?T.sealed:n==='partner_cycle_today'&&params.get('cy')==='her'?[{day:td,flow:null,pain:2,moods:['cansada'],symptoms:['hinchazon'],help:['abrazo','antojo'],note:null}]:null})},
    storage:{from:()=>({upload:(p)=>{window.__uploads.push(p);if(p.endsWith('_t.jpg')&&window.__tf>0){window.__tf--;return Promise.resolve({data:null,error:{message:'thumb failed'}})}return Promise.resolve({data:{path:p},error:null})},remove:()=>Promise.resolve({error:null}),createSignedUrls:(ps)=>Promise.resolve({data:ps.map(p=>p.includes('_t')?{path:p,error:'not found'}:{path:p,signedUrl:img(+p.match(/\d+/g).pop())})})})},
    realtime:{setAuth(){}},channel(){window.__subs++;const c={on(_e,_o,h){if(h)window.__rt.push(h);return c},subscribe(cb){if(cb)setTimeout(()=>cb(window.__rtFail?'CHANNEL_ERROR':'SUBSCRIBED'),0);return c}};return c},removeChannel(){},
    functions:{invoke:(_n,o)=>{if(o&&o.body)window.__notify.push(o.body.body);return Promise.resolve({data:{}})}}
  }}};
})();
