(()=>{'use strict';
 const $=s=>document.querySelector(s),escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const prose=x=>escape(x).replace(/\((?:(?:ohlcv|feature_[a-z_]+|pattern_\d+|rule_score)(?:,?\s*)?)+\)/g,'').replace(/\b(?:feature_[a-z_]+|pattern_\d+|rule_score|ohlcv)\b/g,'evidenza tecnica').replace(/ ([1-4])\) /g,'</p><p><b>$1)</b> ');
 const main=$('main'),storage='lume-layout-v1';let latest=null;
 const tutor=document.createElement('section');tutor.className='panel';tutor.id='tutor';tutor.innerHTML=`<div class="panel-head"><div><div class="eyebrow">LEGGI I SEGNALI, POI DECIDI</div><h2>Orientamento dei segnali</h2></div></div><p>0% = orientamento vendita · 50% = equilibrio / attesa · 100% = orientamento acquisto. È una sintesi dei segnali, <b>non la probabilità di guadagnare</b> e non un ordine.</p><p id="tutor-status" role="status"></p><div id="all-barometers" class="tutor-grid"></div><details><summary>? Come leggere il barometro</summary><p>Si parte da 50. Si aggiunge metà dei punti BUY e si sottrae metà dei punti SELL: per esempio BUY 60 e SELL 20 danno 70%. Non significa che salirà nel 70% dei casi. Il valore può orientarsi verso BUY mentre il verdetto resta HOLD: mancano ancora conferme o la soglia richiesta. Vendere ha senso solo se possiedi la quantità, non significa aprire uno short.</p><p>Domande da porti: quanto posso perdere? Quale segnale smentirebbe l’idea? Sto seguendo il piano o inseguendo un movimento appena avvenuto?</p></details>`;
 main.insertBefore(tutor,$('#desk'));
 const pin=document.createElement('button');pin.type='button';pin.className='button button-secondary';pin.id='pin-chart';pin.textContent='📌 Grafico sempre visibile';$('#desk-chart').before(pin);
 const floating=document.createElement('aside');floating.id='floating-chart';floating.hidden=true;floating.setAttribute('aria-label','Grafico sempre visibile');floating.innerHTML='<div><strong>Grafico del ticket</strong><button type="button" aria-label="Chiudi grafico fissato">×</button></div><div id="floating-chart-content"></div><small>Stessa coppia e stesso timeframe del ticket. Ridimensionabile dall’angolo.</small>';document.body.append(floating);
 const updateChart=()=>{$('#floating-chart-content').innerHTML=$('#desk-chart').outerHTML.replace('id="desk-chart"','')+'<p>'+escape($('#desk-status').textContent)+'</p>';};
 const setPin=on=>{floating.hidden=!on;pin.textContent=on?'Rimuovi grafico fissato':'📌 Grafico sempre visibile';try{localStorage.setItem('orbit-chart-pinned',String(on));}catch{}updateChart();};
 pin.onclick=()=>setPin(floating.hidden);floating.querySelector('button').onclick=()=>setPin(false);
 new MutationObserver(()=>{if(!floating.hidden)updateChart();}).observe($('#desk-chart'),{childList:true,subtree:true});
 try{if(localStorage.getItem('orbit-chart-pinned')==='true')setPin(true);}catch{}
 function signalWarning(s,d,now=Date.now()){
   const market=s.assets?.find(m=>m.instId===d.instId);
   const times=[d.at,market?.ts,Date.parse(s.snapshotAt)];
   const issues=s.health?.issues??[];
   if(times.some(t=>!Number.isFinite(t)||t>now+5000||now-t>120000)||issues.includes('market_stale'))return 'Dati scaduti o mancanti';
   const bar=market.barMs,closed=market.candles?.at(-1)?.ts+bar;
   if(!Number.isFinite(closed)||!(bar>0)||closed>now||now-closed>bar+120000)return 'Candele da aggiornare';
   const recon=s.last?.status==='reconciliation_required';
   if(!s.available||(!s.health?.ok&&(!issues.length||issues.some(i=>!recon||!['cycle_failed','reconciliation_required'].includes(i)))))return 'Monitor da verificare';
   if(!d.ready||![d.buy,d.sell].every(Number.isFinite))return 'Analisi incompleta';
   return '';
 }
 function barometer(d){
   return d.ready?Math.max(0,Math.min(100,50+(d.buy-d.sell)/2)):null;
 }
 function pacCrossCheck(s,base,now=Date.now()){
   const missing=reason=>({verdict:base,reason});
   if(!s)return missing('In attesa di dati aggiornati da Mercati e tutore. Il PAC usa solo i suoi dati.');
   if(s.mode!=='live')return missing('Il confronto è disponibile nella vista Conto reale. Il PAC usa solo prezzi pubblici e storico.');
   const d=s.decisionSnapshot?.assets?.find(x=>x.instId==='BTC-EUR'),style=s.decisionSnapshot?.style;
   if(!d)return missing('Analisi BTC/EUR assente. Resta il giudizio del PAC.');
   const warning=signalWarning(s,d,now);
   if(warning)return missing(warning+' · resta il giudizio del PAC.');
   const bar=s.assets.find(m=>m.instId===d.instId).barMs;
   if(!['daily','selective'].includes(style)||style!==s.effectiveStyle||bar!==(style==='daily'?3600000:14400000)||
      !['BUY','SELL','HOLD'].includes(d.decision)||![d.profile?.buyThreshold,d.profile?.sellThreshold].every(x=>Number.isFinite(x)&&x>0))
     return missing('Dati tecnici non coerenti con la modalità. Resta il giudizio del PAC.');
   const latest=s.ai?.latest,opinion=latest?.assets?.find(a=>a.instId===d.instId);
   const ai=latest?.style===style&&Number.isFinite(latest.at)&&latest.at<=now+5000&&Number.isFinite(latest.expiresAt)&&latest.expiresAt>now&&
     ['BUY','SELL','HOLD'].includes(opinion?.action)?opinion:null;
   const technicalSell=d.decision==='SELL'||d.sell>=d.profile.sellThreshold;
   const conflict=(technicalSell||ai?.action==='SELL')&&['good','great'].includes(base);
   return {d,style,score:barometer(d),ai,expiry:ai?latest.expiresAt:null,technicalSell,conflict,verdict:conflict?'conflict':base};
 }


 async function refreshTutor(){try{const mode=$('#mode').value,r=await fetch('/api/state?mode='+mode,{cache:'no-store'});if(!r.ok)throw new Error('Stato non disponibile');const s=await r.json();if(mode!==$('#mode').value)return;latest=s;const ai=s.ai,expires=ai?.latest?.expiresAt??0,fresh=expires>Date.now();
   const errors={cli_quota:'limite di utilizzo del servizio raggiunto',cli_auth:'accesso Codex da rinnovare',cli_arguments:'avvio Codex non compatibile',cli_network:'connessione al servizio non riuscita',cli_failed:'servizio Codex terminato con errore',timeout:'tempo massimo superato',invalid_json:'risposta incompleta',invalid_schema:'risposta non valida',source_unavailable:'dati di partenza non disponibili'};const status=ai?.current?.status,states={analyzing:'L’IA sta preparando una nuova spiegazione.',failed:'Ultima richiesta IA fallita: '+(errors[ai?.current?.error]??'errore da verificare'),waiting:'Analista in attesa del prossimo aggiornamento.',unavailable:'Analista senza dati utilizzabili.'};
   $('#tutor-status').textContent=(states[status]??'Analista non disponibile.')+' '+(fresh?'Parere valido fino alle '+new Date(expires).toLocaleTimeString('it-IT')+'.':'Il vecchio parere è scaduto: non è un consiglio attuale.')+(s.effectiveStyle==='selective'?' Long term usa 4H: eventuali richieste di conferma 1H/15m nel testo IA non sono vincoli di questa modalità. ':' ')+'Chiamate oggi '+(ai?.attemptsToday??0)+' / '+(ai?.maxAttempts??24)+'. Fra due chiamate passano almeno 30 minuti; un parere dura 15 minuti, quindi possono esserci intervalli senza parere valido. Le regole si aggiornano indipendentemente.';
   const expanded=new Set([...document.querySelectorAll('#all-barometers details[open]')].map(el=>el.closest('[data-pair]').dataset.pair+':'+[...el.closest('[data-pair]').querySelectorAll('details')].indexOf(el)));
   $('#all-barometers').innerHTML=(s.decisionSnapshot?.assets??[]).map(d=>{const a=ai?.latest?.assets?.find(a=>a.instId===d.instId),value=barometer(d),warning=signalWarning(s,d),stale=!!warning;return `<article class="tutor-card ${stale?'is-stale':''}" data-pair="${escape(d.instId)}"><h3>${escape(d.instId)}</h3><div class="barometer" aria-label="Orientamento dei segnali"><i ${stale||value==null?'hidden':''} style="left:${value??50}%"></i></div><div class="barometer-labels"><span>0 · Vendi</span><span>50 · Attendi</span><span>100 · Compra</span></div><strong>${stale?warning+' · nessun orientamento attuale':value+' su 100 · regole '+escape(d.decision)}</strong>
   ${stale?'<p>Ultimo calcolo disponibile · '+escape(d.decision)+'</p>':'<p>Analisi tecnica delle '+new Date(d.at).toLocaleTimeString('it-IT')+(d.decision==='HOLD'?' · Le regole indicano di attendere.':'')+'</p>'}
   ${s.last?.status==='reconciliation_required'?'<p class="lume-unavailable">Invii del bot sospesi · ordini da verificare.</p>':''}<p>BUY ${d.buy}/${d.profile.buyThreshold}, SELL ${d.sell}/${d.profile.sellThreshold}. ${escape(d.entryConfirmation?.reason??'Valutazione sulle candele 4H chiuse.')}</p><details><summary>? Perché il segnale è qui</summary>${d.contributions.map(c=>`<p><b>${escape(c.name)}</b>: ${c.buy?'favorisce acquisto':c.sell?'favorisce vendita':'non prende posizione'}, peso ${c.weight} punti. ${escape(c.help)}</p>`).join('')}</details>${fresh?'<h4>Il parere del tutore</h4>':'<p class="lume-unavailable">Nessun parere IA attuale.</p><details class="lume-previous"><summary>Ultimo parere · non attuale</summary>'}<p>${prose(a?.reason??'Nessuna spiegazione disponibile per questa coppia.')}</p><p><b>Cosa mi farebbe cambiare idea:</b> ${prose(a?.invalidation??'Attendere una valutazione valida.')}</p><details><summary>Quali rischi sto ignorando?</summary><p>${escape(a?.risks?.join(' · ')??'Nessuna valutazione IA disponibile.')}</p></details>${fresh?'':'</details>'}</article>`;}).join('');document.querySelectorAll('#all-barometers [data-pair]').forEach(card=>card.querySelectorAll('details').forEach((el,i)=>{if(expanded.has(card.dataset.pair+':'+i))el.open=true;}));document.dispatchEvent(new CustomEvent('lume-state',{detail:s}));
  }catch(e){document.dispatchEvent(new CustomEvent('lume-state-error'));$('#tutor-status').textContent='Connessione interrotta: nessun orientamento attuale verificabile.';document.querySelectorAll('.barometer i').forEach(el=>el.hidden=true);document.getElementById("all-barometers").replaceChildren();}}
 window.lumePacCheck=pacCrossCheck; refreshTutor();setInterval(refreshTutor,15000);$('#mode').addEventListener('change',()=>{$('#all-barometers').innerHTML='';refreshTutor();});
})();
