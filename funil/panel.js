'use strict';
const el=id=>document.getElementById(id);
const names={journal:'Jornal',story:'Advertorial',product:'Produto',cart:'Carrinho',checkout:'Checkout'};
const icons={
  journal:'M4 3h14v18H4z M8 8h6 M8 12h6 M8 16h3 M18 9h3v10q0 2-3 2',
  story:'M5 3h14v18H5z M8 7h8v5H8z M8 16h8',
  product:'M2 12Q12-4 22 12Q12 28 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0',
  cart:'M2 4h3l3 12h11l3-9H6 M10 20a1 1 0 1 1-2 0a1 1 0 1 1 2 0 M19 20a1 1 0 1 1-2 0a1 1 0 1 1 2 0',
  checkout:'M4 20L20 4M6 4h14v14'
};
const fmt=n=>n==null?'—':n.toLocaleString('pt-BR');
const percent=(n,d)=>d?(n/d).toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1}):'—';
const local=(ms,date=false)=>new Date(ms).toLocaleString('pt-BR',{
  timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',...(date?{day:'2-digit',month:'2-digit'}:{})
});
const regions=new Intl.DisplayNames('pt-BR',{type:'region'});
const countryName=code=>code==='XX'?'Não identificado':regions.of(code);
const flag=code=>code==='XX'?'◌':String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0)));
const countryLabel=code=>'<span class="place">'+flag(code)+' '+countryName(code)+'</span>';
const events={journal:'Jornal',story:'Advertorial',product:'Página de produto',cart:'Adição ao carrinho',direct:'Checkout direto',bag:'Checkout pelo carrinho'};
function ranking(){
  const entries=Object.entries(data.byStage[el('geo').value]).sort((a,b)=>b[1]-a[1]);
  const total=entries.reduce((sum,[,n])=>sum+n,0);
  el('countries').innerHTML=entries.map(([code,n])=>
    '<div class="row stat">'+countryLabel(code)+'<small>'+percent(n,total)+'</small><b>'+fmt(n)+'</b></div>'
  ).join('')||'<p>Sem eventos registrados nesta etapa no período.</p>';
}
const stat=(label,value)=>'<div class="row stat"><span>'+label+'</span><b>'+value+'</b></div>';
const start=day=>Date.parse(day+'T00:00:00-03:00');
let data,period='today',busy=false;
function volume(row,key,end){
  const tracked=['cart','checkout'].includes(key);
  if(end<=(tracked?data.since:data.first))return null;
  return key==='checkout'?row.direct+row.bag:row[key];
}
function chart(){
  if(!data)return;
  const key=el('metric').value,week=data.dates.length>1;
  const unit=week?86400000:3600000;
  const bins=data.series.map((row,i)=>{
    const time=start(data.dates[0])+unit*i;
    const label=week?data.dates[i].slice(5).split('-').reverse().join('/'):String(i).padStart(2,'0')+'h';
    return {label,value:time>data.now?null:volume(row,key,time+unit)};
  });
  const max=Math.max(1,...bins.map(x=>x.value));
  el('interval').textContent=week?'Por dia':'Por hora';
  const legend=el('legend');
  const reset=()=>legend.textContent=names[key]+' · '+fmt(volume(data.counts,key,start(data.dates.at(-1))+86400000))+' no período · Brasília';
  reset();
  el('graph').replaceChildren(...bins.map(({label,value},i)=>{
    const button=document.createElement('button');
    const description=label+' · '+names[key]+' · '+fmt(value);
    button.setAttribute('aria-label',description);
    if(value==null)button.className='missing';
    button.innerHTML='<i style="height:'+(value?Math.max(1,value/max*100):0)+'%"></i>'+
      (week||i%4===0?'<small>'+label+'</small>':'');
    button.onfocus=button.onmouseenter=button.onclick=()=>legend.textContent=description;
    button.onblur=button.onmouseleave=reset;
    return button;
  }));
}
let route='all';
const milestones={
  approved:['Vendas aprovadas','M4 12l5 5L20 6'],
  all:['Foram ao checkout','M2 5h20v14H2z M2 10h20 M6 15h4'],
  visits:['Visitaram o site',icons.product],
  product:['Viram o produto','M3 3h9l10 10-9 9L3 12Z M7 7h1v1H7Z'],
  cart:['Adicionaram ao carrinho',icons.cart],
  bag:['Foram ao checkout','M2 5h20v14H2z M2 10h20 M6 15h4'],
  direct:['Foram direto ao checkout',icons.checkout]
};
function drawJourney(){
  const {journey,overview,unique,since,dates}=data;
  const j={...journey,all:overview.ordered,approved:data.approved??null};
  const complete=data.salesComplete;
  el('journeyNote').textContent=route==='all'?'Sessões únicas até o checkout · Vendas aprovadas do período':'Vendas disponíveis apenas na visão geral';
  const available=start(dates.at(-1))+86400000>since;
  const keys=route==='bag'?['visits','product','cart','bag']:['visits','product',route];
  if(route==='all')keys.push('approved');
  const breakdown=el('breakdown');
  breakdown.hidden=route!=='all';
  const parts=[['Total no checkout',unique.checkout],['Só direto',overview.directOnly],['Só via carrinho',overview.bagOnly],['Ambos',overview.both]];
  breakdown.innerHTML=parts.map(([label,n])=>'<div><small>'+label+'</small><b>'+fmt(available?n:null)+'</b></div>').join('');
  const steps=el('stages');
  const summary=el('insight');
  steps.style.setProperty('--steps',keys.length);
  let loss=0,drop='';
  const height=n=>n?Math.max(3,60*n/Math.max(j.visits,j.approved,1)):0;
  steps.innerHTML=keys.map((key,i)=>{
    const n=j[key],next=keys[i+1],last=!next;
    const [title,icon]=milestones[key];
    const pass=last?null:j[next];
    const toSales=next==='approved';
    const ratio=toSales?(complete?percent(pass,unique.checkout):'—'):percent(pass,n);
    const caption=key==='approved'?(n===null?'Sem registro':!complete?'Dias sem registro':j.visits?percent(n,j.visits)+' das visitas':'Aprovadas'):
      j.visits?percent(n,j.visits)+' das visitas':'—';
    if(!last && !toSales && n-pass>loss){
      loss=n-pass;
      drop={visits:'antes de ver o produto',product:next==='cart'?'antes de adicionar ao carrinho':next==='all'?'entre o produto e o checkout':'antes do checkout direto',cart:'entre o carrinho e o checkout'}[key];
    }
    const a=height(n),b=last||pass===null?a:height(pass);
    const band=a?'<path d="M0 '+(60-a)+' H35 C65 '+(60-a)+' 64 '+(60-b)+' 100 '+(60-b)+' V'+(60+b)+' C64 '+(60+b)+' 65 '+(60+a)+' 35 '+(60+a)+' H0Z"/>':'';
    const link=last?'':'<i></i><span class="pass '+(ratio==='—'?'':pass?'ok':'stop')+'" title="'+(toSales?'Vendas divididas pelo total de checkouts únicos':'Passaram para a próxima etapa')+'">'+ratio+'</span>';
    return '<div class="step"><div class="link"><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg></span>'+link+'</div>'+
      '<div class="detail"><strong>'+fmt(available||key==='approved'?n:null)+'</strong><b>'+title+'</b><small>'+caption+'</small></div>'+
      '<svg class="band" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true">'+band+'</svg></div>';
  }).join('');
  summary.textContent=!available?'O período é anterior à coleta de sessões.':!j.visits?'Nenhuma visita registrada neste período.':'';
  if(j.visits){
    summary.innerHTML='<b>'+percent(j[route],j.visits)+'</b> das sessões chegaram ao checkout'+({all:'.',bag:' pelo carrinho.',direct:' direto.'}[route])+
      (loss?' Maior queda '+drop+' ('+fmt(loss)+(loss===1?' sessão).':' sessões).'):'');
  }
  const extra=unique.checkout-overview.ordered;
  if(route==='all' && extra){
    summary.textContent+=' O total inclui '+fmt(extra)+(extra===1?' sessão':' sessões')+' sem visualização prévia do produto registrada no período.';
  }
}
document.querySelectorAll('[data-route]').forEach(btn=>btn.onclick=()=>{
  route=btn.dataset.route;
  document.querySelectorAll('[data-route]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.route===route));
  drawJourney();
});
function render(){
  const {counts,unique,since,dates,now,last,historical,lastCountry,recent}=data;
  const end=start(dates.at(-1))+86400000;
  const live=end>since;
  const total=k=>volume(counts,k,end);
  el('sync').textContent=local(now)+' BRT';
  el('cards').innerHTML=Object.keys(icons).map(k=>{
    const unit={story:'visualizações',journal:'visualizações',product:'visualizações',cart:'adições',checkout:'redirecionamentos'}[k];
    return '<article><div class="row"><span class="ico"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg></span>'+names[k]+'</div><strong>'+fmt(total(k))+'</strong><small>'+unit+'</small></article>';
  }).join('');
  drawJourney();
  chart();
  el('since').textContent='Coleta iniciada em '+local(since,true)+' · Brasília';
  el('rates').innerHTML=stat('Sessões no produto',fmt(live?unique.product:null))+
    stat('Jornal → produto',percent(data.reached,unique.journal))+
    stat('Produto → checkout',percent(data.converted,unique.product))+
    stat('Checkout direto',fmt(live?counts.direct:null))+
    stat('Checkout pelo carrinho',fmt(live?counts.bag:null))+
    stat('Último acesso ao produto',last?local(last,true):'—')+
    stat('País do último acesso',lastCountry?countryLabel(lastCountry):'—');
  ranking();
  el('recent').innerHTML=recent.map(({time,stage,country})=>
    '<div class="event"><time>'+local(time,true)+'</time>'+countryLabel(country)+'<span>'+events[stage]+'</span></div>'
  ).join('')||'<p>Sem atividade registrada neste período.</p>';
  el('note').textContent=(historical?'As visualizações incluem o histórico da Vercel. Sessões, países, último acesso e ações só estão disponíveis desde o início da coleta própria. ':!live?'Não há dados disponíveis para este período. ':'')+'Atualização a cada minuto. Horário de Brasília.';
  document.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.period===period));
}
function lock(){
  clearSales();
  el("more").open=false;
  el("hook").open=false;
  el("hookSecret").value="";
  el("hookResult").textContent="";
  clearAds();
  data=null;
  el('tools').hidden=el('dashboard').hidden=true;
  el('login').hidden=false;
  for(const id of ['cards','breakdown','insight','stages','rates','countries','recent','graph','legend','note']) el(id).replaceChildren();
}
async function load(next=period,action){
  if(busy)return;
  busy=true;
  const controls=document.querySelectorAll('button:not(#graph button)');
  controls.forEach(b=>b.disabled=true);
  el('message').textContent='';
  try{
    if(action){
      const auth=await fetch('/api/funil',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)});
      if(auth.status===401){lock();el('message').textContent='Senha incorreta.';return;}
      if(!auth.ok)throw Error();
      if(action.logout){lock();return;}
    }
    const response=await fetch('/api/funil?period='+next,{cache:'no-store'});
    if(response.status===401){lock();return;}
    if(!response.ok)throw Error();
    data=await response.json();
    period=next;
    render();
    if(el("more").open)loadAds();
    loadSales();
    el('login').hidden=true;
    el('tools').hidden=el('dashboard').hidden=false;
  }catch{
    if(!data)lock();
    el('message').textContent=action?.logout?'Não foi possível sair. Tente novamente.':'Não foi possível atualizar os dados. Tente novamente.';
  }finally{
    busy=false;
    controls.forEach(b=>b.disabled=false);
  }
}
el('login').onsubmit=e=>{
  e.preventDefault();
  load('today',{password:el('password').value.trim()});
  el('password').value='';
};
el('refresh').onclick=()=>load();
el('exit').onclick=()=>load(period,{logout:true});
el('metric').onchange=chart;
el('geo').innerHTML=el('metric').innerHTML;
el('geo').onchange=ranking;
document.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>load(b.dataset.period));
setInterval(()=>{if(data&&!document.hidden&&el('editForm').hidden)load();},60000);

