(()=>{
 const root=document.querySelector('#lume-view-pac'),eur=v=>v.toLocaleString('it-IT',{style:'currency',currency:'EUR'}),pc=v=>(v>0?'+':'')+v.toLocaleString('it-IT',{maximumFractionDigits:2})+'%';
 const rome=(v,opts)=>new Date(v).toLocaleString('it-IT',{timeZone:'Europe/Rome',...opts}),clock=v=>rome(v,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 const dayKey=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'});
 root.innerHTML=`<section class="panel pac"><div class="pac-top"><strong>₿ &nbsp; Bitcoin · BTC/EUR</strong><span id="pac-time"></span><button type="button" class="button button-secondary" id="pac-refresh">Aggiorna</button></div>
 <div class="pac-plan"><label>Giorno previsto per la rata <select id="pac-day"><option value="0">Da scegliere</option>${Array.from({length:31},(_,i)=>'<option>'+(i+1)+'</option>').join('')}</select></label><label><input id="pac-paid" type="checkbox"> Ho già acquistato questo mese</label><span id="pac-due"></span></div>
 <div id="pac-content" aria-live="polite">Carico i dati pubblici di Bitcoin…</div>
 <details><summary>Come nasce il giudizio?</summary>
 <p>Un piano di accumulo (PAC) distribuisce gli acquisti nel tempo. Puoi scegliere il giorno abituale e segnare a mano la rata fatta. Se il mese è più corto si usa l’ultimo giorno. Il promemoria resta in questo browser. Non controlla i tuoi acquisti su OKX e non invia ordini.</p>
 <p>Confronto il prezzo richiesto ora con le ultime 30 e 90 chiusure giornaliere UTC. Se supera solo 6 chiusure su 30, è nel 20% più basso. I prezzi uguali valgono mezzo punto. Per considerare il prezzo conveniente deve essere sotto la media e nel 40% più basso a 30 giorni.</p>
 <p>La discesa ha la precedenza se il prezzo rompe il minimo delle ultime sei candele da 4 ore o delle sei precedenti all’ultima, oppure dopo due chiusure in calo senza recuperare la penultima chiusura. Cerco un rimbalzo con due chiusure in salita, l’ultimo minimo più alto del precedente, prezzo almeno alla chiusura più recente e recupero di almeno l’1% dal minimo delle sei candele.</p>
 <p>Buona occasione richiede convenienza e rimbalzo. Ottima richiede anche il 20% più basso a 30 giorni, il 30% più basso a 90 giorni, almeno 10 confronti e un indice di umore disponibile sotto 75. Se il prezzo è sopra la media e nel 20% più alto, o sopra la media con umore da 75 in su, il giudizio invita a non anticipare. Da 75 in su l’indice impedisce anche i due giudizi favorevoli.</p>
 <p>Per i confronti storici uso fasce del prezzo rispetto alle 30 chiusure precedenti (fino al 20%, fino al 40%, sotto l’80%, resto) e la stessa direzione rispetto a tre giorni prima. Distanza minima fra casi di tre giorni. Se almeno 6 casi su 10 sono scesi, con almeno 10 casi e variazione mediana negativa, sospendo il giudizio favorevole. Il confronto usa chiusure storiche e oggi un prezzo in corso. Non ricostruisce umore, segnali da 4 ore, commissioni o esecuzioni passate.</p>
 <p>Le soglie sono regole sperimentali. Nessun giorno del mese è garantito come il migliore. I dati pubblici sono gli stessi in tutte le viste conto. Nella vista Conto reale uso anche i segnali BTC/EUR di Mercati e tutore. Se viene raggiunta la soglia di vendita, le regole indicano SELL o il tutore valido indica SELL, una buona o ottima occasione passa ad attesa. HOLD e BUY non aumentano il giudizio. Se i segnali mancano o sono scaduti uso solo il PAC. Il confronto non invia ordini.</p></details></section>`;
 const $=s=>root.querySelector(s),day=$('#pac-day'),paid=$('#pac-paid'),content=$('#pac-content');
 let data,busy=false,key='';
 function plan(){
  const today=dayKey(),month=today.slice(0,7),[y,m,d]=today.split('-').map(Number);
  if(key!==month){key=month;paid.checked=false;try{day.value=localStorage.getItem('pac-day')||'0';paid.checked=localStorage.getItem('pac-paid-'+key)==='yes';}catch{}}
  const left=Math.min(+day.value,new Date(Date.UTC(y,m,0)).getUTCDate())-d;
  $('#pac-due').textContent=paid.checked?'Rata segnata per '+rome(Date.now(),{month:'long'}) : !+day.value?'Scegli una data per confrontarla con oggi.':left>0?'Mancano '+left+' giorni alla rata.':left===0?'Oggi è il giorno previsto.':'Data prevista superata di '+(-left)+' giorni. Rivedi il piano del mese.';
 }
 for(const el of [day,paid])el.onchange=()=>{try{localStorage.setItem('pac-day',day.value);localStorage.setItem('pac-paid-'+key,paid.checked?'yes':'no');}catch{}plan();draw();};
 function chart(v){
  const rows=v.history.slice(-30),prices=[...rows.map(r=>r[1]),v.price],lo=Math.min(...prices),hi=Math.max(...prices),y=p=>154-132*(p-lo)/(hi-lo||1);
  const pts=prices.map((p,i)=>i*24+','+y(p)).join(' ');
  return `<svg viewBox="-6 0 732 175" role="img" aria-label="Bitcoin in euro, trenta chiusure e prezzo attuale. Minimo ${eur(lo)}, massimo ${eur(hi)}"><defs><linearGradient id="pac-fade" x2="0" y2="1"><stop stop-color="#72b7ff" stop-opacity=".32"/><stop offset="1" stop-color="#72b7ff" stop-opacity="0"/></linearGradient></defs>
  <polygon points="0,170 ${pts} 720,170" fill="url(#pac-fade)"/><path d="M0 ${y(v.avg)}H720" stroke="#f8c46b" stroke-dasharray="6 5"/><polyline points="${pts}" fill="none" stroke="#88c4ff" stroke-width="3" stroke-linejoin="round"/>${prices.map((p,i)=>'<circle cx="'+i*24+'" cy="'+y(p)+'" r="'+(i===30?5:3)+'" fill="#b5ddff"><title>'+(i===30?'Adesso':new Date(rows[i][0]).toLocaleDateString('it-IT',{timeZone:'UTC'}))+' · '+eur(p)+'</title></circle>').join('')}</svg>`;
 }
 const safe=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const labels={BUY:'Acquisto',SELL:'Vendita',HOLD:'Attesa'};
 function comparison(check,base){
  const link='<a href="#mercati">Apri Mercati e tutore →</a>';
  if(!check.d)return '<section class="pac-past pac-cross"><h3>Mercati e tutore · BTC/EUR</h3><p>'+safe(check.reason)+'</p>'+link+'</section>';
  const {d,ai,style,score,technicalSell,conflict}=check;
  const help={trend:'Guarda se il prezzo e le sue medie si muovono nella stessa direzione.',momentum:'Confronta il prezzo con quello di quattro candele prima.',candles:'Cerca nelle ultime candele segnali di un cambio di direzione.',chart:'Controlla se il prezzo supera un limite recente o si ferma due volte nella stessa zona.'};
  const factors=(d.contributions??[]).map(c=>`<div><b>${safe(c.name)}</b><span class="${c.sell?'down':c.buy?'up':''}">${c.sell?'↓ Vendita +'+Number(c.sell):c.buy?'↑ Acquisto +'+Number(c.buy):'Neutro · 0'}</span><small>${safe(help[c.key]??c.help)}</small></div>`).join('');
  const why=paid.checked?'La rata è già segnata. Questi dati servono solo per seguire Bitcoin.':conflict?'Il PAC vede un prezzo conveniente e un recupero, ma '+(technicalSell?'le regole tecniche segnalano vendita':'il tutore segnala vendita')+'. Il giudizio passa da “'+(base==='great'?'Ottima occasione':'Buona occasione')+'” ad attesa.':
   base==='fall'?'La discesa ha la precedenza. Un segnale positivo da solo non basta per anticipare la rata.':
   technicalSell||ai?.action==='SELL'?'C’è un segnale di vendita. Il PAC era già prudente e il giudizio resta invariato.':
   d.decision==='HOLD'?'Le regole di trading suggeriscono di attendere. Per il PAC questo è un segnale neutro e la valutazione mensile resta invariata.':
   'Le regole di trading indicano acquisto. Il PAC richiede comunque un prezzo conveniente e un recupero.';
  return `<section class="pac-past pac-cross"><div class="pac-top"><h3>Mercati e tutore · BTC/EUR</h3><span>${style==='daily'?'Daily · 1 ora':'Long term · 4 ore'} · ${clock(d.at)} (Roma)</span>${link}</div>
   <div class="pac-signals"><div><b>Barometro · ${score.toLocaleString('it-IT')}/100</b><div class="pac-track"><i style="left:${score}%"></i></div><div class="pac-scale"><span>Vendita</span><span>Neutro</span><span>Acquisto</span></div></div>
   <div><b>Regole · ${labels[d.decision]}</b><p>Acquisto ${d.buy} su ${d.profile.buyThreshold} punti richiesti<br>Vendita ${d.sell} su ${d.profile.sellThreshold} punti richiesti</p></div>
   <div><b>Tutore IA · ${ai?labels[ai.action]:'Assente'}</b><p>${ai?'Valido fino al '+clock(check.expiry)+' (Roma).':'Nessun parere valido per questa modalità. L’IA non influisce sulla rata.'}</p></div></div>
   <p><b>Effetto sulla rata</b> · ${why}</p>
   <details><summary>Quali segnali pesano sul barometro?</summary><p>50 indica equilibrio. I punti di vendita spostano la lancetta a sinistra, quelli di acquisto a destra. Il valore non è una probabilità. Le regole verificano separatamente le soglie.</p><div class="pac-signals">${factors}</div>${ai?'<p><b>Il tutore spiega</b> · '+safe(ai.reason)+'</p>':''}</details></section>`;
 }

 let state=null,previous='';
 const mode=document.querySelector('#mode');
 function cross(base){
  return window.lumePacCheck(state?.mode===mode.value?state:null,base);
 }
 function update(s){
  state=s;
  if(!root.hidden&&data)draw();
 }
 document.addEventListener('lume-state',e=>update(e.detail));
 document.addEventListener('lume-state-error',()=>update(null));
 mode.addEventListener('change',()=>update(null));
 function draw(){
  if(!data)return;
  const v=data,s=v.stats,check=cross(v.verdict); previous=JSON.stringify(check);
  if(Date.now()-v.ts>=60000||Date.now()>=v.nextBar){content.textContent='Prezzi da aggiornare. Giudizio sospeso.';return;}
  const [title,why,tone]=paid.checked?['Rata già effettuata','Hai segnato il versamento di questo mese. I dati sotto servono per seguire Bitcoin.','quiet']:{
   conflict:['Aspetta · segnali in contrasto','Il prezzo sembra interessante, ma Mercati e tutore segnala un rischio di discesa. Ricontrolla alla prossima chiusura da 4 ore.','warn'],
   fall:['Aspetta · discesa in corso','Il prezzo sta ancora perdendo terreno. Prima di anticipare la rata, cerca due chiusure da 4 ore in rialzo e un minimo più alto.','warn'],
   high:['Evita di anticipare oggi','Il prezzo è sopra la media e si trova in alto rispetto al mese oppure il mercato mostra forte entusiasmo.','warn'],
   wait:['Prezzo basso · aspetta conferma',v.weak?'Nei casi storici simili il prezzo è sceso spesso nei tre giorni successivi.':v.rebound?'Il recupero è visibile, ma l’entusiasmo del mercato è elevato.':'Il prezzo è interessante rispetto al mese. Manca ancora un rimbalzo confermato.','quiet'],
   regular:['Segui la data del PAC','I dati non danno un motivo chiaro per anticipare o rimandare la rata.','quiet'],
   good:['Buona occasione oggi','Bitcoin costa meno della media mensile e sta recuperando. Il segnale riguarda la rata prevista.','good'],
   great:['Ottima occasione secondo le regole','Prezzo tra i più bassi sia a 30 sia a 90 giorni e rimbalzo confermato. Il prezzo può ancora scendere.','good']
  }[check.verdict];
  const month=v.history.filter(r=>new Date(r[0]).toISOString().slice(0,7)===key),lower=v.r30;
  const expanded=content.querySelector(".pac-cross details")?.open;
  content.innerHTML=`<div class="pac-hero ${tone}"><div><span class="eyebrow">LA RATA DI ${rome(Date.now(),{month:'long'}).toUpperCase()}</span><h2>${title}</h2><p>${why}</p></div><div><strong>${eur(v.price)}</strong><p>${pc(v.gap)} sulla media a 30 giorni</p></div></div>
  ${comparison(check,v.verdict)}<div class="pac-grid"><article><h3>Quanto costa rispetto al mese?</h3><p>Il prezzo supera circa il ${Math.round(lower)}% delle chiusure degli ultimi 30 giorni e il ${Math.round(v.r90)}% di quelle degli ultimi 90.</p>${chart(v)}
  <div class="pac-key"><span>● 30 giorni → oggi</span><span>┄ Media ${eur(v.avg)}</span></div>
  <p>${month.length?'Da inizio mese, '+month.filter(r=>r[1]>v.price).length+' chiusure su '+month.length+' erano più care di adesso.':'Mese appena iniziato. Nessuna giornata UTC conclusa.'}</p></article>
  <article><h3>Sta recuperando?</h3><b>${v.falling?'Discesa ancora attiva':v.rebound?'Rimbalzo confermato dalle regole':'Recupero da confermare'}</b><p>Minimo delle ultime sei candele chiuse da 4 ore · ${eur(v.floor)}. Il prezzo ora è a ${pc((v.price/v.floor-1)*100)} da quel minimo.</p><p>Prossima chiusura da controllare · ${clock(v.nextBar)} (Roma).</p>
  <h3>Come si sente il mercato?</h3><b>${v.fear===null?'Indice non disponibile':v.fear+'/100 · '+(v.fear<=25?'Paura intensa':v.fear<45?'Paura':v.fear<55?'Equilibrio':v.fear<75?'Ottimismo':'Forte entusiasmo')}</b><p><a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">Fear &amp; Greed · Alternative.me</a> ${v.fear===null?'':clock(v.moodTime)}. Un valore basso indica paura, che può durare anche durante un crollo. Nessuna lettura diretta dei singoli post social.</p></article></div>
  <div class="pac-past"><h3>In situazioni simili, aspettare tre giorni aiutava?</h3><p>${s.n?'<b>In '+s.down+' casi su '+s.n+'</b> il prezzo era più basso dopo tre giorni. La variazione centrale, ordinando i risultati, è stata '+pc(s.median)+'.':'Nessun caso confrontabile.'} ${s.n<10?'Pochi casi per influire sul giudizio.':v.weak?'Lo storico suggerisce prudenza.':'Lo storico non blocca un eventuale segnale favorevole.'} Sono confronti su ${s.days} giorni, senza una probabilità certa per domani.</p></div>`;
  const more=content.querySelector(".pac-cross details");if(expanded&&more)more.open=true;
 }
 async function refresh(){
  if(root.hidden||busy)return;busy=true;
  try{const r=await fetch('/api/pac',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();data=await r.json();plan();draw();$('#pac-time').textContent='OKX · '+clock(data.ts)+' (Roma)';}
  catch{data=null;content.textContent='Dati Bitcoin incompleti o non aggiornati. Riprova tra poco.';$('#pac-time').textContent='Giudizio sospeso';}
  finally{busy=false;}
 }
 $('#pac-refresh').onclick=refresh;
 new MutationObserver(()=>{if(!root.hidden){plan();draw();refresh();}}).observe(root,{attributes:true,attributeFilter:['hidden']});
 setInterval(refresh,30000);setInterval(()=>{if(!root.hidden&&(key!==dayKey().slice(0,7)||data&&(Date.now()-data.ts>=60000||Date.now()>=data.nextBar||previous!==JSON.stringify(cross(data.verdict))))){plan();draw();}},3000);
 plan();refresh();
})();
