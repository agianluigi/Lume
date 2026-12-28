// PATTERN_HELP_START
function lumePatternHelp(p){
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const lessons={
 'Doji':['Il prezzo finisce quasi dove era partito. Sul grafico il rettangolo della candela è piccolissimo: durante il periodo il prezzo può comunque essersi mosso molto.','Compratori e venditori non hanno prodotto uno spostamento netto importante. Questo, da solo, non dice chi vincerà nel periodo successivo.'],
 'Spinning top':['Vedi un piccolo rettangolo con una linea sopra e una sotto. Il prezzo è salito e sceso, ma alla fine ha chiuso vicino a dove aveva aperto.','È come una partita finita quasi in pareggio: ci sono stati movimenti, ma nessuna direzione ha prevalso nettamente fra apertura e chiusura. Non significa che ci siano pochi scambi.'],
 'Hammer':['Dopo una discesa compare una candela con una lunga coda sotto e un corpo piccolo vicino alla parte alta. Durante quel periodo il prezzo è sceso, poi ha recuperato buona parte della caduta.','Il recupero può indicare che la pressione di vendita sta incontrando acquisti. È un tentativo di ripresa, non la prova che la discesa sia finita.'],
 'Hanging man':['Ha la stessa forma del martello: corpo piccolo in alto e lunga coda sotto. Qui però arriva dopo una salita.','La discesa avvenuta durante la candela può essere un primo segnale di fragilità del rialzo. Poiché il prezzo ha recuperato, serve una conferma successiva prima di considerarlo ribassista.'],
 'Inverted hammer':['Dopo una discesa compare un corpo piccolo in basso e una lunga coda sopra: il prezzo ha tentato di salire, ma non ha mantenuto gran parte del rialzo.','Potrebbe essere un primo tentativo di recupero. La coda superiore mostra anche che il tentativo è stato respinto: senza una conferma non basta per parlare di ripartenza.'],
 'Shooting star':['Dopo una salita compare una lunga coda sopra un corpo piccolo: il prezzo ha raggiunto valori più alti, poi è tornato indietro prima della chiusura.','Il rialzo ha incontrato vendite. Può segnalare debolezza, ma il prezzo potrebbe riprendere a salire: una singola candela non decide il futuro.'],
 'Engulfing rialzista':['Dopo una discesa, una candela in rialzo ha un corpo più grande che copre completamente il corpo della candela in ribasso precedente. Confrontiamo i rettangoli, non necessariamente le code.','Gli acquisti hanno recuperato il movimento fra apertura e chiusura della candela precedente. È un possibile cambio di pressione, da confermare oltre il massimo della figura.'],
 'Engulfing ribassista':['Dopo una salita, una candela in ribasso ha un corpo più grande che copre completamente il corpo della candela in rialzo precedente. Le code non devono per forza essere inglobate.','Le vendite hanno cancellato il movimento fra apertura e chiusura precedente. È un possibile indebolimento, non una certezza di caduta.'],
 'Morning star':['Leggi tre candele in ordine: una forte discesa, una candela dal corpo piccolo, poi un recupero che supera la metà del primo corpo.','La sequenza suggerisce che la discesa abbia perso forza e che siano comparsi acquisti. Nelle crypto LUME usa una variante senza richiedere salti fra le aperture, perché il mercato è continuo.'],
 'Evening star':['Leggi tre candele: una forte salita, una candela dal corpo piccolo, poi una discesa che scende sotto la metà del primo corpo.','Il rialzo sembra perdere forza e le vendite diventano più visibili. LUME usa una variante senza salti obbligatori fra le aperture, adatta al mercato continuo delle crypto.'],
 'Marubozu rialzista':['Il rettangolo verde occupa quasi tutta la candela; le code sono molto corte. Il prezzo ha aperto vicino al minimo e chiuso vicino al massimo del periodo.','Descrive un periodo concluso con un forte rialzo. Non dimostra che il prossimo periodo sarà verde: dopo un movimento forte può arrivare un ritracciamento.'],
 'Marubozu ribassista':['Il rettangolo rosso occupa quasi tutta la candela; le code sono molto corte. Il prezzo ha aperto vicino al massimo e chiuso vicino al minimo.','Descrive un periodo concluso con una forte discesa. Non dimostra che la prossima candela scenderà: può esserci un rimbalzo.'],
 'Doppio massimo':['Il grafico sale due volte vicino allo stesso livello, con una discesa in mezzo: una forma simile alla lettera M. Il punto più basso fra le due cime è il livello da osservare.','Due tentativi di salire possono aver incontrato una zona difficile da superare. La figura diventa ribassista per LUME solo con la chiusura sotto il livello centrale; prima è un candidato.'],
 'Doppio minimo':['Il grafico scende due volte vicino allo stesso livello, con un rialzo in mezzo: una forma simile alla lettera W. Il punto più alto fra i due fondi è il livello da osservare.','La zona dei due minimi potrebbe aver attirato acquisti. LUME cerca una chiusura sopra il livello centrale per confermare; due minimi da soli non bastano.'],
 'Breakout rialzista':['Una candela chiude sopra tutti i massimi delle venti candele precedenti. Non basta che il prezzo superi il livello per un istante: guardiamo la chiusura.','Il prezzo è uscito verso l’alto dalla zona recente. Potrebbe proseguire oppure rientrare subito: in quel caso si parla di falsa rottura.'],
 'Breakout ribassista':['Una candela chiude sotto tutti i minimi delle venti candele precedenti. Un passaggio momentaneo sotto il livello non basta.','Il prezzo è uscito verso il basso dalla zona recente. Può continuare a scendere o rientrare: la rottura può fallire.']
 };
 const lesson=lessons[p.name]??['Il programma ha riconosciuto una forma nei prezzi già osservati.','La forma è un indizio da verificare, non una previsione certa.'];
 const fmt=x=>Number.isFinite(x)?Number(x).toLocaleString('it-IT',{maximumFractionDigits:8}):null;
 const neutral=p.direction==='neutral';
 let state=neutral?'È neutrale: non aggiunge punti né a COMPRA né a VENDI.':p.status==='invalidated'?'L’ipotesi è stata smentita: il prezzo ha toccato il livello che la rende non valida. Non aggiunge punti al segnale.':p.active?'È confermato e recente: viene considerato nella famiglia dei pattern. Più figure uguali non moltiplicano il peso; figure opposte possono annullarsi. Da solo non decide un acquisto o una vendita.':p.status==='confirmed'?'Era confermato, ma è troppo vecchio per contribuire al voto attuale. Rimane visibile come storia.':'È un candidato: la forma esiste, ma manca ancora la conferma. Per ora non aggiunge punti al segnale.';
 const trigger=fmt(p.trigger),invalid=fmt(p.invalidation);
 const levels=neutral?'Per questa figura non c’è un livello che faccia scattare un voto direzionale. Occorrono altri segnali.':(trigger?'Il livello di conferma è '+trigger+': LUME richiede una chiusura '+(p.direction==='bullish'?'sopra':'sotto')+' questo prezzo. ':'')+(invalid?'Il livello che smentisce l’ipotesi è '+invalid+': se il prezzo lo raggiunge '+(p.direction==='bullish'?'scendendo':'salendo')+', il pattern viene invalidato. ':'')+'I livelli sono nella valuta della coppia mostrata. Non sono prezzi garantiti né ordini di stop inseriti sull’exchange.';
 const example=p.name==='Spinning top'?'Esempio inventato, in euro: apertura 100, chiusura 102, minimo 96, massimo 106. Il corpo misura 2; l’intera altezza misura 10; le due code misurano 4 ciascuna. Il corpo è il 20% dell’altezza totale: piccolo, con due code più lunghe. Ecco perché la regola riconosce questa figura.':p.name==='Doji'?'Esempio inventato: apertura 100, chiusura 100,50, minimo 95 e massimo 105. Corpo 0,50 su altezza 10: soltanto il 5%. Il prezzo ha oscillato, ma è finito vicino al punto di partenza.':null;
 return '<div class="pattern-lesson"><h4>1. Cosa stai guardando</h4><p>'+escape(lesson[0])+'</p><h4>2. Cosa potrebbe significare</h4><p>'+escape(lesson[1])+'</p>'+(example?'<p class="pattern-example"><b>Facciamo un esempio.</b> '+escape(example)+'</p>':'')+'<h4>3. Cosa sta facendo LUME con questo segnale</h4><p>'+escape(state)+'</p><p>'+escape(levels)+'</p><h4>4. Cosa non possiamo concludere</h4><p>Questa forma descrive prezzi passati. Non dice con certezza cosa accadrà nella prossima ora o nei prossimi giorni. Un movimento breve, pochi scambi o una notizia possono cambiare il quadro; il quadrante confronta anche gli altri segnali.</p><details><summary>Le parole del grafico, spiegate</summary><p>Una candela riassume un periodo: per esempio 1 ora oppure 4 ore. Apertura e chiusura sono il prezzo all’inizio e alla fine. Il <b>corpo</b> è il rettangolo fra questi due prezzi. Le <b>ombre</b>, o code, sono le linee fino al prezzo massimo e minimo raggiunti. Il <b>range</b> è la distanza fra massimo e minimo, cioè l’intera altezza della candela. Una <b>chiusura</b> è un prezzo osservato quando il periodo è terminato, non mentre la candela cambia ancora.</p></details><details><summary>La regola numerica usata dal programma</summary><p>'+escape(p.rule)+'</p><p>Queste soglie servono a riconoscere sempre la stessa forma. Non rappresentano la probabilità che il prezzo salga o scenda. Nei doppi massimi/minimi, un pivot è una cima o un fondo riconoscibile dopo due candele successive; neckline significa il livello centrale fra le due cime o i due fondi.</p></details></div>';
}
// PATTERN_HELP_END
(() => {
'use strict';
const $=s=>document.querySelector(s);
const names={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',BNB:'BNB',DOGE:'Dogecoin'};
const coins={BTC:['₿','#f6b75e'],ETH:['♦','#a8b9f5'],SOL:['≋','#9ce4d0'],BNB:['◇','#eac85c'],DOGE:['Ð','#cfc291']};
const money=(x,d=2)=>x==null?'—':new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',minimumFractionDigits:d,maximumFractionDigits:d}).format(x);
const price=x=>money(x,x!=null&&x<1?5:2);
const pct=(x,d=2)=>x==null||!Number.isFinite(x)?'—':`${x>0?'+':''}${(x*100).toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d})}%`;
const number=(x,d=2)=>x==null||!Number.isFinite(Number(x))?'—':Number(x).toLocaleString('it-IT',{maximumFractionDigits:d});
const time=x=>x?new Date(x).toLocaleTimeString('it-IT',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
const date=x=>new Date(x).toLocaleDateString('it-IT',{timeZone:'Europe/Rome',day:'2-digit',month:'short'});
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=x=>Math.max(0,Math.min(100,x));
let state=null,asset='BTC',range='72',chartType='price',filter='all',points=[],pendingAction=null,fetching=false,networkOK=false,chartPlot=null;
function selected(){return state?.assets.find(a=>a.asset===asset);}
function isRunning(){return state?.runtime?.status==='running'&&Date.now()-Date.parse(state.runtime.heartbeat)<90000&&!state.stopRequested;}
function change24(a){if(!a)return null;const old=a.candles.filter(c=>c.ts+a.barMs<=a.ts-86400000).at(-1);return old&&Number(old.close)>0?a.bid/Number(old.close)-1:null;}
function spark(values,color){if(values.length<2)return '';const min=Math.min(...values),max=Math.max(...values),span=max-min||1;return `<svg class="spark" viewBox="0 0 70 30" aria-hidden="true"><path d="${values.map((v,i)=>`${i?'L':'M'}${i*70/(values.length-1)},${27-(v-min)/span*24}`).join(' ')}" fill="none" stroke="${color}" stroke-width="1.4"/></svg>`;}
function setText(id,text){$(id).textContent=text;}
function render(){
  if(!state)return;
  const p=state.portfolio,eq=state.last?.equity,initial=p?.initial,exposure=eq!=null&&p?Math.max(0,eq-p.cash):null,pnl=eq!=null&&initial!=null?eq-initial:null;
  let status=!state.available?'Nessun dato':state.halted?'Blocco di rischio':!isRunning()?'Bot fermo':state.paused?'Acquisti in pausa':state.health?.ok===false?'Verifica richiesta':'Bot attivo';
  if(state.executionPolicy==='assisted'&&isRunning()&&state.health?.ok!==false)status='Analisi assistita';
  const b=$('#bot-status');b.textContent=status;b.className='pill '+(state.halted||state.paused?'warn':!isRunning()?'off':'');
  setText('#last-update','Ultimo ciclo · '+time(state.last?.at));
  setText('#equity',money(eq));setText('#equity-sub',initial!=null?'Capitale iniziale '+money(initial):'Nessun portafoglio registrato');
  setText('#pnl',pnl==null?'—':`${pnl>0?'+':''}${money(pnl)}`);$('#pnl').className=pnl>=0?'positive':'negative';
  setText('#pnl-sub',p?'Realizzato '+money(p.realized)+' · fee '+money(p.fees):'In attesa del primo ciclo');
  setText('#cash',money(p?.cash));setText('#cash-sub','Registro del bot, non saldo OKX. Saldi reali nella postazione assistita.');
  $('#cash-bar').style.width=eq>0?clamp(p.cash/eq*100)+'%':'0%';
  setText('#exposure',money(exposure));const maxTotal=state.settings.budget*state.settings.maxTotalBps/10000;
  setText('#exposure-sub','Limite complessivo '+money(maxTotal));$('#exposure-bar').style.width=clamp(exposure/maxTotal*100)+'%';
  const alerts=[];
  const healthLabels={checkpoint_pending:'Riconciliazione in corso: portafoglio dell ultimo ciclo completo.',archive_corrupt:'Archivio con una voce danneggiata: dati da verificare.',worker_stale:'Il bot non comunica: controllare il processo. Le protezioni locali non sono garantite.',cycle_failed:'Ultimo ciclo fallito: il processo acceso non garantisce operativita.',reconciliation_required:'Riconciliazione ordini necessaria.',stop_unconfirmed:'Stop exchange non confermato: ordini sospesi.',market_stale:'Quotazioni non aggiornate.'};
  alerts.push(...(state.health?.issues??[]).map(x=>healthLabels[x]??'Stato da verificare'));if(state.halted)alerts.push('Limite di perdita raggiunto: nuovi acquisti bloccati. La dashboard non rimuove questo blocco.');
  if(state.stopRequested)alerts.push('Arresto completo richiesto. Il bot non liquida automaticamente le posizioni.');
  if(state.snapshotAt&&Date.now()-Date.parse(state.snapshotAt)>120000)alerts.push('I dati di mercato sono vecchi: lo snapshot risale alle '+time(state.snapshotAt)+'.');
  if(!state.available)alerts.push('Questo ambiente non ha ancora un archivio di dati. Nessun valore è stato simulato nella dashboard.');
  if(state.last?.status==='reconciliation_required')alerts.push('Un esito d’ordine deve essere riconciliato: nuovi invii sospesi.');
  alerts.push(...(state.warnings??[]));$('#alert').hidden=!alerts.length;$('#alert').textContent=alerts.join(' ');
  $('#watchlist').innerHTML=Object.entries(names).map(([symbol,name])=>{
    const a=state.assets.find(x=>x.asset===symbol),change=change24(a),[icon,color]=coins[symbol];
    return `<button class="asset-card ${asset===symbol?'selected':''}" data-asset="${symbol}" aria-pressed="${asset===symbol}" aria-label="Mostra ${name}"><span class="asset-top"><span class="coin" style="--coin:${color}">${icon}</span>${symbol}<small>EUR</small></span><strong class="asset-price">${price(a?.bid)}</strong><span class="asset-change ${change>=0?'positive':'negative'}">${pct(change)} <span style="color:#71849e">24h</span></span>${spark((a?.candles??[]).slice(-24).map(c=>Number(c.close)),change>=0?'#64e7bd':'#d59099')}</button>`;
  }).join('');
  renderChart();renderDecision();renderIndicators();renderPatterns();renderAI();renderRisk(exposure,pnl);renderHuman();renderPositions();renderActivity();
  setText('#footer-time','Sincronizzato '+time(state.serverTime)+' · Roma');
}
function renderChart(){
  const a=selected(),equity=chartType==='equity';
  $('#chart-title').innerHTML=equity?'Patrimonio del bot <span>EUR</span>':`${e(names[asset])} <span>${asset} / EUR</span>`;
  setText('#chart-price',equity?money(state.last?.equity):price(a?.bid));
  const c=equity&&state.portfolio?state.last?.equity/state.portfolio.initial-1:change24(a);
  $('#chart-change').textContent=pct(c)+(equity?' dall’avvio':' nelle 24h');$('#chart-change').className=c>=0?'positive':'negative';
  setText('#chart-legend',equity?'Patrimonio registrato':a?.barMs===86400000?'Chiusure giornaliere UTC':a?.barMs===14400000?'Chiusure ogni 4 ore':'Chiusure orarie');
  setText('#chart-note',equity?'Solo cicli realmente registrati':'Fonte: OKX · prezzi in EUR');
  const all=equity?(state.equityHistory??[]):(a?.candles??[]).map(c=>({t:c.ts+a.barMs,v:Number(c.close),o:Number(c.open),h:Number(c.high),l:Number(c.low)}));
  const end=all.at(-1)?.t??Date.now();points=all.filter(x=>range==='all'||x.t>=end-Number(range)*3600000);
  const svg=$('#main-chart');$('#chart-empty').hidden=points.length>0;
  if(!points.length){svg.innerHTML='';chartPlot=null;return;}
  const W=850,H=270,left=20,right=85,top=18,bottom=38;
  let lo=Math.min(...points.map(p=>equity?p.v:p.l)),hi=Math.max(...points.map(p=>equity?p.v:p.h));
  const padding=(hi-lo)*.16||Math.max(hi*.002,.05);lo-=padding;hi+=padding;
  const minT=points[0].t,maxT=points.at(-1).t;
  const x=t=>left+(t-minT)/(maxT-minT||1)*(W-left-right),y=v=>top+(hi-v)/(hi-lo)*(H-top-bottom);
  const path=points.map((p,i)=>`${i?'L':'M'}${x(p.t).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ');
  const axis=Array.from({length:5},(_,i)=>{const v=lo+(hi-lo)*i/4,yy=y(v);return `<line x1="${left}" x2="${W-right}" y1="${yy}" y2="${yy}" stroke="#293649" stroke-width=".7" stroke-dasharray="3 6"/><text x="${W-right+16}" y="${yy+4}" fill="#6f83a0" font-family="Segoe UI,sans-serif" font-size="10">${e(number(v,v<1?5:v<10?3:2))}</text>`;}).join('');
  const timeAxis=[...new Set([0,Math.floor((points.length-1)/3),Math.floor(2*(points.length-1)/3),points.length-1])].map(i=>{const p=points[i];return `<text x="${x(p.t)}" y="${H-9}" fill="#6c809c" font-family="Segoe UI,sans-serif" font-size="10" text-anchor="${i===0?'start':i===points.length-1?'end':'middle'}">${e(date(p.t)+' · '+time(p.t).slice(0,5))}</text>`;}).join('');
  const last=points.at(-1);svg.innerHTML=`<defs><linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#66dcb4" stop-opacity=".18"/><stop offset="100%" stop-color="#66dcb4" stop-opacity="0"/></linearGradient></defs>${axis}<path d="${path} L${x(last.t)},${H-bottom} L${x(points[0].t)},${H-bottom} Z" fill="url(#area-fill)"/><path d="${path}" fill="none" stroke="#6be6bc" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(last.t)}" cy="${y(last.v)}" r="3" fill="#a3ffdc"/><line id="crosshair" x1="0" x2="0" y1="${top}" y2="${H-bottom}" stroke="#84b4a5" stroke-dasharray="3 4" visibility="hidden"/>${timeAxis}`;
  if(!equity&&points.every(p=>Number.isFinite(p.o))){
    const width=Math.max(2,Math.min(9,(W-left-right)/points.length*.65));
    svg.innerHTML+=points.map(p=>{const color=p.v>=p.o?'#64e7bd':'#ed8495';return `<line x1="${x(p.t)}" x2="${x(p.t)}" y1="${y(p.h)}" y2="${y(p.l)}" stroke="${color}"/><rect x="${x(p.t)-width/2}" y="${Math.min(y(p.o),y(p.v))}" width="${width}" height="${Math.max(1,Math.abs(y(p.o)-y(p.v)))}" fill="${color}"/>`;}).join('');
    const patterns=state.decisionSnapshot?.assets?.find(d=>d.instId===a.instId)?.scan?.found??[];
    const highlighted=patterns.find(p=>p.active&&p.knownAt>=minT);
    if(highlighted){for(const [value,label,color] of [[highlighted.trigger,'Conferma','#e8c97c'],[highlighted.invalidation,'Invalidazione','#ed8495']])if(value!=null&&value>=lo&&value<=hi)svg.innerHTML+=`<line x1="${left}" x2="${W-right}" y1="${y(value)}" y2="${y(value)}" stroke="${color}" stroke-dasharray="4 5"/><text x="${left+4}" y="${y(value)-4}" fill="${color}" font-size="10">${e(highlighted.name+' · '+label)}</text>`;}
    setText('#chart-legend','Candele OHLC chiuse · '+(a.barMs===86400000?'1 giorno':a.barMs===14400000?'4 ore':'1 ora'));
  }
  chartPlot={x,minT,maxT,left,width:W-left-right,W};
}
function renderDecision(){
  const a=selected(),last=state.last;
  setText('#signal-asset',asset);
  let title='In osservazione',desc='Nessun ordine registrato nell’ultimo ciclo. Aspettare fa parte del metodo.';
  if(!last){title='In attesa del primo ciclo';desc='Il registro non contiene ancora una decisione per questo ambiente.';}
  else if(!isRunning()){title='Bot fermo';desc='I dati mostrano l’ultimo ciclo registrato. Non sono in corso nuove valutazioni.';}
  else if(state.halted){title='Rischio in primo piano';desc='Nuovi ingressi bloccati dal limite di perdita. Le uscite vengono ancora valutate.';}
  else if(state.paused){title='Acquisti in pausa';desc='Il tuo intervento sospende i nuovi acquisti. Il bot continua a valutare le uscite.';}
  else if(last.status==='reconciliation_required'){title='Verifica di un ordine';desc='Un esito non è certo. Il bot riconcilia il registro prima di inviare altri ordini.';}
  else if(last.ordersCount>0){title='Ordine registrato';desc='Controlla lo stato nel registro: accettazione e riempimento sono passaggi distinti.';}
  else if(last.messages?.length){desc=last.messages.slice(0,2).join(' ');}
  setText('#decision-title',title);setText('#decision-description',desc);
  const evaluation=state.decisionSnapshot?.assets?.find(d=>d.instId===a?.instId);
  if(evaluation){$('#signal-checks').innerHTML=`<strong>${e(evaluation.reason)}</strong><p>Valutazione registrata alle ${time(evaluation.at)}. ${evaluation.ready?'Dati validi':'Nessun voto utilizzabile'}</p>`;return;}
  const v=a?.candles?.map(c=>Number(c.close))??[];
  if(v.length<50){$('#signal-checks').innerHTML='<div class="empty">Servono almeno 50 barre complete.</div>';return;}
  const mean=n=>v.slice(-n).reduce((s,x)=>s+x,0)/n,ma20=mean(20),ma50=mean(50),close=v.at(-1),spread=(a.ask/a.bid-1)*10000;
  const checks=[['Prezzo sopra la media 20',close>ma20,price(ma20)],['Media 20 sopra media 50',ma20>ma50,price(ma50)],['Momentum su 4 barre',close>v.at(-5),pct(close/v.at(-5)-1)],['Spread entro il limite',spread<=state.settings.maxSpreadBps,number(spread,1)+' bps']];
  $('#signal-checks').innerHTML=checks.map(([label,ok,value])=>`<div class="signal-row ${ok?'':'fail'}"><span class="signal-label"><i>${ok?'✓':'−'}</i>${label}</span><span class="signal-value">${value}</span></div>`).join('');
}
function metricValue(a){if(!a||a.status!=='calculated')return '—';if(typeof a.value==='object')return 'Calcolato';if(typeof a.value==='boolean')return a.value?'Sì':'No';if([2,3,5,6,10].includes(a.id))return pct(a.value);if(a.id===12)return number(a.value,1)+' bps';return number(a.value,2)+(a.id===7||a.id===9?'×':'');}
function explainMetric(id){return ({1:'Le medie smussano gli alti e bassi per leggere la direzione sul periodo selezionato.',2:'Misura quanto è cambiato il prezzo in quattro candele.',3:'Indica se questa crypto sta facendo meglio o peggio di Bitcoin.',4:'Controlla se il prezzo supera un massimo recente.',5:'Misura quanto oscillano i rendimenti: alto significa movimenti più irregolari, non per forza rialzo.',6:'Misura l’ampiezza tipica delle candele rispetto al prezzo.',7:'Confronta oscillazioni recenti e precedenti: sotto 1 il mercato si sta restringendo.',8:'Misura quanto i movimenti assomigliano a quelli di Bitcoin; non indica la direzione futura.',9:'Confronta il volume recente con il solito: 2 significa circa il doppio. Non distingue compratori da venditori.',10:'Distanza da un prezzo medio che dà più importanza alle barre con maggiori scambi.',11:'Confronta gli acquisti e le vendite che consumano subito gli ordini disponibili.',12:'Differenza tra prezzo di acquisto e vendita: 100 punti base equivalgono all’1%. È un costo.',13:'Quantità disponibili nel book vicino al prezzo: poca profondità può peggiorare l’eseguito.',14:'Differenza stimata fra prezzo atteso e prezzo effettivamente ottenibile.',15:'Pagamento periodico dei contratti perpetui; non è una commissione del nostro conto spot.',16:'Quantità di contratti derivati ancora aperti.',17:'Quanto velocemente crescono le citazioni sui social.',18:'Quante persone diverse scrivono, per distinguere interesse diffuso da ripetizioni.',19:'Tono positivo o negativo dei post originali.',20:'Quanto la conversazione dipende da pochi autori.',21:'Contesto della riduzione periodica dell’emissione di Bitcoin.',22:'Contesto del mercato Bitcoin su periodi lunghi.',23:'Utilizzo della rete Solana.',24:'Eventi che riguardano Binance e BNB Chain.',25:'Riferimenti diretti o allusivi di Musk a DOGE: fonte non ancora collegata.'})[id]??'';}
function renderIndicators(){
  const key=state.mode+asset+state.snapshotAt+evaluation()?.profile.version;
  if(renderIndicators.key===key)return;renderIndicators.key=key;
  const a=selected(),list=a?.analyses??[];setText('#indicator-asset',asset);
  const cards=[{id:2,name:'Momentum',sub:'Variazione su 4 barre',scale:5},{id:5,name:'Volatilità',sub:'Dispersione per barra',scale:3},{id:6,name:'ATR / prezzo',sub:'Ampiezza media del movimento',scale:5},{id:9,name:'Volume relativo',sub:'Ultima barra / media precedente',scale:3},{id:8,name:'Correlazione BTC',sub:'20 barre sincronizzate',scale:1},{id:12,name:'Spread',sub:'Costo fra acquisto e vendita',scale:state.settings.maxSpreadBps||50}];
  $('#indicator-cards').innerHTML=cards.map(c=>{const m=list.find(x=>x.id===c.id),available=m?.status==='calculated',v=available?Number(m.value):null;const width=v==null?0:clamp(Math.abs(v)*([2,5,6].includes(c.id)?100:1)/c.scale*100);return `<article class="indicator-card" title="${e(m?.note??'Dati non disponibili')}"><div class="indicator-name">${c.name}<details><summary aria-label="Spiega ${c.name}">?</summary><p>${e(explainMetric(c.id))} ${e(m?.note??'Dati insufficienti')}. ${e(metricRole(c.id))}</p></details></div><div class="indicator-value ${c.id===2?(v>=0?'positive':'negative'):''}">${metricValue(m)}</div><div class="indicator-sub">${available?c.sub:asset==='BTC'&&c.id===8?'Non confrontato con sé stesso':'Non disponibile'}</div><small>${e(metricRole(c.id))}</small><div class="indicator-track"><i style="width:${width}%"></i></div></article>`;}).join('');
  const available=list.filter(x=>x.status==='calculated').length;setText('#coverage-count',available+' / 25');$('#coverage-dots').innerHTML=Array.from({length:25},(_,i)=>`<i class="${list[i]?.status==='calculated'?'on':''}" title="${e(list[i]?.name??'Non disponibile')}"></i>`).join('');
  $('#indicator-table').innerHTML=list.length?list.map(m=>`<div class="indicator-table-row"><span>${String(m.id).padStart(2,'0')}</span><span>${e(m.name)}<details><summary aria-label="Spiega ${e(m.name)}">?</summary><p>${e(explainMetric(m.id))}</p></details></span><span class="${m.status==='calculated'?'positive':'unavailable'}">${m.status==='calculated'?e(metricValue(m)):'Non attivo'}</span><small>${e(m.note)}<br>${e(metricRole(m.id))}</small></div>`).join(''):'<div class="empty">Nessuna analisi registrata per questo ambiente.</div>';
}
function renderRisk(exposure,pnl){
  const s=state.settings,max=s.budget*s.maxTotalBps/10000,loss=pnl==null?null:Math.max(0,-pnl);
  const meters=[['Capitale investito',exposure,max,false],['Perdita dal capitale iniziale',loss,s.maxLossEUR,true]];
  $('#risk-meters').innerHTML=meters.map(([label,value,total,loss])=>`<div class="risk-meter"><div class="meter-label"><span>${label}</span><b>${money(value)} <span style="color:#6e839f">/ ${money(total)}</span></b></div><div class="meter-track ${loss?'loss':''}"><i style="width:${clamp((value??0)/total*100)}%"></i></div></div>`).join('');
  $('#risk-facts').innerHTML=[['Per acquisto',money(s.orderEUR)],['Massimo per crypto',money(s.budget*s.maxAssetBps/10000)],['Ingressi al giorno',s.maxBuysPerDay??'—'],['Commissione stimata',number((s.feeBps??0)/100,2)+'%']].map(([a,b])=>`<div><small>${a}</small><strong>${b}</strong></div>`).join('');
}
function renderHuman(){
  const running=isRunning(),paused=state.paused||state.halted;
  $('#pause').hidden=paused;$('#resume').hidden=!paused;
  if(state.executionPolicy==='assisted'){$('#pause').hidden=true;$('#resume').hidden=true;}
  $('#pause').disabled=!state.available||!running||!networkOK;
  $('#resume').disabled=!running||state.halted||!networkOK||state.executionPolicy==='assisted';
  $('#stop').disabled=!running||!networkOK;
  const style=state.requestedStyle??state.effectiveStyle??state.last?.style??'daily';
  for(const s of ['daily','selective']){$('#'+s).classList.toggle('selected',s===style);$('#'+s).disabled=!state.available||!networkOK;}
  const pending=state.requestedStyle&&state.requestedStyle!==state.effectiveStyle;
  setText('#human-state',state.executionPolicy==='assisted'&&running?(pending?'Cambio richiesto: attendo candele '+(style==='daily'?'1H + 4H / 15m':'4H'):'Analisi assistita · '+(style==='daily'?'Daily · 1H + 4H / 15m':'Long term · 4H')+' · ordini spot solo con tua conferma nel ticket'):!state.available?'Nessun ambiente inizializzato.':state.halted?'● Blocco di rischio attivo: non aggirabile da qui.':!running?'○ Bot fermo. Per ripartire serve un riavvio del processo.':pending?'◷ Cambio di ritmo in attesa del prossimo ciclo.':state.paused?'Ⅱ Nuovi acquisti sospesi. Uscite ancora attive.':'● Operatività attiva · '+(style==='daily'?'Daily':'Long term'));
}
async function changeStyle(style){
 if(!state||!networkOK)return;
 try{const r=await fetch('/api/control?mode='+state.mode,{method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':state.controlToken},body:JSON.stringify({action:'style',style})});const v=await r.json();if(!r.ok)throw new Error(v.error);toast('Analisi '+(style==='daily'?'Daily':'Long term')+' richiesta.');await load();document.dispatchEvent(new CustomEvent('orbit-style',{detail:style}));}catch(e){toast(e.message,true);}
}
function renderPositions(){
  const positions=state.portfolio?.positions??[];setText('#position-count',String(positions.length));
  $('#positions').innerHTML=positions.length?positions.map(p=>{const a=state.assets.find(x=>x.instId===p.instId),value=a?Number(p.qty)*a.bid:null;return `<div class="position-row"><div><small>Strumento</small><strong>${e(p.instId)}</strong> · ${e(p.style==='daily'?'Daily':'Long term')}</div><div><small>Quantità del bot</small>${e(p.qty)}</div><div><small>Valore / costo</small>${money(value)} / ${money(Number(p.cost))}</div><div><small>Stop / obiettivo del piano</small>−${number(p.stopBps/100)}% / +${number(p.takeProfitBps/100)}%</div></div>`;}).join(''):`<div class="empty-positions"><span>◌</span><div><strong>${state.portfolio?'Il capitale è in attesa di un’occasione.':'Nessun portafoglio registrato.'}</strong><p>${state.portfolio?'Nessuna posizione aperta dal bot. Nessuna operazione forzata.':'I dati compariranno dopo il primo ciclo di questo ambiente.'}</p></div></div>`;
}
function renderActivity(){
  let rows=[];
  if(filter==='all')rows.push(...(state.runs??[]).map(r=>({t:Date.parse(r.at),title:r.ordersCount?`${r.ordersCount} proposta/ordine registrato`:'Ciclo completato · nessun ordine',message:r.messages?.join(' ')||'Nessuna anomalia registrata. Il bot mantiene il piano corrente.',tag:r.style==='daily'?'DAILY':'LONG TERM',symbol:r.ordersCount?'↗':'✓'})));
  if(filter!=='orders')rows.push(...(state.events??[]).filter(v=>filter!=='human'||v.kind==='human_control').map(v=>({t:Date.parse(v.at),title:v.kind==='human_control'?'Hai modificato l’operatività':v.kind==='missed_slot'?'Slot scaduto':v.kind==='error'?'Errore registrato':'Evento del sistema',message:v.message,tag:v.kind==='human_control'?'INTERVENTO UMANO':'SISTEMA',symbol:v.kind==='human_control'?'◎':'!',human:v.kind==='human_control'})));
  if(filter!=='human')rows.push(...(state.orders??[]).map(o=>({t:o.at??0,title:`${o.side==='buy'?'Acquisto':'Vendita'} ${o.instId} · ${o.status}`,message:`Quantità richiesta: ${o.qty}. ${o.filledQty?'Eseguita: '+o.filledQty+'. ':''}${o.reason??''}`,tag:'ORDINE',symbol:o.side==='buy'?'↗':'↘'})));
  rows.sort((a,b)=>b.t-a.t);
  $('#activity-list').innerHTML=rows.length?rows.slice(0,12).map(r=>`<article class="activity-row ${r.human?'human':''}"><div class="activity-time">${r.t?time(r.t).slice(0,5):'—'}<br><small>${r.t?date(r.t):''}</small></div><span class="activity-symbol">${r.symbol}</span><div class="activity-body"><strong>${e(r.title)}</strong><p>${e(r.message)}</p></div><span class="activity-tag">${r.tag}</span></article>`).join(''):'<div class="empty">Nessuna voce registrata in questa categoria.</div>';
}
function toast(message,error=false){const t=$('#toast');t.textContent=message;t.className=error?'error':'';t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,6500);}
async function load(){if(fetching)return;fetching=true;const mode=$('#mode').value;try{const response=await fetch('/api/state?mode='+mode,{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!response.ok)throw new Error('Dati locali non raggiungibili');const next=await response.json();if(mode!==$('#mode').value)return;state=next;networkOK=true;$('#connection').className='connection';$('#connection').innerHTML='<i></i> Dati locali · ogni 5 s';render();}catch{networkOK=false;$('#connection').className='connection error';$('#connection').innerHTML='<i></i> Connessione interrotta';if(state)renderHuman();$('#alert').hidden=false;$('#alert').textContent='Connessione alla dashboard interrotta. I valori mostrati potrebbero non essere aggiornati. I comandi sono disabilitati.';}finally{fetching=false;}}
function askAction(action,style){if(!state||!networkOK)return;pendingAction={action,style,mode:state.mode};
  const copy={pause:['Mettere in pausa gli acquisti?','Il bot non aprirà nuove posizioni. Continuerà a controllare le uscite e le protezioni delle posizioni già aperte.'],resume:['Riabilitare gli ingressi?','Il bot potrà inviare nuovi ordini secondo la strategia e i limiti configurati. Gli altri blocchi di rischio restano attivi.'],stop:['Arrestare completamente il bot?','Il processo si fermerà al termine del ciclo. Le posizioni NON vengono vendute. Gli stop gia confermati su OKX restano attivi; le uscite locali smettono di funzionare. Per sospendere solo gli acquisti, scegli invece la pausa.'],style:['Cambiare il ritmo operativo?',`Dal prossimo ciclo le nuove operazioni useranno la modalità ${style==='daily'?'Daily':'Long term'}. Le posizioni esistenti conserveranno il proprio piano. Non cambiano i limiti di rischio.`]};
  setText('#confirm-title',copy[action][0]);setText('#confirm-message',copy[action][1]+' Ambiente: '+$('#mode option:checked').textContent+'.');$('#confirm-action').className='button '+(action==='stop'?'button-danger':'button-primary');$('#confirm-dialog').showModal();}
$('#confirm-action').addEventListener('click',async()=>{if(!pendingAction)return;const action=pendingAction;$('#confirm-action').disabled=true;try{const response=await fetch('/api/control?mode='+action.mode,{method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':state.controlToken},body:JSON.stringify({action:action.action,style:action.style,profile:action.profile})});const result=await response.json();if(!response.ok)throw new Error(result.error??'Comando non riuscito');$('#confirm-dialog').close();toast(result.message);await load();}catch(error){toast(error.message,true);}finally{$('#confirm-action').disabled=false;pendingAction=null;}});
document.addEventListener('click',event=>{const target=event.target.closest('button');if(!target)return;if(target.dataset.asset){asset=target.dataset.asset;render();}if(target.dataset.range){range=target.dataset.range;$('#ranges').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b===target));renderChart();}if(target.dataset.chart){chartType=target.dataset.chart;$('#chart-type').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b===target));renderChart();}if(target.dataset.filter){filter=target.dataset.filter;$('#activity-filter').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b===target));renderActivity();}if(target.dataset.close)$('#'+target.dataset.close).close();if(target.dataset.action)askAction(target.dataset.action);if(target.dataset.style)changeStyle(target.dataset.style);});
$('#all-indicators').addEventListener('click',()=>$('#indicators-dialog').showModal());
$('#refresh').addEventListener('click',load);
$('#mode').addEventListener('change',()=>{state=null;networkOK=false;$('#pause').disabled=true;$('#resume').disabled=true;$('#stop').disabled=true;load();});
$('#main-chart').addEventListener('pointermove',event=>{if(!chartPlot||!points.length)return;const rect=event.currentTarget.getBoundingClientRect();const scaled=(event.clientX-rect.left)/rect.width*chartPlot.W;const fraction=Math.max(0,Math.min(1,(scaled-chartPlot.left)/chartPlot.width));const t=chartPlot.minT+fraction*(chartPlot.maxT-chartPlot.minT);const p=points.reduce((a,b)=>Math.abs(a.t-t)<Math.abs(b.t-t)?a:b);const line=$('#crosshair');if(line){line.setAttribute('x1',chartPlot.x(p.t));line.setAttribute('x2',chartPlot.x(p.t));line.setAttribute('visibility','visible');}const tt=$('#chart-tooltip');tt.innerHTML=`${e(date(p.t)+' · '+time(p.t).slice(0,5))}<br><strong>${price(p.v)}</strong>`;tt.hidden=false;});
$('#main-chart').addEventListener('pointerleave',()=>{$('#chart-tooltip').hidden=true;$('#crosshair')?.setAttribute('visibility','hidden');});
document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('nav a').forEach(n=>n.classList.toggle('active',n===a));}));
load();setInterval(load,5000);

function evaluation(){return state?.decisionSnapshot?.assets?.find(d=>d.instId===selected()?.instId);}
function metricRole(id){const d=evaluation(),f=d?.contributions.find(f=>f.id===id);return f?`Peso ${f.weight}% · BUY +${f.buy} / SELL +${f.sell} punti`:id===12?'Peso direzionale 0% · filtro obbligatorio sul costo':id===4?'Peso autonomo 0% · il breakout confluisce nei pattern grafici':'Peso 0% · informazione, nessuna regola direzionale attiva';}
function renderPatterns(){
 const d=evaluation();
 const key=state.mode+asset+(d?.at??'none');if(renderPatterns.key===key)return;renderPatterns.key=key;
 if(!d){setText('#scan-status','Nessuna scansione registrata dal nuovo motore.');$('#score-cards').innerHTML='';$('#contributions').innerHTML='';$('#pattern-results').innerHTML='';return;}
 setText('#scan-status',`${selected().instId} · scansione completata ${time(d.at)} · ${d.scan.bars} barre chiuse · ${d.scan.rules} tipi di pattern · ${d.profile.version}`);
 const pos=state.portfolio?.positions?.find(p=>p.instId===selected().instId);
 $('#score-cards').innerHTML=`<div><small>BUY / soglia ${d.profile.buyThreshold}</small><strong class="positive">${d.buy} / 100</strong></div><div><small>SELL / soglia ${d.profile.sellThreshold}</small><strong class="negative">${d.sell} / 100</strong></div><div><small>Esito delle regole</small><strong>${d.decision}</strong><small>${!pos&&d.decision==='SELL'?'Nessuna posizione da vendere':pos?'Posizione: valgono i pesi di apertura':''}</small></div>`;
 if(d.entryConfirmation)$('#score-cards').innerHTML+=`<div><small>Filtro ingresso 4H + 15m</small><strong>${d.entryConfirmation.allowed?'CONFERMATO':'ATTESA'}</strong><small>${e(d.entryConfirmation.reason)}</small></div>`;
 $('#contributions').innerHTML=d.contributions.map(f=>`<div class="contribution"><span>${e(f.name)} <details><summary aria-label="Spiega ${e(f.name)}">?</summary><p>${e(f.help)}</p></details></span><b>Peso ${f.weight}%</b><span class="positive">BUY +${f.buy}</span><span class="negative">SELL +${f.sell}</span></div>`).join('');
 if(d.positionDecision)$('#contributions').innerHTML+=`<p>Piano della posizione aperta: ${e(d.positionDecision.reason)}. ${d.positionDecision.contributions.map(f=>`${e(f.name)} ${f.weight}% → BUY +${f.buy} / SELL +${f.sell}`).join(' · ')}</p>`;
 const status={confirmed:'Confermato',candidate:'In attesa di conferma',invalidated:'Invalidato',neutral:'Neutrale'};
 const found=[...d.scan.found].sort((a,b)=>Number(b.active)-Number(a.active)||b.knownAt-a.knownAt).slice(0,8);
 lumeRenderPatterns($('#pattern-results'),found.length?found.map(p=>`<article data-pattern-id="${e(p.id)}" class="pattern-item ${p.active?'active-pattern':''}"><div><strong>${e(p.name)}</strong><span class="pill ${p.active?'':'off'}">${status[p.status]}${p.active?' · vota ora':p.status==='confirmed'?' · scaduto':''}</span></div><p>${e(p.meaning)}</p><small>Riconoscibile: ${date(p.knownAt)} ${time(p.knownAt)} · Conferma ${price(p.trigger)} · Invalidazione ${price(p.invalidation)}</small><details><summary>Capire questo pattern, passo per passo</summary>${lumePatternHelp(p)}<p>${p.confirmedAt?'Confermato '+date(p.confirmedAt)+' '+time(p.confirmedAt)+'.':''} ${p.invalidatedAt?'Invalidato '+date(p.invalidatedAt)+' '+time(p.invalidatedAt)+'.':''}</p></details></article>`).join(''):`<p>${e(d.scan.reason??'Nessun pattern rilevato. Contributo pattern zero.')}</p>`);
}
$('#edit-weights').addEventListener('click',()=>{
 if(!state?.decisionProfile)return;
 const p=state.decisionProfile;
 $('#weight-fields').innerHTML=state.features.map(f=>`<label>${e(f.name)} <input aria-label="Peso ${e(f.name)}" data-weight="${f.key}" type="number" min="0" max="100" step="1" value="${p.weights[f.key]}"><small>${e(f.help)}</small></label>`).join('');
 $('#buy-threshold').value=p.buyThreshold;$('#sell-threshold').value=p.sellThreshold;updateTotal();$('#weights-dialog').showModal();
});
function updateTotal(){setText('#weight-total','Totale: '+[...document.querySelectorAll('[data-weight]')].reduce((s,i)=>s+Number(i.value),0)+' / 100');}
$('#weight-fields').addEventListener('input',updateTotal);
$('#save-weights').addEventListener('click',()=>{
 const weights=Object.fromEntries([...document.querySelectorAll('[data-weight]')].map(i=>[i.dataset.weight,Number(i.value)]));
 const buyThreshold=Number($('#buy-threshold').value),sellThreshold=Number($('#sell-threshold').value);
 if(Object.values(weights).some(x=>!Number.isFinite(x)||x<0||x>100)||Object.values(weights).reduce((s,x)=>s+x,0)!==100||![buyThreshold,sellThreshold].every(x=>x>=51&&x<=100)){toast('Totale pesi 100; soglie fra 51 e 100.',true);return;}
 pendingAction={action:'weights',mode:state.mode,profile:{version:'requested',weights,buyThreshold,sellThreshold}};
 setText('#confirm-title','Applicare questi pesi?');setText('#confirm-message',`Ambiente ${state.mode}. `+state.features.map(f=>f.name+' '+weights[f.key]+'%').join(', ')+`. Soglia BUY ${buyThreshold}, SELL ${sellThreshold}. Dal prossimo ciclo per nuovi ingressi; protezioni e piani esistenti invariati.`);
 $('#weights-dialog').close();$('#confirm-dialog').showModal();
});

function renderAI(){
 const a=state.ai;
 setText('#ai-policy',state.executionPolicy==='assisted'?'CONSULTO · DECIDI TU':state.aiPolicy==='confirm-entry-v1'?'OPERATIVA · CONFERMA ACQUISTI':'OSSERVAZIONE');
 if(!a?.available){setText('#ai-status','Analista non avviato in questo ambiente.');$('#ai-result').innerHTML='';return;}
 const running=a.runtime?.status==='running'&&Date.now()-a.runtime.heartbeat<90000;
 const statuses={analyzing:'Analisi in corso',waiting:'In attesa della prossima candela',failed:'Analisi fallita',interrupted:'Analisi interrotta',unavailable:'Dati non disponibili'};
 const errors={timeout:'Tempo massimo superato',cli_failed:'Codex non ha completato la richiesta: verificare accesso o disponibilità',cli_unavailable:'CLI non disponibile',invalid_json:'Risposta JSON incompleta',invalid_schema:'Risposta non conforme',sell_without_position:'Proposta di vendita senza posizione del bot',expired:'Risposta arrivata dopo la scadenza',stale_input:'Snapshot di mercato vecchio',no_valid_assets:'Nessuna serie di candele valida',unexpected_tool:'Uso inatteso di strumenti: risposta scartata',previous_worker_terminated:'Processo precedente interrotto'};
 setText('#ai-status',`${running?(statuses[a.current?.status]??'Analista attivo'):'Analista fermo'} · ${a.attemptsToday}/${a.maxAttempts} tentativi oggi${a.current?.error?' · '+(errors[a.current.error]??'Errore di analisi'):''}`);
 const renderKey=state.mode+asset+(a.latest?.at??'none')+String(Date.now()>(a.latest?.expiresAt??0));if(renderAI.key===renderKey)return;renderAI.key=renderKey;
 const latest=a.latest,r=latest?.assets.find(x=>x.instId===selected()?.instId);
 if(!latest||!r){$('#ai-result').innerHTML='<p>Nessuna risposta IA valida registrata per questa crypto.</p>';return;}
 const expired=Date.now()>latest.expiresAt,comparison=latest.comparisons.find(x=>x.instId===r.instId),regimes={trend:'Trend',range:'Laterale',possible_reversal:'Possibile inversione',uncertain:'Incerto'};
 $('#ai-result').innerHTML=`<div class="score-cards"><div><small>Proposta IA ${expired?'· SCADUTA':''}</small><strong>${e(r.action)}</strong></div><div><small>Regole allo stesso snapshot</small><strong>${e(comparison?.rules??'—')}</strong></div><div><small>Contesto secondo IA</small><strong style="font-size:18px">${regimes[r.regime]??'Incerto'}</strong></div></div><p>${e(r.reason)}</p><p><b>Da rivedere se:</b> ${e(r.invalidation)}</p><p><b>Limiti:</b> ${r.risks.map(e).join(' · ')}</p><details><summary>Dettagli verificabili ?</summary><p>Dati del ${date(latest.asOf)} alle ${time(latest.asOf)} · risposta ${time(latest.at)} · scadenza ${time(latest.expiresAt)}. ${e(latest.model)}.</p><p>Evidenze richiamate: ${r.evidenceIds.map(e).join(', ')}.</p><p>${e(latest.summary)}</p><p>Token input ${number(latest.usage?.input_tokens,0)} · output ${number(latest.usage?.output_tokens,0)}. La scadenza riguarda il parere, non ferma le protezioni.</p></details>`;
}

})();

function lumeRenderPatterns(element,html){
 const opened=new Set();element.querySelectorAll('[data-pattern-id]').forEach(card=>card.querySelectorAll('details').forEach((d,i)=>{if(d.open)opened.add(card.dataset.patternId+':'+i);}));
 element.innerHTML=html;
 element.querySelectorAll('[data-pattern-id]').forEach(card=>card.querySelectorAll('details').forEach((d,i)=>{d.open=opened.has(card.dataset.patternId+':'+i);}));
}