let adRequest,ads;
function showAds(){
  const selected=el('campaign').value;
  const row=ads.campaigns.find(c=>c.id===selected)||ads.total;
  const money=n=>n==null?'—':n.toLocaleString('pt-BR',{style:'currency',currency:ads.currency,currencyDisplay:'code'});
  const pairs=[['Investimento',money(row.spend)],['Impressões',fmt(row.impressions)],['Alcance',fmt(row.reach)],
    ['Frequência',fmt(row.frequency)],['Cliques no link',fmt(row.clicks)],['CTR de link',percent(row.clicks,row.impressions)],
    ['CPC de link',money(row.cpc)],['CPM',money(row.cpm)]];
  el('adMetrics').replaceChildren(...pairs.map(([label,value])=>{
    const div=document.createElement('div');
    const title=document.createElement('small'),number=document.createElement('b');
    title.textContent=label;
    number.textContent=value;
    div.append(title,number);
    return div;
  }));
  el('adStatus').textContent=(selected?'Campanha selecionada':'Conta inteira')+' · Fuso da conta '+ads.zone+' · Consulta às '+local(ads.now)+' BRT. Este filtro afeta somente o Meta Ads.';
}
el('campaign').onchange=showAds;
function clearAds(){
  adRequest?.abort();
  ads=null;
  el('campaign').hidden=true;
  el('campaign').replaceChildren();
  el('adMetrics').replaceChildren();
  el('adStatus').textContent='';
}
async function loadAds(){
  const selected=el('campaign').value;
  clearAds();
  const controller=adRequest=new AbortController();
  const status=el('adStatus');
  status.textContent='Consultando a conta de anúncios…';
  try{
    const response=await fetch('/api/funil?source=meta&period='+period,{cache:'no-store',signal:controller.signal});
    if(response.status===401){if(!controller.signal.aborted)lock();return;}
    if(!response.ok)throw Error();
    const result=await response.json();
    if(controller.signal.aborted)return;
    if(result.status==='pending'){
      status.textContent='BM ••••'+result.business+' · Conta ••••'+result.account+' · Aguardando autorização de leitura da Meta.';
      return;
    }
    if(result.status==='auth'){status.textContent='Revise a permissão ads_read e o acesso à conta de anúncios.';return;}
    if(result.status!=='ready')throw Error();
    ads=result;
    const menu=el('campaign');
    menu.add(new Option('Todas as campanhas',''));
    for(const c of ads.campaigns)menu.add(new Option(c.name+' · '+c.id.slice(-4),c.id));
    if(ads.campaigns.some(c=>c.id===selected))menu.value=selected;
    menu.hidden=false;
    showAds();
  }catch{
    if(!controller.signal.aborted)status.textContent='Meta Ads indisponível. O funil do site continua funcionando.';
  }
}
el('more').ontoggle=()=>{if(data&&el('more').open)loadAds();};
let salesController,currentTotal,editingDate;
function clearSales(){
  salesController?.abort();
  el('editForm').hidden=true;
  el('count').value='';
  for(const id of ['approved','ratio','cartTotal','checkoutTotal'])el(id).textContent='—';
  el('salesInfo').textContent='';
}
async function loadSales(){
  clearSales();
  const controller=salesController=new AbortController();
  const status=el('salesInfo');
  const checkouts=data.unique.checkout;
  const live=start(data.dates.at(-1))+86400000>data.since;
  el('checkoutTotal').textContent=live?fmt(checkouts):'—';
  el('cartTotal').textContent=live?fmt(data.unique.cart):'—';
  el('edit').hidden=true;
  status.textContent='Consultando vendas…';
  try{
    const res=await fetch('/api/funil?source=approved&period='+period,{cache:'no-store',signal:controller.signal});
    if(res.status===401 && !controller.signal.aborted){lock();return;}
    if(!res.ok)throw Error();
    const {total,recordedDates,automatic,state}=await res.json();
    if(controller.signal.aborted)return;
    currentTotal=total;
    data.approved=total;
    const monitored=data.dates.filter(d=>start(d)+86400000>data.since);
    const missing=monitored.filter(d=>!recordedDates.includes(d));
    data.salesComplete=monitored.length>0 && !missing.length && recordedDates.length===monitored.length;
    drawJourney();
    el('approved').textContent=fmt(total);
    if(data.salesComplete)el('ratio').textContent=percent(total,checkouts);
    el('edit').hidden=period==='week';
    el('edit').textContent=total===null?'Registrar vendas':'Editar vendas';
    el('hookStatus').textContent=({missing:'Conectar Kango',pending:'Kango · Aguardando aviso assinado',verified:'Kango · Aviso assinado recebido'})[state];
    const source=total===null?'Sem vendas registradas':automatic?'Kango · '+automatic+(total>automatic?' + ajuste manual de '+(total-automatic):''):'Total manual';
    const short=d=>d.slice(5).split('-').reverse().join('/');
    let range=data.dates[0].split('-').reverse().join('/')+' · Brasília';
    if(period==='week'){
      range=monitored.length?'Coleta de '+short(monitored[0])+' a '+short(monitored.at(-1)):'Sem coleta de sessões';
      if(missing.length)range+=' · Sem registro de vendas em '+missing.map(short).join(', ');
      if(recordedDates.some(d=>!monitored.includes(d)))range+=' · Há vendas anteriores à coleta';
    }
    status.textContent=source+' · '+range;
  }catch{
    if(!controller.signal.aborted)status.textContent='Falha ao consultar vendas. Atualize o painel.';
  }
}
el('edit').onclick=()=>{
  editingDate=data.dates[0];
  el('countLabel').textContent='Total de vendas aprovadas em '+editingDate.split('-').reverse().join('/');
  el('count').value=currentTotal??'';
  el('editForm').hidden=false;
  el('count').focus();
};
el('cancel').onclick=()=>{el('editForm').hidden=true;};
el('editForm').onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  const controls=document.querySelectorAll('button');
  controls.forEach(b=>b.disabled=true);
  let saved=false;
  try{
    const response=await fetch('/api/funil?source=approved',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({date:editingDate,count:el('count').valueAsNumber})});
    if(response.status===401){lock();return;}
    if(!response.ok)throw Error();
    saved=true;
  }catch{el('salesInfo').textContent='Não foi possível salvar. Tente novamente.';}
  finally{busy=false;controls.forEach(b=>b.disabled=false);}
  if(saved)await loadSales();
};
el('copyHook').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(document.querySelector('#hook code').textContent);
    el('copyHook').textContent='Copiado';
  }catch{el('hookResult').textContent='Selecione o endereço acima para copiar.';}
};
el('hookForm').onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  const input=el('hookSecret'),result=el('hookResult');
  const controls=document.querySelectorAll('button');
  controls.forEach(b=>b.disabled=true);
  result.textContent='Salvando…';
  try{
    const response=await fetch('/api/funil?source=kango',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({secret:input.value.trim()})});
    if(response.status===401){lock();return;}
    if(!response.ok)throw Error();
    input.value='';
    result.textContent='Segredo salvo. Confirme o endereço na Kango e aguarde o primeiro aviso assinado.';
    await loadSales();
  }catch{result.textContent='Não foi possível salvar. Confira o segredo da Kango.';}
  finally{busy=false;controls.forEach(b=>b.disabled=false);}
};
load();
