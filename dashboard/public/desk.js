(()=>{'use strict';
 const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=(x,d=5)=>x!=null&&x!==''&&Number.isFinite(Number(x))?Number(x).toLocaleString('it-IT',{maximumFractionDigits:d}):'—';
 let data=null,revision=0,dirty=false,plan='',busy=false,valid=false;
 const ids=['ticket-side','ticket-kind','ticket-amount','ticket-quantity','ticket-entry','ticket-stop','ticket-target','ticket-trail','ticket-activation','ticket-leverage'];
 const value=id=>Number($('#'+id).value),txt=(id,s)=>{$('#'+id).textContent=s;};
 const fresh=()=>data&&Date.now()-data.at<30000&&Date.now()-data.market.ts<60000;
 async function refresh(reset=false){
  const rev=++revision;busy=true;valid=false;$('#ticket-ack').checked=false;summary();
  const selections={mode:$('#mode').value,asset:$('#desk-asset').value,quote:$('#desk-quote').value,product:$('#desk-product').value,style:$('#desk-style').value};
  txt('desk-status','Aggiornamento quotazioni, saldo e analisi…');
  try{const r=await fetch('/api/desk?'+new URLSearchParams(selections),{cache:'no-store',signal:AbortSignal.timeout(20000)});const v=await r.json();if(rev!==revision)return;if(!r.ok)throw new Error(v.error||'Analisi indisponibile');data=v;valid=true;
   if(reset||!dirty){preset();dirty=false;}render();
  }catch(e){if(rev!==revision)return;valid=false;document.dispatchEvent(new Event('lume-desk-invalid'));txt('desk-status','Non disponibile: '+e.message);$('#desk-status').className='negative';}
  finally{if(rev===revision){busy=false;summary();}}
 }
 function preset(){if(!data)return;$('#ticket-entry').value=Number(data.market.ask);$('#ticket-stop').value=data.suggestions.stopPct;$('#ticket-target').value=data.suggestions.targetPct;$('#ticket-trail').value=data.suggestions.trailPct;$('#ticket-ack').checked=false;txt('ticket-suggestion',data.suggestions.reason+' '+data.suggestions.warning);}
 function render(){
  const d=data,derivative=d.product==='xperp';$('#desk-status').className='muted';
  const bars=d.market.candles.slice(-60),lo=Math.min(...bars.map(b=>Number(b.low))),hi=Math.max(...bars.map(b=>Number(b.high))),y=v=>180-(v-lo)/(hi-lo||1)*150;
  $('#desk-chart').innerHTML=bars.map((b,i)=>{const x=55+i*9,color=Number(b.close)>=Number(b.open)?'#64e7bd':'#e8919b';return `<g><title>${esc(new Date(b.ts).toLocaleString('it-IT'))} · O ${b.open} H ${b.high} L ${b.low} C ${b.close}</title><path d="M${x} ${y(Number(b.high))}V${y(Number(b.low))}" stroke="${color}"/><rect x="${x-2.5}" y="${Math.min(y(Number(b.open)),y(Number(b.close)))}" width="5" height="${Math.max(1,Math.abs(y(Number(b.open))-y(Number(b.close))))}" fill="${color}"/></g>`;}).join('')+`<text x="5" y="26" fill="#a8bbd2" font-size="11">${n(hi,3)}</text><text x="5" y="195" fill="#a8bbd2" font-size="11">${n(lo,3)}</text><text x="55" y="221" fill="#a8bbd2" font-size="11">${esc(d.market.instId)} · ${d.style==='daily'?'1H':'4H'} · ${esc(d.quote)}</text>`;
  txt('desk-chart-label','Ultime 60 candele chiuse della coppia selezionata. Verde: chiusura sopra apertura; rosa: chiusura sotto apertura. Passa sul grafico per i valori.');
  txt('desk-status',`${d.market.instId} · candele ${d.style==='daily'?'1H + contesto 4H / conferma 15m':'4H · orizzonte giorni/settimane'} · saldo letto alle ${new Date(d.at).toLocaleTimeString('it-IT')} · aggiornamento ogni 15 s`);
  $('#desk-wallet').innerHTML=d.wallet.map(w=>`<div><small>Disponibile OKX · ${esc(w.ccy)}</small><strong>${n(w.available,8)}</strong></div>`).join('')+'<div><small>BTC personali · Funding</small><strong>Esclusi dal ticket</strong></div>';
  const v=d.decision;$('#desk-votes').innerHTML=`<div><small>Regole · acquisto</small><strong class="positive">${v.buy} / ${v.profile.buyThreshold}</strong></div><div><small>Regole · vendita</small><strong class="negative">${v.sell} / ${v.profile.sellThreshold}</strong></div><div><small>Esito attuale</small><strong>${esc(v.decision)}</strong></div>`;
  txt('desk-reason',v.reason+(d.confirmation?' · '+d.confirmation.reason:'')+' · Supporto recente '+n(d.suggestions.support)+' / resistenza '+n(d.suggestions.resistance)+' '+d.quote);
  const latest=d.ai?.latest,a=latest?.assets?.find(x=>x.instId===$('#desk-asset').value+'-EUR'),expired=!latest||Date.now()>latest.expiresAt;
  $('#desk-ai').innerHTML=`<div><b>Parere IA ${expired?'· SCADUTO / INDISPONIBILE':esc(a?.action??'—')}</b><p>${esc(a?.reason??'Nessun parere disponibile.')}</p><small>${esc(d.ai.contextNote)} ${expired?'Non usare il vecchio parere come conferma attuale.':''}</small></div>`;
  lumeRenderPatterns($('#desk-patterns'),v.scan.found.slice(0,6).map(p=>`<article data-pattern-id="${esc(p.id)}" class="pattern-item"><strong>${esc(p.name)}</strong><span class="pill ${p.active?'':'off'}">${p.active?'Contribuisce al voto':'Non attivo'}</span><p>${esc(p.meaning)}</p><details><summary>Capire questo pattern, passo per passo</summary>${lumePatternHelp(p)}</details></article>`).join(''));
  $('#desk-metrics').innerHTML=d.analyses.map(a=>`<article class="desk-metric"><div><strong>${esc(a.name)}</strong><span class="pill ${a.vote==='BUY'?'':a.vote==='SELL'?'warn':'off'}">${esc(a.vote)}</span></div><p>${a.status==='calculated'?(typeof a.value==='object'?'Valori: '+Object.entries(a.value).map(([k,v])=>esc(k)+' '+n(v)).join(' · '):typeof a.value==='boolean'?(a.value?'Sì':'No'):n(a.value,6)):'Non disponibile'} · Peso ${a.weight}% · BUY +${a.buy} / SELL +${a.sell}</p><details><summary>? Cosa significa</summary><p>${esc(a.help)}</p><small>${esc(a.note)}</small></details></article>`).join('')+v.contributions.filter(c=>c.id>25).map(c=>`<article class="desk-metric"><strong>${esc(c.name)}</strong><p>Peso ${c.weight}% · BUY +${c.buy} / SELL +${c.sell}</p><details><summary>? Cosa significa</summary><p>${esc(c.help)}</p></details></article>`).join('');
  $('#desk-metrics').insertAdjacentHTML('afterbegin',(d.technical??[]).map(t=>`<article class="desk-metric"><strong>${esc(t.name)}</strong><p>${esc(t.value)} · ${esc(t.interpretation)}</p><details><summary>? Spiegazione per iniziare</summary><p>${esc(t.help)}</p><p>Contesto: peso direzionale zero, non modifica automaticamente il voto.</p></details></article>`).join(''));
  $('#leverage-field').hidden=!derivative;$('#desk-quote').disabled=derivative;txt('ticket-currency',derivative?'USDC · nozionale, non margine':d.quote);
  document.dispatchEvent(new CustomEvent('lume-desk',{detail:d}));summary();
 }
 function summary(){
  const action=$('#ticket-side').value,kind=$('#ticket-kind').value,link=$('#ticket-execute');
  const direct=$('#desk-product').value==='spot'&&['limit','bracket'].includes(kind);link.textContent=direct?'Rivedi '+(action==='buy'?'acquisto':'vendita'):(action==='buy'?'APRI ACQUISTO':'APRI VENDITA')+' SU OKX ↗';link.removeAttribute('href');link.classList.add('disabled');link.setAttribute('aria-disabled','true');
  $('#ticket-amount').disabled=action==='sell';$('#ticket-quantity').disabled=action==='buy';
  const explanations={limit:'Invio diretto spot: limite immediato FOK, eseguito interamente oppure annullato. Agli acquisti si allegano stop e obiettivo mostrati nel riepilogo server; alle vendite no.',bracket:'Stop loss: uscita dopo una discesa. Obiettivo: uscita dopo un rialzo. Su OKX verifica che siano collegati alla stessa posizione e che la chiusura cancelli l’altro ordine.', 'trail-sell':'Trailing sell: dopo l’attivazione segue il massimo raggiunto e vende quando il prezzo ritraccia della percentuale scelta. Non garantisce il prezzo di vendita.', 'trail-buy':'Trailing buy: dopo l’attivazione segue il minimo e compra al rimbalzo della percentuale scelta. Il prezzo finale e il costo possono superare quelli attuali: verifica il budget su OKX.'};
  txt('ticket-explanation',explanations[kind]);
  if(!data){txt('ticket-summary','In attesa di dati verificati.');return;}
  const d=data,deriv=d.product==='xperp',entry=value('ticket-entry'),amount=value('ticket-amount'),sl=value('ticket-stop'),tp=value('ticket-target'),trail=value('ticket-trail'),lever=deriv?value('ticket-leverage'):1;
  const step=Number(d.instrument.lotSz),min=Number(d.instrument.minSz),ct=deriv?Number(d.instrument.ctVal):1;
  const qty=action==='buy'?Math.floor(amount/(entry*ct)/step+1e-10)*step:value('ticket-quantity');
  const notional=qty*entry*ct,fee=d.feeBps==null?null:notional*d.feeBps/10000,margin=notional/lever;
  const eurRate=d.settleCcy==='EUR'?1:d.usdcEUR;
  const errors=[];
  if(!valid||busy||!fresh())errors.push('Aggiorna i dati prima di aprire OKX.');
  if(!Number.isFinite(entry)||entry<=0||!Number.isFinite(qty)||qty<=0||qty<min)errors.push('Prezzo o quantità non validi / inferiori al minimo.');
  if(qty>0&&Math.abs(qty/step-Math.round(qty/step))>1e-6)errors.push('Quantità non conforme al lotto '+step+'.');
  if(!Number.isFinite(sl)||sl<=0||sl>5||!Number.isFinite(tp)||tp<=0||tp>100||!Number.isFinite(trail)||trail<=0||trail>5)errors.push('Stop e trailing tra 0,1% e 5%; obiettivo tra 0,1% e 100%.');
  if((kind==='trail-sell'&&action!=='sell')||(kind==='trail-buy'&&action!=='buy'))errors.push('Scegli il lato coerente con il trailing.');
  if($('#ticket-activation').value&&(!Number.isFinite(value('ticket-activation'))||value('ticket-activation')<=0))errors.push('Prezzo di attivazione non valido.');
  if(deriv&&(!Number.isInteger(lever)||lever<1||lever>4))errors.push('Leva massima 4×.');
  if(action==='buy'){
   if(!eurRate)errors.push('Cambio USDC/EUR non disponibile.');
   if(fee==null)errors.push('Commissioni non verificate.');
   if(eurRate&&(notional+(fee??0))*eurRate>d.limits.orderEUR+1e-8)errors.push('Superato il limite per ordine di '+d.limits.orderEUR+' EUR equivalenti.');
   const available=Number(d.wallet.find(w=>w.ccy===d.settleCcy)?.available??0);
   if((deriv?margin:notional)+(fee??0)>available)errors.push('Saldo disponibile insufficiente.');
   if(deriv&&eurRate&&(margin+2*(fee??0))*eurRate>25)errors.push('Margine e commissioni superano 25 EUR.');
   if(deriv&&d.positions.length)errors.push('Ci sono posizioni a leva: verificare su OKX il margine aggregato prima di una nuova bozza.');
  }else{
   if(!deriv&&$('#desk-asset').value==='BTC')errors.push('Vendita BTC esclusa per proteggere l’accumulo personale.');
   const available=deriv?Math.max(0,Number(d.positions.find(p=>p.instId===d.market.instId)?.size??0)):Number(d.wallet.find(w=>w.ccy===$('#desk-asset').value)?.available??0);
   if(qty>available)errors.push('Quantità superiore al saldo / posizione long disponibile.');
  }
  const stop=entry*(1-sl/100),target=entry*(1+tp/100),loss=notional*sl/100+(fee??0)*2;
  $('#ticket-summary').innerHTML=`<div><span>Quantità ${deriv?'contratti':'crypto'}</span><b>${n(qty,10)}</b></div><div><span>Nozionale stimato</span><b>${n(notional,4)} ${esc(d.quote)}</b></div>${deriv?`<div><span>Margine stimato · isolato ${lever}×</span><b>${n(margin,4)} USDC*</b></div>`:''}<div><span>Stop / obiettivo</span><b>${n(stop)} / ${n(target)} ${esc(d.quote)}</b></div><div><span>Commissione per lato stimata</span><b>${fee==null?'Non verificata':n(fee,4)+' '+esc(d.settleCcy)}</b></div><div><span>Perdita allo stop stimata, con due fee</span><b>${n(loss,4)} ${esc(d.quote)}</b></div><small>${deriv?'*Stima indicativa assumendo USD ≈ USDC; il margine e il funding effettivi sono quelli mostrati da OKX. ':''}Gap e slippage possono peggiorare la perdita. Spot diretto: stop e obiettivo saranno allegati agli acquisti e verificati separatamente. Leva e trailing: inseriscili su OKX.</small>`;
  plan=`LUME — BOZZA, NON ORDINE\n${d.market.instId} · ${action.toUpperCase()} · ${kind}\nOrizzonte: ${d.style==='daily'?'Daily':'Long term'}\nQuantità: ${qty} ${deriv?'contratti':$('#desk-asset').value}\nPrezzo riferimento/limite: ${entry} ${d.quote}\nStop: ${stop} (${sl}%)\nObiettivo: ${target} (${tp}%)\nTrailing: ${trail}% · attivazione ${$('#ticket-activation').value||'da definire su OKX'}\n${deriv?'Margine ISOLATO, leva '+lever+'x, chiusure reduce-only; BTC personali esclusi.\n':''}Nozionale stimato: ${notional} ${d.quote}\n${deriv?'Margine indicativo USD≈USDC: '+margin+' USDC; tetto aggregato 25 EUR.\n':''}Regole: ${d.decision.decision}. Verificare prezzi, quantità, fee e garanzie su OKX.\nNessun ordine inviato da LUME.`;
  txt('ticket-errors',errors.join(' '));$('#ticket-copy').disabled=errors.length>0;
  if(!errors.length&&$('#ticket-ack').checked){if(!direct)link.href=d.exchangeUrl;else link.href='#manual-review';link.classList.remove('disabled');link.setAttribute('aria-disabled','false');}
 }
 for(const id of ids)$('#'+id).addEventListener('input',()=>{dirty=true;$('#ticket-ack').checked=false;summary();});
 $('#ticket-ack').addEventListener('change',summary);
 $('#ticket').addEventListener('submit',e=>e.preventDefault());
 $('#ticket-suggest').addEventListener('click',()=>{if(data&&fresh()){preset();dirty=true;summary();}});
 $('#ticket-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(plan);txt('ticket-suggestion','Piano copiato. Inseriscilo e verifica i valori su OKX.');}catch{txt('ticket-suggestion','Copia non disponibile nel browser: seleziona i valori del riepilogo.');}});
 $('#ticket-execute').addEventListener('click',e=>{summary();if($('#ticket-execute').getAttribute('aria-disabled')==='true'){e.preventDefault();return;}if($('#desk-product').value==='spot'&&['limit','bracket'].includes($('#ticket-kind').value)){e.preventDefault();document.dispatchEvent(new CustomEvent('orbit-manual-review',{detail:{mode:$('#mode').value,ticket:{asset:$('#desk-asset').value,quote:$('#desk-quote').value,product:'spot',style:$('#desk-style').value,side:$('#ticket-side').value,kind:$('#ticket-kind').value,amount:$('#ticket-amount').value,quantity:$('#ticket-quantity').value,entry:$('#ticket-entry').value,stop:$('#ticket-stop').value,target:$('#ticket-target').value}}}));}else{txt('ticket-suggestion','Apri OKX e conferma lì. ORBIT non ha inviato alcun ordine.');}});
 for(const id of ['desk-asset','desk-quote','desk-product'])$('#'+id).addEventListener('change',()=>{data=null;document.dispatchEvent(new Event('lume-desk-invalid'));dirty=false;$('#ticket-quantity').value='';refresh(true);});
 $('#desk-style').addEventListener('change',async()=>{document.dispatchEvent(new Event('lume-desk-invalid'));
  try{const r=await fetch('/api/state?mode='+$('#mode').value),s=await r.json();const save=await fetch('/api/control?mode='+$('#mode').value,{method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':s.controlToken},body:JSON.stringify({action:'style',style:$('#desk-style').value})});if(!save.ok)throw new Error('Cambio non salvato');refresh(true);}catch(e){txt('desk-status',e.message);}
 });
 document.addEventListener('orbit-style',e=>{$('#desk-style').value=e.detail;refresh(true);});
 $('#mode').addEventListener('change',()=>{data=null;valid=false;document.dispatchEvent(new Event('lume-desk-invalid'));refresh(true);});$('#desk-refresh').addEventListener('click',()=>refresh());
 async function start(){try{const r=await fetch('/api/state?mode='+$('#mode').value),s=await r.json();$('#desk-style').value=s.requestedStyle??s.effectiveStyle??'daily';}catch{}await refresh(true);}
 let history=null,historyBusy=false;
 async function purchases(){if(historyBusy)return;historyBusy=true;$('#purchases-refresh').disabled=true;const mode=$('#mode').value;
  try{const r=await fetch('/api/purchases?mode='+mode,{cache:'no-store',signal:AbortSignal.timeout(25000)});const v=await r.json();if(mode!==$('#mode').value)return;if(!r.ok)throw new Error(v.error||'Storico non disponibile');history=v;
   txt('purchases-status',(v.error?'Aggiornamento fallito: '+v.error+'. Dati archiviati al ':'Archiviato sul PC · ultima sincronizzazione ')+(v.syncedAt?new Date(v.syncedAt).toLocaleString('it-IT'):'mai')+(v.truncated?' · Primo blocco di 1000 eseguiti: storico parziale.':''));
   txt('purchases-method',v.methodology);txt('purchases-scope',v.scope);
   const previous=$('#purchases-pair').value;$('#purchases-pair').innerHTML=v.groups.map(g=>`<option>${esc(g.instId)}</option>`).join('');if(v.groups.some(g=>g.instId===previous))$('#purchases-pair').value=previous;renderHistory();
  }catch(e){txt('purchases-status',e.message+' · Nessun dato inventato.');}finally{historyBusy=false;$('#purchases-refresh').disabled=false;}
 }
 function renderHistory(){
  const g=history?.groups.find(g=>g.instId===$('#purchases-pair').value);
  if(!g){$('#purchases-cards').innerHTML='<p>Nessun acquisto disponibile nello storico restituito da OKX.</p>';$('#purchases-table').innerHTML='';$('#purchases-chart').innerHTML='';return;}
  const quoteFresh=Number.isFinite(g.quoteAt)&&Date.now()-g.quoteAt>=-5000&&Date.now()-g.quoteAt<60000;
  const residualKnown=!g.incompleteInventory&&!g.unconvertedFee;
  const residualValue=quoteFresh&&residualKnown?g.remaining*g.bid:null;
  const unrealized=residualValue==null?null:residualValue-g.remainingCost;
  const signed=v=>(v>0?'+':'')+n(v,2);
  const cards=[['Hai speso per comprare',g.unconvertedFee?'Fee da convertire':n(g.costWithFees,2)+' '+g.quote],['Prezzo medio pagato (fee incluse)',g.averageBuyWithFees==null?'Non calcolabile':n(g.averageBuyWithFees,6)+' '+g.quote],['Prezzo ora (bid)',quoteFresh?n(g.bid,6)+' '+g.quote:'Prezzo non aggiornato'],['Valore residuo stimato',residualValue==null?'Non calcolabile':n(residualValue,2)+' '+g.quote],['Guadagno / perdita sul residuo',unrealized==null?'Non calcolabile':signed(unrealized)+' '+g.quote+(g.remainingCost>0?' · '+signed(unrealized/g.remainingCost*100)+'%':'')],['Risultato delle vendite registrate',g.realized==null?'Storico incompleto':signed(g.realized)+' '+g.quote]];
  $('#purchases-cards').innerHTML=cards.map(([a,b])=>`<div><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`).join('');
  const rows=history.rows.filter(r=>r.instId===g.instId);
  const groupKind=$('#purchases-group').value,items=g.performance?.[groupKind]??[];
  txt('purchases-result-note','La tabella confronta ogni acquisto originale con il prezzo attuale: quanto varrebbe SE fosse ancora interamente posseduto. Non sommare questi risultati al residuo sopra: eventuali vendite sono già considerate nel residuo con il costo medio mobile. Fee di acquisto incluse quando convertibili; fee di vendita futura escluse. '+(history.error?'Sincronizzazione fallita: potrebbero mancare operazioni recenti. ':'')+(quoteFresh?'Prezzo letto alle '+new Date(g.quoteAt).toLocaleTimeString('it-IT')+'.':'Prezzo attuale non disponibile: risultato nascosto.'));
  $('#purchases-table').innerHTML='<table><caption>Acquisti '+esc(g.instId)+' · '+items.length+' righe · importi in '+esc(g.quote)+'</caption><thead><tr><th>Quando</th><th>Cosa / quantità netta</th><th>Prezzo pagato medio</th><th>Spesa con fee</th><th>Valore oggi*</th><th>Guadagno / perdita*</th></tr></thead><tbody>'+items.map(r=>{const valid=quoteFresh&&r.pnl!=null;return '<tr><td>'+esc(new Date(r.at).toLocaleString('it-IT',{timeZone:'Europe/Rome'}))+(r.lastAt!==r.at?'<br>fino al '+esc(new Date(r.lastAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'})):'')+'<br><small>'+r.count+' eseguito/i</small></td><td><b>'+esc(r.asset)+'</b><br>'+n(r.netQty,10)+'</td><td>'+n(r.average,6)+' '+esc(r.quote)+'<br><small>prima delle fee</small></td><td>'+(r.unknownFee?'Fee da convertire':n(r.cost,2)+' '+esc(r.quote))+'</td><td>'+(valid?n(r.value,2)+' '+esc(r.quote):'Non disponibile')+'</td><td class="'+(valid?(r.pnl>=0?'positive':'negative'):'')+'"><b>'+(valid?signed(r.pnl)+' '+esc(r.quote):'Non calcolabile')+'</b><br>'+(valid?signed(r.pct)+'%':'')+'</td></tr>';}).join('')+'</tbody></table><p>*Confronto ipotetico sulla quantità acquistata originale, non profitto realizzato. EUR e USDC non vengono sommati.</p><details><summary>Vedi anche le vendite registrate</summary>'+rows.filter(r=>r.side==='sell').map(r=>'<p>'+esc(new Date(r.at).toLocaleString('it-IT'))+' · venduti '+n(r.qty,10)+' a '+n(r.price,6)+' '+esc(g.quote)+'</p>').join('')+'</details>';
  let qty=0,spent=0;const points=rows.filter(r=>r.side==='buy').sort((a,b)=>a.at-b.at).map(r=>{qty+=Number(r.qty);spent+=Number(r.qty)*Number(r.price);return {t:r.at,p:Number(r.price),avg:spent/qty};});
  if(!points.length){$('#purchases-chart').innerHTML='';return;}
  const lo=Math.min(...points.flatMap(p=>[p.p,p.avg]))*.995,hi=Math.max(...points.flatMap(p=>[p.p,p.avg]))*1.005;
  const x=i=>points.length===1?400:65+i*670/(points.length-1),y=v=>145-(v-lo)/(hi-lo||1)*115;
  $('#purchases-chart').innerHTML=`<text x="8" y="26" fill="#a7bad1" font-size="12">${n(hi,2)}</text><text x="8" y="146" fill="#a7bad1" font-size="12">${n(lo,2)}</text><path d="${points.map((p,i)=>`${i?'L':'M'}${x(i)} ${y(p.avg)}`).join(' ')}" fill="none" stroke="#64e7bd" stroke-width="2"/>${points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.p)}" r="4" fill="#88bfff"><title>${esc(new Date(p.t).toLocaleString('it-IT'))} · prezzo ${n(p.p,5)} · media ${n(p.avg,5)}</title></circle>`).join('')}<text x="65" y="180" fill="#a7bad1" font-size="12">${esc(new Date(points[0].t).toLocaleDateString('it-IT'))}</text><text x="650" y="180" fill="#a7bad1" font-size="12">${esc(new Date(points.at(-1).t).toLocaleDateString('it-IT'))}</text>`;
 }
 $('#purchases-group').addEventListener('change',renderHistory);$('#purchases-pair').addEventListener('change',renderHistory);$('#purchases-refresh').addEventListener('click',purchases);
 $('#mode').addEventListener('change',()=>{history=null;$('#purchases-cards').innerHTML='';$('#purchases-table').innerHTML='';$('#purchases-chart').innerHTML='';purchases();});
 start();purchases();setInterval(()=>{if(history)renderHistory();},15000);setInterval(purchases,60000);setInterval(()=>{if(!busy)refresh();},15000);setInterval(summary,1000);
})();
