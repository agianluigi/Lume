(()=>{'use strict';
 const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=v=>Number(v).toLocaleString('it-IT',{maximumFractionDigits:Math.abs(Number(v))>=1?2:6}),date=t=>new Date(t).toLocaleString('it-IT',{timeZone:'Europe/Rome',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 let data=null,advanced=false,move=0;
 const panel=document.createElement('section');panel.className='lume-map';panel.innerHTML=`<div class="map-heading"><div><span class="eyebrow">LEGGI IL GRAFICO, UN PASSO ALLA VOLTA</span><h3>Supporti e resistenze</h3></div><button type="button" id="map-mode" class="button button-secondary" aria-pressed="false">Mostra più dettagli</button></div><p id="map-summary" role="status">In attesa dei dati del mercato selezionato.</p><div id="ladder-buttons" role="group" aria-label="Simula una variazione del prezzo"></div><div id="ladder-body"></div><p id="ladder-note" role="status"></p><div id="map-frames" class="map-frames"></div><div class="map-table-wrap" hidden><table class="map-table"><caption>Zone vicine al prezzo · non obiettivi previsti</caption><thead><tr><th>Zona</th><th>Intervallo</th><th>Distanza dal centro</th><th>Contatti separati</th><th>Avviso</th></tr></thead><tbody id="map-levels"></tbody></table></div><p id="map-alert" role="status"></p><button id="map-alert-clear" type="button" class="button button-secondary" hidden>Rimuovi avviso</button><details><summary>Come leggere supporti, resistenze e volumi</summary><p><b>Supporto (S):</b> zona sotto il prezzo dove osservare un possibile rallentamento della discesa. <b>Resistenza (R):</b> zona sopra il prezzo dove osservare un possibile rallentamento della salita. Sono aree storiche, non barriere certe. Un vecchio minimo sopra il prezzo attuale viene mostrato come possibile resistenza: il suo ruolo può cambiare quando il prezzo lo attraversa.</p><p><b>Candela:</b> riassume apertura, massimo, minimo e chiusura di un periodo. Verde indica una chiusura sopra l’apertura; rosa una chiusura sotto. Le barre in basso mostrano il volume degli scambi, non solo acquisti o vendite.</p><p><b>Metodo:</b> massimi e minimi locali con due candele chiuse su ciascun lato, più gli estremi delle ultime 20. Livelli vicini sono raggruppati in zone con semilarghezza pari al maggiore tra 0,15 ATR e 0,1% del prezzo. ATR misura l’ampiezza media delle ultime 14 candele. Contatti consecutivi contano come un solo episodio; servono tre candele di distanza per contarne un altro. Il conteggio non è una probabilità.</p><p>La mappa usa fino a 100 candele disponibili. Lo zoom cambia solo quelle visibili. Le zone possono cambiare a ogni aggiornamento. Gli avvisi controllano un prezzo fisso e funzionano soltanto con LUME aperto e questa coppia, ambiente e orizzonte selezionati; un passaggio fra due aggiornamenti può sfuggire.</p></details><details id="map-ai"><summary>Spiegazione e secondo parere AI</summary><div id="map-explanation"></div><div id="map-ai-result"></div></details>`;
 $('#desk-chart-label').after(panel);
 $('#map-mode').onclick=()=>{advanced=!advanced;panel.querySelector('.map-table-wrap').hidden=!advanced;$('#map-mode').setAttribute('aria-pressed',String(advanced));$('#map-mode').textContent=advanced?'Torna alla vista semplice':'Mostra più dettagli';if(data)render(data);};
 const alertKey=d=>'lume-price-alert-v1:'+JSON.stringify([d.mode,d.product,d.market.instId,d.style]);
 const readAlert=d=>{try{return JSON.parse(localStorage.getItem(alertKey(d))||'null');}catch{return null;}};
 function alertText(d){const a=readAlert(d);$('#map-alert-clear').hidden=!a;$('#map-alert').textContent=!a?'Nessun avviso impostato. Scegli un livello per essere avvisato qui.':a.triggered?'Avviso raggiunto il '+date(a.triggered)+': prezzo '+num(a.target)+' '+d.quote+'.':'Avviso attivo: prezzo '+(a.direction==='above'?'uguale o superiore':'uguale o inferiore')+' a '+num(a.target)+' '+d.quote+'. Controllo solo su questa selezione aperta.';}
 $('#map-alert-clear').onclick=()=>{if(data){try{localStorage.removeItem(alertKey(data));}catch{}alertText(data);}};
 function isFresh(d){const now=Date.now(),bar=d.style==='daily'?3600000:14400000,last=d.market.candles.at(-1);return now-d.at<30000&&now-d.at>=-5000&&now-d.market.ts<60000&&now-d.market.ts>=-5000&&last&&now-last.ts-bar>=0&&now-last.ts-bar<bar+120000;}

 function renderLadder(d,m,fresh){
  const controls=$('#ladder-buttons'),body=$('#ladder-body'),note=$('#ladder-note');
  if(!fresh){controls.replaceChildren();body.textContent='Simulazione sospesa. Attendi prezzi aggiornati.';note.textContent='';move=0;return;}
  if(!controls.children.length){
   for(const change of [-10,-5,0,5,10]){
    const b=document.createElement('button');b.type='button';b.dataset.move=change;
    b.textContent=change?(change>0?'+':'')+change+'%':'Prezzo attuale';
    b.onclick=()=>{if(!data||!isFresh(data))return;move=change;note.textContent='';render(data);};
    controls.append(b);
   }
  }
  for(const b of controls.children)b.setAttribute('aria-pressed',String(+b.dataset.move===move));
  const ref=m.price*(1+move/100),view=move?lumeLadder(m.zones,ref):m,q=esc(d.quote);
  const fmt=p=>Number(p).toLocaleString('it-IT',{maximumSignificantDigits:9});
  function column(down){
   const list=down?view.support:view.resistance;
   return '<section class="ladder-side '+(down?'fall':'rise')+'"><h4>'+(down?'↘ Se scende · Supporti':'↗ Se sale · Resistenze')+'</h4>'+
   (list.length?list.map(l=>{
    const target=lumeTickPrice(l,d.instrument?.tickSz??d.market.tick);
    const dist=(l.distance>0?'+':'')+num(l.distance)+'%';
    return '<div class="ladder-row"><div><b>'+l.label+' · '+fmt(l.price)+' '+q+'</b><strong>'+dist+'</strong></div><small>Zona '+fmt(l.low)+' – '+fmt(l.high)+' · '+l.touches+(l.touches===1?' contatto':' contatti')+'</small>'+
      (move?'': '<div class="ladder-actions">'+(target?'<button type="button" data-copy-level="'+target+'">Copia '+fmt(target)+'</button>':'')+'<button type="button" data-map-target="'+l.price+'" data-map-direction="'+(down?'below':'above')+'">Avvisami su '+l.label+'</button></div>')+'</div>';
   }).join(''):'<p>Nessun '+(down?'supporto più in basso':'livello di resistenza più in alto')+' nelle candele disponibili. Il prezzo può proseguire oltre questa mappa.</p>')+'</section>';
  }
  body.innerHTML='<p class="ladder-ref"><b>'+(move?'Simulazione · prezzo ipotetico ':'Prezzo attuale · ')+fmt(ref)+' '+q+'</b> · '+esc(d.market.instId)+' · '+d.market.candles.length+' candele da '+(d.style==='daily'?'1 ora':'4 ore')+'</p>'+
   (move?'<p>La simulazione sposta solo il prezzo di riferimento. Le zone storiche restano fisse e possono cambiare ruolo. Il grafico continua a mostrare il mercato reale.</p>':'')+
   view.current.map(l=>'<p>Dentro la zona '+fmt(l.low)+' – '+fmt(l.high)+' '+q+'. Osserva da quale lato esce il prezzo.</p>').join('')+
   '<div class="ladder-grid">'+column(true)+column(false)+'</div><p>Leggi dall’alto verso il basso. Se una candela chiude sotto S1, guarda S2. Se chiude sopra R1, guarda R2. Le percentuali misurano la distanza dal prezzo di riferimento al centro della zona. Un contatto è un passaggio passato nella fascia. Il prezzo può attraversare più fasce senza fermarsi.</p>'+
   (move?'':'<p>Copia il centro arrotondato al passo di prezzo OKX. Per lasciare un ordine in attesa usa un limite su OKX. Il ticket spot di LUME richiede esecuzione immediata e completa, altrimenti l’ordine viene annullato.</p>');
  body.querySelectorAll('[data-copy-level]').forEach(b=>b.onclick=async()=>{
   if(data!==d||!isFresh(d)||move)return;
   const value=b.dataset.copyLevel;
   try{await navigator.clipboard.writeText(value);if(data===d&&!move)note.textContent='Copiato '+value+' '+d.quote+' per '+d.market.instId+'. Nessun ordine inviato.';}
   catch{if(data===d&&!move)note.textContent='Copia manualmente il prezzo '+value+' '+d.quote;}
  });
 }
 function render(d){
  const m=lumeMap(d);if(m.error){invalidate(m.error);return;}
  const fresh=isFresh(d),q=esc(d.quote),levels=m.levels;
  renderLadder(d,m,fresh);
  const summary=m.current.length?'Il prezzo si trova dentro una zona storica: osserva come ne esce.':m.support[0]&&m.resistance[0]?'Il prezzo è tra il supporto S1 e la resistenza R1. Nessuna delle due zone garantisce un rimbalzo.': 'Nel campione disponibile manca una zona su uno dei lati del prezzo. Non ne viene inventata una.';
  $('#map-summary').textContent=(fresh?'':'Dati da aggiornare · mappa storica. ')+summary+' Fonte OKX · prezzo del '+date(d.market.ts)+' (Roma).';
  const frames=[['Grafico '+(d.style==='daily'?'1 ora':'4 ore'),d.market.candles,d.style==='daily'?3600000:14400000],...(d.style==='daily'?[['Contesto 4 ore',d.market.entryFrames?.context,14400000],['Dettaglio 15 minuti',d.market.entryFrames?.timing,900000]]:[])];
  $('#map-frames').innerHTML=frames.map(([label,rows,ms])=>'<div><span>'+label+'</span><strong>'+lumeFrame(rows,ms,Date.now())+'</strong><small>Rispetto alle ultime 20 chiusure</small></div>').join('');
  $('#map-levels').innerHTML=levels.map(l=>'<tr><th><span class="map-tag '+l.kind+'">'+l.label+'</span> '+(l.kind==='support'?'Supporto':l.kind==='resistance'?'Resistenza':'Prezzo nella zona')+'</th><td>'+num(l.low)+' – '+num(l.high)+' '+q+'</td><td>'+(l.distance>0?'+':'')+Number(l.distance).toLocaleString('it-IT',{maximumFractionDigits:2})+'%</td><td>'+l.touches+(advanced?'<small>Ultimo: '+(l.lastAt?date(l.lastAt):'—')+'<br>'+esc(l.sources.join(', '))+'</small>':'')+'</td><td>'+(l.kind==='current'?'Già in zona':'<button class="button button-secondary" data-map-target="'+l.price+'" data-map-direction="'+(l.kind==='resistance'?'above':'below')+'" '+(!fresh?'disabled':'')+'>Avvisami</button>')+'</td></tr>').join('');
  panel.querySelectorAll('[data-map-target]').forEach(b=>b.onclick=()=>{if(!data||!isFresh(data))return;try{localStorage.setItem(alertKey(data),JSON.stringify({target:+b.dataset.mapTarget,direction:b.dataset.mapDirection,triggered:null}));alertText(data);}catch{$('#map-alert').textContent='Impossibile salvare l’avviso nel browser.';}});
  const a=readAlert(d);if(fresh&&a&&!a.triggered&&((a.direction==='above'&&m.price>=a.target)||(a.direction==='below'&&m.price<=a.target))){a.triggered=Date.now();try{localStorage.setItem(alertKey(d),JSON.stringify(a));}catch{}}
  alertText(d);
  $('#map-explanation').innerHTML='<p><b>Lettura automatica a regole:</b> '+esc(summary)+'</p><p>'+(m.resistance[0]?'Sopra '+num(m.resistance[0].high)+' '+q+' il prezzo sarebbe oltre la zona R1. Una chiusura oltre il livello è diversa da un tocco momentaneo. ':'')+(m.support[0]?'Sotto '+num(m.support[0].low)+' '+q+' sarebbe sotto S1. ':'')+'Questi scenari descrivono condizioni da osservare, non previsioni.</p>';
  const ai=d.ai?.latest,asset=ai?.assets?.find(x=>x.instId===d.market.instId),matches=fresh&&d.product==='spot'&&d.quote==='EUR'&&ai?.style===d.style&&ai?.expiresAt>Date.now()&&asset;
  $('#map-ai-result').innerHTML=matches?'<p><b>Parere AI disponibile</b> · '+esc(ai.model||'Analista collegato')+' · '+date(ai.at)+' · valido fino alle '+date(ai.expiresAt)+'</p><p>'+esc(asset.reason)+'</p><p><b>Quando rivederlo:</b> '+esc(asset.invalidation)+'</p><p><b>Limiti:</b> '+esc(Array.isArray(asset.risks)?asset.risks.join('; '):asset.risks)+'</p>':'<p><b>Nessun parere AI attuale per questa selezione.</b> L’analista esistente usa coppie spot EUR e richiede Codex CLI autenticato. Un parere su EUR non viene attribuito a USDC o ai derivati. La lettura sopra è calcolata con regole, non generata dall’AI.</p>';
  draw(d,m,levels);
 }
 function draw(d,m,levels){
  const bars=d.market.candles.slice(-Number($('#chart-bars').value)),svg=$('#desk-chart');
  if(!bars.length)return;
  const min=Math.min(m.price,...bars.map(b=>+b.low),...levels.map(l=>l.low)),max=Math.max(m.price,...bars.map(b=>+b.high),...levels.map(l=>l.high)),pad=(max-min||max*.01)*.08,lo=min-pad,hi=max+pad;
  const x=i=>80+i*690/Math.max(1,bars.length-1),y=p=>310-(p-lo)/(hi-lo)*275,w=Math.max(3,Math.min(12,420/bars.length)),volume=Math.max(1,...bars.map(b=>+b.volume));
  svg.setAttribute('viewBox','0 0 980 440');svg.setAttribute('aria-label','Candele, volumi e zone di supporto e resistenza. Valori completi nella tabella seguente.');
  let html='';for(let i=0;i<6;i++){const p=lo+(hi-lo)*i/5;html+='<path d="M75 '+y(p)+'H780" stroke="#293c50"/><text x="4" y="'+(y(p)+4)+'" fill="#b7c6da" font-size="12">'+num(p)+'</text>';}
  for(const l of levels){const color=l.kind==='support'?'#64e7bd':l.kind==='resistance'?'#f6a2b4':'#e6c071';html+='<rect x="75" y="'+y(l.high)+'" width="705" height="'+Math.max(2,y(l.low)-y(l.high))+'" fill="'+color+'" opacity=".13"/><path d="M75 '+y(l.price)+'H780" stroke="'+color+'" stroke-dasharray="6 4"/>';}
  bars.forEach((b,i)=>{const X=x(i),color=+b.close>=+b.open?'#64e7bd':'#f6a2b4';html+='<g tabindex="0" data-bar="'+i+'" role="button" aria-label="'+esc('Candela '+date(b.ts)+', chiusura '+num(b.close)+' '+d.quote)+'"><rect x="'+(X-345/bars.length)+'" y="26" width="'+690/bars.length+'" height="354" fill="transparent"/><path d="M'+X+' '+y(+b.high)+'V'+y(+b.low)+'" stroke="'+color+'"/><rect x="'+(X-w/2)+'" y="'+Math.min(y(+b.open),y(+b.close))+'" width="'+w+'" height="'+Math.max(1,Math.abs(y(+b.open)-y(+b.close)))+'" fill="'+color+'"/><rect x="'+(X-w/2)+'" y="'+(380-45*(+b.volume)/volume)+'" width="'+w+'" height="'+45*(+b.volume)/volume+'" fill="'+color+'" opacity=".55"/></g>';});
  if(advanced){let path='';bars.forEach((b,i)=>{const idx=d.market.candles.indexOf(b);if(idx<19)return;const avg=d.market.candles.slice(idx-19,idx+1).reduce((s,r)=>s+Number(r.close),0)/20;path+=(path?'L':'M')+x(i)+' '+y(avg)+' ';});html+='<path d="'+path+'" fill="none" stroke="#d1b6ff" stroke-width="2"/>';}
  html+='<path d="M75 '+y(m.price)+'H780" stroke="#8fcaff" stroke-width="1.5"/>';
  const labels=[...levels.map(l=>({y:y(l.price),label:l.label+' · '+num(l.price),color:l.kind==='support'?'#64e7bd':l.kind==='resistance'?'#f6a2b4':'#e6c071'})),{y:y(m.price),label:'Prezzo · '+num(m.price),color:'#8fcaff'}].sort((a,b)=>a.y-b.y);
  let prior=8;for(const [i,l] of labels.entries()){const Y=Math.min(315-20*(labels.length-1-i),Math.max(prior+20,l.y));prior=Y;html+='<path d="M780 '+l.y+'L800 '+Y+'" stroke="'+l.color+'"/><text x="805" y="'+(Y+4)+'" fill="'+l.color+'" font-size="12">'+l.label+'</text>';}
  [...new Set([0,Math.floor((bars.length-1)/2),bars.length-1])].forEach(i=>html+='<text x="'+x(i)+'" y="405" text-anchor="middle" fill="#b7c6da" font-size="12">'+date(bars[i].ts)+'</text>');
  html+='<text x="76" y="433" fill="#b7c6da" font-size="12">Volume per candela · orari di Roma'+(advanced?' · linea viola: media di 20 chiusure':'')+'</text>';svg.innerHTML=html;
  const detail=i=>{const b=bars[i];$('#candle-detail').textContent=date(b.ts)+' · Apertura '+num(b.open)+' · Massimo '+num(b.high)+' · Minimo '+num(b.low)+' · Chiusura '+num(b.close)+' '+d.quote+' · Volume '+num(b.volume);};svg.querySelectorAll('[data-bar]').forEach(g=>{g.onpointerenter=g.onfocus=g.onclick=()=>detail(+g.dataset.bar);g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();detail(+g.dataset.bar);}};});
  $('#desk-chart-label').textContent=bars.length+' candele chiuse · '+d.quote+' · S = supporto, R = resistenza · fasce = zone storiche · etichette = centro della zona. Dettagli nella tabella.';
 }
 function invalidate(reason='Aggiornamento in corso o fallito: attendi dati validi.') {data=null;move=0;$('#ladder-body').replaceChildren();$('#ladder-buttons').replaceChildren();$('#ladder-note').textContent='';$('#desk-chart').innerHTML='';$('#map-summary').textContent=reason;$('#map-levels').innerHTML='';$('#map-frames').innerHTML='';$('#map-explanation').textContent='Lettura sospesa.';$('#map-ai-result').textContent='Parere non disponibile.';$('#map-alert').textContent='Avvisi sospesi finché i dati non tornano disponibili.';$('#map-alert-clear').hidden=true;$('#candle-detail').textContent='Nessuna candela disponibile';}
 $('#chart-bars').addEventListener('change',()=>{if(data)render(data);});
 document.addEventListener('lume-desk',e=>{data=e.detail;render(data);});
 document.addEventListener('lume-desk-invalid',()=>invalidate());
 for(const id of ['mode','desk-asset','desk-quote','desk-product','desk-style'])$('#'+id).addEventListener('change',()=>invalidate());
 setInterval(()=>{if(data&&!isFresh(data)){render(data);}},5000);
})();
