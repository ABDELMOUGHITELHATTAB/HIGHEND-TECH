/* HIGHEND TECH | Business intelligence — read-only analytics */
(() => {
"use strict";
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => new Intl.NumberFormat("fr-MA",{style:"currency",currency:"MAD",maximumFractionDigits:2}).format(n);
const num = n => new Intl.NumberFormat("fr-FR").format(n);
const day = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const add = (d,n) => {const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const midnight = d => new Date(d.getFullYear(),d.getMonth(),d.getDate());
const parse = s => {const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const ranges = {today:"Aujourd’hui",yesterday:"Hier",week:"7 derniers jours",month30:"30 derniers jours",month:"Ce mois",lastmonth:"Mois dernier",days90:"90 derniers jours",year:"Cette année",lastyear:"Année précédente",custom:"Période personnalisée"};
let selected="month", customStart="",customEnd="", generation=0, report=null;
function period(){
 const now=midnight(new Date()), y=now.getFullYear(),m=now.getMonth();
 let a=now,b=add(now,1);
 switch(selected){
 case "yesterday":a=add(now,-1);b=now;break;
 case "week":a=add(now,-6);break;
 case "month30":a=add(now,-29);break;
 case "days90":a=add(now,-89);break;
 case "month":a=new Date(y,m,1);break;
 case "lastmonth":a=new Date(y,m-1,1);b=new Date(y,m,1);break;
 case "year":a=new Date(y,0,1);break;
 case "lastyear":a=new Date(y-1,0,1);b=new Date(y,0,1);break;
 case "custom":if(!customStart||!customEnd||customStart>customEnd)throw Error("Sélectionnez une période valide.");a=parse(customStart);b=add(parse(customEnd),1);break;
 }
 const prev=new Date(a);const days=Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000);
 if(days<1||days>3660)throw Error("La période doit contenir entre 1 et 3660 jours.");
 if(selected==="lastmonth")prev.setMonth(prev.getMonth()-1);
 else if(selected==="lastyear")prev.setFullYear(prev.getFullYear()-1);
 else prev.setDate(prev.getDate()-days);
 return {a,b,prev,days};
}
async function all(make){
 const out=[];const size=500;
 for(let offset=0;;offset+=size){
  const {data,error}=await make().range(offset,offset+size-1);
  if(error)throw error;
  const rows=data||[];out.push(...rows);
  if(rows.length<size)break;
 }
 return out;
}
async function load(db,p){
 const orderQuery=(a,b)=>all(()=>db.from("orders").select("id,order_number,customer_id,status,payment_status,subtotal,discount_total,shipping_fee,total,created_at").gte("created_at",a.toISOString()).lt("created_at",b.toISOString()).order("created_at").order("id"));
 const [orders,previous,products,costs,expenses,variants]=await Promise.all([
 orderQuery(p.a,p.b),orderQuery(p.prev,p.a),
 all(()=>db.from("products").select("id,name,category_id,stock_quantity,low_stock_threshold,status").order("id")),
 all(()=>db.from("product_costs").select("product_id,cost_price").order("product_id")),
 all(()=>db.from("store_expenses").select("id,expense_date,amount").gte("expense_date",day(p.a)).lt("expense_date",day(p.b)).order("id")),
 all(()=>db.from("product_variants").select("id,product_id,sku,stock_quantity,is_active").order("id"))
 ]);
 const items=[];
 for(let i=0;i<orders.length;i+=100){
  const ids=orders.slice(i,i+100).map(o=>o.id);
  items.push(...await all(()=>db.from("order_items").select("id,order_id,product_id,product_name,variant_id,quantity,line_total").in("order_id",ids).order("id")));
 }
 const categories=await all(()=>db.from("categories").select("id,name").order("id"));
 return {p,orders,previous,products,costs,expenses,variants,items,categories};
}
function sum(rows,key){return rows.reduce((a,r)=>a+Number(r[key]||0),0);}
function calc(d){
 const delivered=d.orders.filter(o=>o.status==="delivered"), ids=new Set(delivered.map(o=>o.id));
 const sold=d.items.filter(i=>ids.has(i.order_id)), costMap=new Map(d.costs.map(c=>[c.product_id,Number(c.cost_price)]));
 const missing=sold.filter(i=>!costMap.has(i.product_id));
 const itemOrders=new Set(sold.map(i=>i.order_id));
 const incompleteOrders=delivered.filter(o=>!itemOrders.has(o.id)).length;
 const cost=(missing.length||incompleteOrders)?null:sold.reduce((a,i)=>a+Number(i.quantity)*costMap.get(i.product_id),0);
 const sales=sum(delivered,"total"), merchandise=sum(delivered,"subtotal")-sum(delivered,"discount_total");
 const expenses=sum(d.expenses,"amount"), previousDelivered=d.previous.filter(o=>o.status==="delivered"), prevSales=sum(previousDelivered,"total");
 const customers=new Map();delivered.forEach(o=>{if(o.customer_id)customers.set(o.customer_id,(customers.get(o.customer_id)||0)+1);});
 const products=new Map(d.products.map(p=>[p.id,p])), cats=new Map(d.categories.map(c=>[c.id,c.name]));
 const byProduct=new Map(),byCategory=new Map(),byVariant=new Map();
 const bump=(map,key,label,i)=>{const x=map.get(key)||{label,qty:0,revenue:0};x.qty+=Number(i.quantity);x.revenue+=Number(i.line_total);map.set(key,x);};
 sold.forEach(i=>{
  const p=products.get(i.product_id);
  bump(byProduct,i.product_id||i.product_name,p?.name||i.product_name,i);
  bump(byCategory,p?.category_id||"none",cats.get(p?.category_id)||"Sans catégorie actuelle",i);
  if(i.variant_id)bump(byVariant,i.variant_id,(p?.name||i.product_name)+" · "+i.variant_id.slice(0,8),i);
 });
 const ranked=m=>[...m.values()].sort((a,b)=>b.qty-a.qty);
 const low=d.products.filter(p=>p.status==="active"&&Number(p.stock_quantity)<=Number(p.low_stock_threshold));
 const active=d.products.filter(p=>p.status==="active");
 const inventoryMissing=active.some(p=>!costMap.has(p.id)&&Number(p.stock_quantity)>0);
 const inventory=inventoryMissing?null:active.reduce((a,p)=>a+Number(p.stock_quantity)*(costMap.get(p.id)||0),0);
 const status={};d.orders.forEach(o=>status[o.status]=(status[o.status]||0)+1);
 const buckets=new Map();
 const step=Math.max(1,Math.ceil(d.p.days/45));
 for(let a=d.p.a;a<d.p.b;a=add(a,step))buckets.set(day(a),{label:day(a),sales:0,orders:0});
 d.orders.forEach(o=>{const t=new Date(o.created_at), index=Math.floor((Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())-Date.UTC(d.p.a.getFullYear(),d.p.a.getMonth(),d.p.a.getDate()))/86400000/step);const b=[...buckets.values()][index];if(b){b.orders++;if(o.status==="delivered")b.sales+=Number(o.total);}});
 return {delivered,sold,cost,missing,incompleteOrders,sales,merchandise,expenses,prevSales,previousDelivered,customers,low,inventory,status,buckets:[...buckets.values()],top:ranked(byProduct),cats:ranked(byCategory),variants:ranked(byVariant)};
}
const change=(current,previous)=>previous?((current-previous)/previous*100).toFixed(1)+" % vs période précédente":"Comparaison indisponible (base nulle)";
const card=(label,value,note)=>'<div class="bi-kpi"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span>'+esc(note)+'</span></div>';
const panel=(title,body)=>'<section class="bi-panel"><h3>'+esc(title)+'</h3>'+body+'</section>';
const list=(rows)=>rows.length?rows.slice(0,8).map(x=>'<div class="bi-row"><span>'+esc(x.label)+'</span><b>'+num(x.qty)+' u. · '+money(x.revenue)+'</b></div>').join(""):'<p>Aucune donnée.</p>';
function chart(buckets,key){
 const w=640,h=190,pad=18,max=Math.max(1,...buckets.map(b=>b[key]));
 const points=buckets.map((b,i)=>({x:pad+(w-2*pad)*(buckets.length===1?0.5:i/(buckets.length-1)),y:h-pad-(h-2*pad)*b[key]/max,b}));
 const line=points.map(p=>p.x.toFixed(1)+","+p.y.toFixed(1)).join(" ");
 const id="bi-gradient-"+key;
 const area=points.length>1?'<polygon points="'+points[0].x+','+(h-pad)+' '+line+' '+points.at(-1).x+','+(h-pad)+'" fill="url(#'+id+')"/>':"";
 return '<div class="bi-plot"><div class="bi-axis"><span>'+esc(key==="sales"?money(max):num(max))+'</span><span>0</span></div><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Évolution par période" preserveAspectRatio="none"><defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="var(--blue2)" stop-opacity=".32"/><stop offset="100%" stop-color="var(--blue2)" stop-opacity=".02"/></linearGradient></defs>'+[0,.25,.5,.75,1].map(v=>'<line x1="'+pad+'" x2="'+(w-pad)+'" y1="'+(pad+v*(h-2*pad))+'" y2="'+(pad+v*(h-2*pad))+'" stroke="var(--line)" stroke-dasharray="4 5"/>').join("")+area+'<polyline points="'+line+'" fill="none" stroke="var(--blue2)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>'+points.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="4" fill="var(--gold)" tabindex="0"><title>'+esc(p.b.label+" · "+(key==="sales"?money(p.b[key]):num(p.b[key])))+'</title></circle>').join("")+'</svg></div><div class="bi-plot-labels"><span>'+esc(buckets[0]?.label||"")+'</span><span>'+esc(buckets.at(-1)?.label||"")+'</span></div>';
}
function ranking(rows){
 if(!rows.length)return '<p class="bi-muted">Aucune donnée pour cette période.</p>';
 const max=Math.max(1,...rows.map(r=>r.qty));
 return rows.slice(0,8).map((r,i)=>'<div class="bi-rank"><div class="bi-rank-head"><span><em>'+String(i+1).padStart(2,"0")+'</em> '+esc(r.label)+'</span><b>'+num(r.qty)+' u.</b></div><div class="bi-track"><i style="width:'+Math.max(0,r.qty/max*100)+'%"></i></div><small>'+money(r.revenue)+'</small></div>').join("");
}
function rankingAll(rows){return rows.map(r=>'<div class="bi-row"><span>'+esc(r.label)+'</span><b>'+num(r.qty)+' u. · '+money(r.revenue)+'</b></div>').join("");}
function statusBreakdown(status){
 const names={pending:"Nouveau",confirmed:"Confirmé",processing:"Préparation",shipped:"Expédié",delivered:"Livré",cancelled:"Annulé",returned:"Retourné"};
 const total=Object.values(status).reduce((a,b)=>a+b,0);
 return total?Object.entries(status).map(([k,v])=>'<div class="bi-rank"><div class="bi-rank-head"><span>'+esc(names[k]||k)+'</span><b>'+num(v)+' · '+(v/total*100).toFixed(0)+' %</b></div><div class="bi-track"><i style="width:'+(v/total*100)+'%"></i></div></div>').join(""):'<p>Aucune commande.</p>';
}
function draw(root,d){
 const x=calc(d), diff=x.prevSales?((x.sales-x.prevSales)/x.prevSales*100).toFixed(1)+" % vs période précédente":"Comparaison indisponible (base nulle)";
 const profit=x.cost===null?null:x.merchandise-x.cost;
 const net=profit===null?null:profit-x.expenses;
 const paid=sum(d.orders.filter(o=>o.payment_status==="paid"&&o.status!=="returned"&&o.status!=="cancelled"),"total");
 const pending=(x.status.pending||0)+(x.status.confirmed||0)+(x.status.processing||0)+(x.status.shipped||0);
 const fmt=v=>v===null?"Indisponible":money(v);
 root.innerHTML='<div class="bi-kpis">'+
 card("Total livré (TTC, livraison incluse)",money(x.sales),diff)+
 card("Commandes",num(d.orders.length),change(d.orders.length,d.previous.length)+" · "+num(x.delivered.length)+" livrées")+
 card("Panier moyen livré",x.delivered.length?money(x.sales/x.delivered.length):"—","Total livré / commandes livrées")+
 card("Articles livrés",num(sum(x.sold,"quantity")),num(pending)+" commandes en cours")+
 card("Paiements marqués payés",money(paid),"Hors annulations et retours · non remboursés")+
 card("Marge brute estimée",fmt(profit),x.incompleteOrders?"Commandes sans articles : "+x.incompleteOrders:x.missing.length?"Coûts manquants : "+x.missing.length+" lignes":"Ventes articles nettes − coûts actuels")+
 card("Résultat estimé",fmt(net),"Marge brute − charges saisies ; hors frais de livraison facturés")+
 card("Marge estimée",profit===null||!x.merchandise?"—":(profit/x.merchandise*100).toFixed(1)+" %","Marge brute / ventes articles nettes")+
 card("Clients récurrents",num([...x.customers.values()].filter(n=>n>1).length),"Au moins 2 livraisons sur la période, avec ID client")+
 card("Stock faible",num(x.low.length),"Produits actifs au seuil ou en dessous")+
 card("Valeur du stock",fmt(x.inventory),"Stock actif × coût actuel")+
 card("Charges saisies",money(x.expenses),"Selon la date de dépense")+'</div>'+
 '<div class="bi-grid">'+panel("Ventes livrées · évolution",chart(x.buckets,"sales"))+panel("Commandes · évolution",chart(x.buckets,"orders"))+
 panel("Produits les plus vendus",ranking(x.top)+(x.top.length>8?'<details><summary>Voir tous les produits</summary>'+rankingAll(x.top.slice(8))+'</details>':""))+panel("Catégories · unités et ventes",ranking(x.cats))+
 panel("Variantes · unités et ventes",ranking(x.variants))+panel("Statuts des commandes",statusBreakdown(x.status))+
 panel("Alertes de stock actuelles",x.low.slice(0,12).map(p=>'<div class="bi-row"><span>'+esc(p.name)+'</span><b>'+num(p.stock_quantity)+' / seuil '+num(p.low_stock_threshold)+'</b></div>').join("")||"<p>Aucune alerte.</p>")+
 '</div><details class="bi-panel"><summary>Commandes de la période · détail</summary>'+d.orders.map(o=>'<div class="bi-row"><span>#'+esc(o.order_number)+' · '+esc(o.status)+'</span><b>'+money(Number(o.total))+'</b></div>').join("")+'</details>'+
 '<p class="bi-muted">Les dates sont celles de création des commandes, dans le fuseau du navigateur. Les ventes livrées ne prouvent pas l’encaissement. Les coûts sont les coûts actuels, pas des coûts historiques. Les charges et coûts de transport ne sont complets que s’ils ont été saisis. Catégories et stock : état actuel. Les retours et remboursements partiels ne sont pas détaillés par ce calcul.</p>';
 report={d,x,profit,net,paid};
}
function exportCsv(){
 if(!report)return;
 const {d,x,profit,net,paid}=report;
 const rows=[["Période début",day(d.p.a)],["Période fin",day(add(d.p.b,-1))],["Total livré",x.sales],["Total commandes",d.orders.length],["Livrées",x.delivered.length],["Paiements marqués payés",paid],["Marge brute estimée",profit??"Indisponible"],["Résultat estimé",net??"Indisponible"],["Charges",x.expenses],["Stock faible",x.low.length],["Valeur stock",x.inventory??"Indisponible"],["Total livré période précédente",x.prevSales],["Commandes période précédente",d.previous.length],[],["Produit","Unités","Ventes articles"],...x.top.map(t=>[t.label,t.qty,t.revenue]),[],["Catégorie","Unités","Ventes articles"],...x.cats.map(t=>[t.label,t.qty,t.revenue]),[],["Variante","Unités","Ventes articles"],...x.variants.map(t=>[t.label,t.qty,t.revenue]),[],["Date / début du groupe","Commandes","Total livré"],...x.buckets.map(b=>[b.label,b.orders,b.sales]),[],["Statut","Commandes"],...Object.entries(x.status)];
 const cell=v=>{let s=String(v??"");if(typeof v==="string"&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const blob=new Blob(["\ufeff"+rows.map(r=>r.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="highend-analytics-"+day(d.p.a)+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function mount(db){
 const root=document.querySelector("#bi-root");if(!root||!db)return;
 const ticket=++generation;report=null;
 const now=day(new Date());if(!customStart)customStart=now;if(!customEnd)customEnd=now;
 root.innerHTML='<div class="bi-tools"><label>Période <select id="bi-range">'+Object.entries(ranges).map(([k,v])=>'<option value="'+k+'" '+(k===selected?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>'+
 (selected==="custom"?'<label>Du <input id="bi-start" type="date" value="'+esc(customStart)+'"></label><label>Au <input id="bi-end" type="date" value="'+esc(customEnd)+'"></label><button id="bi-apply">Appliquer</button>':"")+
 '<button id="bi-export" disabled>Exporter CSV</button><button id="bi-print" disabled>Imprimer</button></div><div id="bi-body" aria-live="polite">Chargement des analyses…</div>';
 const body=root.querySelector("#bi-body");
 root.querySelector("#bi-range").onchange=e=>{selected=e.target.value;mount(db);};
 if(selected==="custom")root.querySelector("#bi-apply").onclick=()=>{customStart=root.querySelector("#bi-start").value;customEnd=root.querySelector("#bi-end").value;mount(db);};
 try{
  const p=period(),d=await load(db,p);
  if(ticket!==generation||!root.isConnected)return;
  draw(body,d);
  root.querySelector("#bi-export").disabled=false;root.querySelector("#bi-export").onclick=exportCsv;
  root.querySelector("#bi-print").disabled=false;root.querySelector("#bi-print").onclick=()=>window.print();
 }catch(e){if(ticket===generation&&root.isConnected)body.textContent="Analyses indisponibles : "+(e.message||"Erreur de chargement");}
}
window.HT_BI={mount};
})();
