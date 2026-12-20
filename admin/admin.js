(() => {
"use strict";
const $ = (s,root=document) => root.querySelector(s);
const $$ = (s,root=document) => [...root.querySelectorAll(s)];
const db = window.HT_SUPABASE;
const state = {user:null,profile:null,page:"overview",products:[],categories:[],orders:[],customers:[],settings:null,sections:[],offers:[],rates:[],expenses:[],items:[],costs:{},theme:localStorage.getItem("ht-admin-theme")||"light",range:"month"};
const labels = {overview:"Vue d’ensemble",orders:"Commandes",products:"Produits",categories:"Catégories",inventory:"Inventaire",customers:"Clients",analytics:"Analyses",storefront:"Page d’accueil",offers:"Promotions",settings:"Paramètres"};
const money = n => new Intl.NumberFormat("fr-MA",{style:"currency",currency:"MAD",maximumFractionDigits:0}).format(Number(n)||0);
const date = v => v ? new Date(v).toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const stamp = v => v ? new Date(v).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}) : "—";
const esc = v => String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = s => String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const statusLabel = s => ({pending:"Nouveau",confirmed:"Confirmé",processing:"En préparation",shipped:"Expédié",delivered:"Livré",cancelled:"Annulé",returned:"Retourné"}[s]||s);
function toast(msg,error=false){const el=document.createElement("div");el.className="toast"+(error?" error":"");el.textContent=msg;$("#toastRoot").append(el);setTimeout(()=>el.remove(),3600);}
function fail(err){console.error(err);toast(err?.message||"Une erreur est survenue.",true);}
function pageHead(kicker,title,desc,actions=""){return '<div class="page-heading"><div><div class="section-kicker">'+kicker+'</div><h1>'+title+'</h1><p>'+desc+'</p></div><div class="heading-actions">'+actions+'</div></div>';}
function btn(text,action,kind="secondary"){return '<button class="btn '+kind+'" data-action="'+action+'">'+text+'</button>';}
function status(s){return '<span class="status '+esc(s)+'">'+esc(statusLabel(s))+'</span>';}
function empty(msg){return '<div class="empty-state"><b>'+esc(msg)+'</b>Aucune donnée disponible pour le moment.</div>';}
async function authStart(){
 if(!db){$("#loginError").textContent="Connexion Supabase indisponible. Rechargez la page.";return;}
 const {data:{session}}=await db.auth.getSession();
 if(session) await enter(session.user);
 else $("#loginScreen").hidden=false;
}
async function enter(user){
 state.user=user;
 const {data:profile,error}=await db.from("profiles").select("full_name,role").eq("id",user.id).maybeSingle();
 if(error) return fail(error);
 if(!profile || profile.role!=="admin"){await db.auth.signOut();$("#loginError").textContent="Ce compte n'a pas les droits administrateur.";$("#loginScreen").hidden=false;return;}
 state.profile=profile;
 $("#userName").textContent=profile.full_name||user.email.split("@")[0];
 $("#loginScreen").hidden=true;$("#app").hidden=false;
 document.body.classList.toggle("dark",state.theme==="dark");
 await loadAll();render();subscribeOrders();
}
async function loadAll(){
 const jobs=[
 db.from("products").select("*,categories(name),product_images(id,image_url,sort_order,is_primary)").order("created_at",{ascending:false}),
 db.from("categories").select("*").order("sort_order"),
 db.from("orders").select("*").order("created_at",{ascending:false}).limit(500),
 db.from("customers").select("*").order("created_at",{ascending:false}).limit(1000),
 db.from("store_settings").select("*").eq("id",1).maybeSingle(),
 db.from("storefront_sections").select("*").order("sort_order"),
 db.from("offers").select("*").order("created_at",{ascending:false}),
 db.from("shipping_rates").select("*").order("city"),
 db.from("store_expenses").select("*").order("expense_date",{ascending:false}).limit(1000),
 db.from("order_items").select("*").limit(5000),
 db.from("product_costs").select("product_id,cost_price"),
 db.from("inventory_movements").select("id",{count:"exact",head:true})
 ];
 const results=await Promise.all(jobs);
 const names=["products","categories","orders","customers","settings","sections","offers","rates","expenses","items","costs","movements"];
 for(let i=0;i<results.length;i++){if(results[i].error){if(["rates","expenses"].includes(names[i])){state[names[i]]=[];continue;}throw results[i].error;}const key=names[i];if(key==="movements"){state.movementsCount=results[i].count||0;continue;}state[key]=key==="costs"?Object.fromEntries((results[i].data||[]).map(x=>[x.product_id,Number(x.cost_price)])):(key==="settings"?results[i].data:(results[i].data||[]));}
 const deliveredIds=new Set(state.orders.filter(o=>o.status==="delivered").map(o=>o.id));
 const ranks={};state.items.forEach(it=>{if(deliveredIds.has(it.order_id))ranks[it.product_id]=(ranks[it.product_id]||0)+Number(it.quantity);});
 const bestIds=new Set(Object.entries(ranks).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]));
 await Promise.all(state.products.map(async p=>{const should=bestIds.has(p.id);if(Boolean(p.is_best_seller)!==should){const upd=await db.from("products").update({is_best_seller:should}).eq("id",p.id);if(!upd.error)p.is_best_seller=should;}}));
 $("#pendingBadge").textContent=state.orders.filter(o=>["pending","confirmed","processing"].includes(o.status)).length;
}
function navigate(page){state.page=page;$("#pageCrumb").textContent=labels[page]||page;$$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));document.body.classList.remove("mobile-nav");render();}
function render(){
 const pages={overview:overviewPage,products:productsPage,categories:categoriesPage,orders:ordersPage,inventory:inventoryPage,customers:customersPage,analytics:analyticsPage,storefront:storefrontPage,offers:offersPage,settings:settingsPage};
 $("#pageContent").innerHTML=(pages[state.page]||overviewPage)();
 bindFilters();
}
function ordersForRange(){
 const now=new Date(), start=new Date(now);
 if(state.range==="day")start.setHours(0,0,0,0);
 else if(state.range==="week")start.setDate(now.getDate()-6);
 else if(state.range==="month")start.setDate(1);
 else if(state.range==="year")start.setMonth(0,1);
 return state.orders.filter(o=>new Date(o.created_at)>=start && o.status==="delivered");
}
function overviewPage(){
 const delivered=state.orders.filter(o=>o.status==="delivered"), revenue=delivered.reduce((n,o)=>n+Number(o.total),0), pending=state.orders.filter(o=>o.status==="pending").length, stock=state.products.reduce((n,p)=>n+Number(p.stock_quantity||0),0), low=state.products.filter(p=>p.status==="active"&&Number(p.stock_quantity)<=Number(p.low_stock_threshold));
 const recent=state.orders.slice(0,6);
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));return d;});
 const daily=days.map(d=>({label:d.toLocaleDateString("fr-FR",{weekday:"short"}),value:delivered.filter(o=>new Date(o.created_at).toDateString()===d.toDateString()).reduce((n,o)=>n+Number(o.total),0)}));
 const max=Math.max(1,...daily.map(x=>x.value));
 return pageHead("CENTRE DE CONTRÔLE","Vue d’ensemble","Votre activité HIGHEND TECH, en un coup d’œil.",'<button class="btn secondary" data-action="refresh">↻ Actualiser</button>')+
 '<div class="stats-grid">'+statCard("Ventes encaissées",money(revenue),"◈","Commandes livrées uniquement")+statCard("Commandes en attente",pending,"▤","À traiter en priorité","gold")+statCard("Produits actifs",state.products.filter(p=>p.status==="active").length,"▦",state.products.length+" références au total")+statCard("Unités en stock",stock,"◫",low.length+" référence(s) en alerte","green")+'</div>'+
 '<div class="grid-two"><section class="panel"><div class="panel-head"><div><h3>Performance des 7 derniers jours</h3><p>Chiffre d’affaires des commandes livrées</p></div><span class="section-kicker">MAD</span></div><div class="chart-wrap">'+daily.map(x=>'<div class="chart-col"><div class="chart-bar" title="'+money(x.value)+'" style="height:'+Math.max(2,x.value/max*100)+'%"></div><span class="chart-label">'+esc(x.label)+'</span></div>').join("")+'</div></section><section class="panel"><div class="panel-head"><div><h3>À surveiller</h3><p>Points nécessitant votre attention</p></div><span class="section-kicker">ALERTES</span></div><div class="alert-list">'+(low.length?low.slice(0,5).map(p=>'<div class="alert-item"><span class="alert-symbol">!</span><div><b>'+esc(p.name)+'</b><small>Stock : '+p.stock_quantity+' · Seuil : '+p.low_stock_threshold+'</small></div></div>').join(""): '<div class="empty-state">Aucune alerte de stock</div>')+'</div></section></div>'+
 '<section class="panel"><div class="panel-head"><div><h3>Commandes récentes</h3><p>Les dernières demandes reçues sur votre boutique</p></div><button class="btn secondary" data-page="orders">Toutes les commandes <span class="ht-arrow" aria-hidden="true"></span></button></div>'+orderRows(recent)+'</section>';
}
function statCard(title,value,icon,foot,tone=""){return '<div class="stat-card" style="--tint:'+(tone==="gold"?"var(--gold)":tone==="green"?"var(--aqua)":"var(--blue)")+'"><div class="stat-top"><span>'+title+'</span><span class="stat-icon">'+icon+'</span></div><div class="stat-value">'+value+'</div><div class="stat-foot">'+foot+'</div></div>';}
function orderRows(rows){if(!rows.length)return empty("Aucune commande pour le moment");return '<div class="order-list">'+rows.map(o=>'<div class="order-row"><div class="order-mark">#'+esc(o.order_number)+'</div><div class="order-main"><b>'+esc(o.customer_name)+'</b><small>'+stamp(o.created_at)+' · '+esc(o.shipping_city)+'</small></div><div class="order-amount">'+money(o.total)+'</div>'+status(o.status)+'</div>').join("")+'</div>';}

function categoriesPage(){
 const navCount=state.categories.filter(c=>c.is_active&&c.is_nav_visible).length;
 const featuredCount=state.categories.filter(c=>c.is_active&&c.is_featured).length;
 const rows=state.categories.map(c=>{
  const productCount=state.products.filter(p=>p.category_id===c.id).length;
  const flags=(c.is_nav_visible?'<span class="cat-chip nav">Barre du haut</span>':'')+(c.is_featured?'<span class="cat-chip featured">À la une</span>':'')+(!c.is_active?'<span class="cat-chip off">Masquée</span>':'');
  return '<tr><td><div class="category-admin-cell">'+(c.image_url?'<img class="category-admin-image" src="'+esc(c.image_url)+'" alt="">':'<span class="category-admin-image icon"><span class="material-symbols-rounded">'+esc(c.icon_name||"category")+'</span></span>')+'<div><b>'+esc(c.name)+'</b><small>/'+esc(c.slug)+'</small></div></div></td><td>'+productCount+' produit(s)</td><td><div class="cat-chip-list">'+(flags||'<span class="cat-chip neutral">Catalogue seulement</span>')+'</div></td><td><span class="status '+(c.is_active?"delivered":"cancelled")+'">'+(c.is_active?"Active":"Inactive")+'</span></td><td><div class="actions"><button class="mini-btn" data-action="edit-category" data-id="'+c.id+'" title="Modifier"><span class="material-symbols-rounded">edit</span></button><button class="mini-btn del" data-action="delete-category" data-id="'+c.id+'" title="Supprimer"><span class="material-symbols-rounded">delete</span></button></div></td></tr>';
 }).join("");
 return pageHead("CATALOGUE","Catégories","Créez autant de catégories que nécessaire et choisissez lesquelles apparaissent dans la navigation et la sélection d’accueil.",btn("+ Ajouter une catégorie","new-category","primary"))+
 '<div class="stats-grid">'+statCard("Catégories",state.categories.length,"◈","Univers enregistrés")+statCard("Barre de navigation",navCount+"/7","⌁","Maximum 7 catégories")+statCard("Catégories phares",featuredCount+"/4","✦","Sélection sur l’accueil")+statCard("Produits classés",state.products.filter(p=>p.category_id).length,"▦","Produits liés à une catégorie")+'</div>'+
 '<div class="category-admin-guidance"><b>Comment ça fonctionne ?</b><span>La première entrée du menu client est toujours « Toutes les catégories ». Vous choisissez ensuite jusqu’à 7 catégories à afficher dans la barre du haut, et jusqu’à 4 catégories phares sur la page d’accueil.</span></div>'+
 '<div class="toolbar"><input id="categorySearchAdmin" placeholder="Rechercher une catégorie…"><select id="categoryFilterAdmin"><option value="">Toutes les catégories</option><option value="nav">Dans la barre du haut</option><option value="featured">Catégories phares</option><option value="inactive">Inactives</option></select></div>'+
 '<div class="table-wrap"><table><thead><tr><th>CATÉGORIE</th><th>PRODUITS</th><th>EMPLACEMENTS</th><th>STATUT</th><th>ACTIONS</th></tr></thead><tbody id="categoryAdminRows">'+(rows||"")+'</tbody></table></div>'+
 (!state.categories.length?empty("Aucune catégorie créée. Ajoutez votre première catégorie pour commencer."):"");
}
function categoryModal(c){
 const edit=!!c;
 const body='<form id="categoryForm"><input type="hidden" name="id" value="'+(c?.id||"")+'"><div class="modal-grid">'+
 '<label class="field full">Titre de la catégorie<input name="name" required maxlength="70" value="'+esc(c?.name||"")+'" placeholder="Ex. Coques & protections"></label>'+
 '<label class="field full">Slug / URL<input name="slug" maxlength="85" value="'+esc(c?.slug||"")+'" placeholder="coques-protections"><small>Identifiant de l’adresse de la page catégorie. Généré depuis le titre si laissé vide.</small></label>'+
 '<label class="field full">Description<textarea name="description" maxlength="300" placeholder="Une courte description présentée dans la page de la catégorie…">'+esc(c?.description||"")+'</textarea></label>'+
 '<label class="field full">Image de la catégorie — Toutes les catégories<input name="image_file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"><small>Image horizontale recommandée. JPG, PNG, WEBP ou AVIF · 5 Mo maximum.</small></label>'+
 '<label class="field full">Ou URL de l’image<input name="image_url" type="url" value="'+esc(c?.image_url||"")+'" placeholder="https://…"></label>'+
 '<label class="field full">Nom de l’icône Google Material Symbols<input name="icon_name" maxlength="50" value="'+esc(c?.icon_name||"category")+'" placeholder="headphones"><small>Écrivez le nom exact de l’icône, par exemple : headphones, bolt, shield, cable ou phone_iphone. <a href="https://fonts.google.com/icons" target="_blank" rel="noopener" style="color:var(--blue2);text-decoration:underline">Ouvrir Google Icons</a>.</small></label>'+
 '<div class="category-icon-preview field full"><span class="material-symbols-rounded" id="categoryIconPreview">'+esc(c?.icon_name||"category")+'</span><small>Aperçu de l’icône utilisée dans « Nos catégories phares »</small></div>'+
 '<label class="field">Ordre général<input name="sort_order" type="number" step="1" value="'+Number(c?.sort_order??(state.categories.length+1)*10)+'"></label>'+
 '<label class="field">Ordre dans la barre<input name="nav_sort_order" type="number" step="1" value="'+Number(c?.nav_sort_order??(state.categories.length+1)*10)+'"></label>'+
 '<label class="field">Ordre dans les catégories phares<input name="featured_sort_order" type="number" step="1" value="'+Number(c?.featured_sort_order??(state.categories.length+1)*10)+'"></label>'+
 '<div class="field full category-checks"><label class="check-row"><input type="checkbox" name="is_nav_visible" '+(c?.is_nav_visible?"checked":"")+'> Afficher dans la barre sous le Header (maximum 7)</label><label class="check-row"><input type="checkbox" name="is_featured" '+(c?.is_featured?"checked":"")+'> Afficher dans « Nos catégories phares » (maximum 4)</label><label class="check-row"><input type="checkbox" name="is_active" '+(c?.is_active!==false?"checked":"")+'> Catégorie active et visible dans « Toutes les catégories »</label></div></div></form>';
 openModal(edit?"Modifier la catégorie":"Créer une catégorie",body,true,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" type="button" id="categorySaveButton">Enregistrer la catégorie</button>');
 const iconInput=$('#categoryForm [name="icon_name"]');
 iconInput?.addEventListener("input",()=>{$("#categoryIconPreview").textContent=iconInput.value.trim()||"category";});
 const saveButton=$("#categorySaveButton");
 saveButton?.addEventListener("click",async()=>{
  const form=$("#categoryForm");
  if(!form||!form.reportValidity())return;
  saveButton.disabled=true;saveButton.textContent="Enregistrement…";
  try{await saveCategory(form);}
  catch(error){fail(error);saveButton.disabled=false;saveButton.textContent="Réessayer";}
 });
}
async function saveCategory(form){
 const f=new FormData(form),id=String(f.get("id")||"")||crypto.randomUUID(),name=String(f.get("name")||"").trim();
 const categorySlug=slug(String(f.get("slug")||"").trim()||name);
 if(!name||!categorySlug)throw new Error("Le titre et le slug sont obligatoires.");
 const nav=!!f.get("is_nav_visible"),featured=!!f.get("is_featured"),active=!!f.get("is_active");
 const linkedProducts=state.products.filter(p=>p.category_id===id).length;
 if(!active&&linkedProducts)throw new Error("Cette catégorie contient "+linkedProducts+" produit(s). Réaffectez ou archivez ces produits avant de désactiver la catégorie.");
 const navCount=state.categories.filter(x=>x.is_active&&x.is_nav_visible&&x.id!==id).length;
 const featuredCount=state.categories.filter(x=>x.is_active&&x.is_featured&&x.id!==id).length;
 if(active&&nav&&navCount>=7)throw new Error("La barre du haut accepte 7 catégories au maximum.");
 if(active&&featured&&featuredCount>=4)throw new Error("La sélection « Nos catégories phares » accepte 4 catégories au maximum.");
 const file=form.querySelector('[name="image_file"]')?.files?.[0];
 if(file&&(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>5*1024*1024))throw new Error("Image invalide : choisissez JPG, PNG, WEBP ou AVIF de 5 Mo maximum.");
 let imageUrl=String(f.get("image_url")||"").trim()||null,uploadedPath=null;
 if(file){
  const ext=(file.name.split(".").pop()||"webp").toLowerCase().replace(/[^a-z0-9]/g,"")||"webp";
  uploadedPath="categories/"+id+"/"+Date.now()+"-"+slug(file.name.replace(/\.[^.]+$/,""))+"."+ext;
  const up=await db.storage.from("category-images").upload(uploadedPath,file,{contentType:file.type,upsert:false});
  if(up.error)throw up.error;
  imageUrl=db.storage.from("category-images").getPublicUrl(uploadedPath).data.publicUrl;
 }
 const payload={id,name,slug:categorySlug,description:String(f.get("description")||"").trim()||null,image_url:imageUrl,icon_name:String(f.get("icon_name")||"category").trim()||"category",sort_order:Number(f.get("sort_order")||0),nav_sort_order:Number(f.get("nav_sort_order")||0),featured_sort_order:Number(f.get("featured_sort_order")||0),is_nav_visible:active&&nav,is_featured:active&&featured,is_active:active,updated_at:new Date().toISOString()};
 const result=await db.from("categories").upsert(payload).select("*").single();
 if(result.error){if(uploadedPath)await db.storage.from("category-images").remove([uploadedPath]);throw result.error;}
 closeModal();await loadAll();render();toast("Catégorie enregistrée.");
}
function filterCategoriesAdmin(){
 const q=($("#categorySearchAdmin")?.value||"").toLowerCase(),filter=$("#categoryFilterAdmin")?.value||"";
 $("#categoryAdminRows tr").forEach(tr=>{const c=state.categories.find(x=>x.id===tr.querySelector("[data-id]")?.dataset.id);const text=tr.innerText.toLowerCase();tr.hidden=!(text.includes(q)&&(!filter||(filter==="nav"?c?.is_nav_visible:filter==="featured"?c?.is_featured:!c?.is_active)));});
}

function productsPage(){
 const rows=state.products.map(p=>'<tr><td><div class="product-cell"><img class="product-thumb" src="'+esc(p.product_images?.[0]?.image_url||"")+'" onerror="this.style.opacity=.15" alt=""><div><b>'+esc(p.name)+'</b><small>'+esc(p.sku||"Sans SKU")+'</small></div></div></td><td>'+esc(p.categories?.name||"—")+'</td><td><b>'+money(p.price)+'</b><small>Coût : '+(state.costs[p.id]!==undefined?money(state.costs[p.id]):"Non renseigné")+'</small></td><td>'+Number(p.stock_quantity)+'</td><td><span class="status '+(p.status==="active"?"delivered":p.status==="draft"?"pending":"cancelled")+'">'+({active:"Actif",draft:"Brouillon",archived:"Archivé"}[p.status])+'</span></td><td><div class="actions"><button class="mini-btn" data-action="edit-product" data-id="'+p.id+'" title="Modifier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19.2 8.3l-3.5-3.5L4 16.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m13.9 6.6 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button><button class="mini-btn" data-action="toggle-product" data-id="'+p.id+'" title="Activer / archiver">◉</button><button class="mini-btn del" data-action="delete-product" data-id="'+p.id+'" title="Supprimer">×</button></div></td></tr>').join("");
 return pageHead("CATALOGUE","Produits","Gérez votre catalogue, les prix, les variantes et les stocks.",btn("+ Ajouter un produit","new-product","primary"))+
 '<div class="toolbar"><input id="productSearch" placeholder="Rechercher un produit ou SKU…"><select id="productStatus"><option value="">Tous les statuts</option><option value="active">Actifs</option><option value="draft">Brouillons</option><option value="archived">Archivés</option></select></div>'+
 '<div class="table-wrap"><table><thead><tr><th>PRODUIT</th><th>CATÉGORIE</th><th>PRIX / COÛT</th><th>STOCK</th><th>STATUT</th><th>ACTIONS</th></tr></thead><tbody id="productRows">'+(rows||"")+'</tbody></table></div>';
}
function ordersPage(){
 return pageHead("VENTES","Commandes","Suivez chaque commande, de la confirmation à la livraison.",'<button class="btn secondary" data-action="export-orders">↓ Export Excel</button>')+
 '<div class="toolbar"><input id="orderSearch" placeholder="N° commande, client, téléphone…"><select id="orderStatus"><option value="">Tous les statuts</option>'+["pending","confirmed","processing","shipped","delivered","cancelled","returned"].map(s=>'<option value="'+s+'">'+statusLabel(s)+'</option>').join("")+'</select></div>'+
 '<div class="table-wrap"><table><thead><tr><th>COMMANDE</th><th>CLIENT</th><th>DATE</th><th>TOTAL</th><th>PAIEMENT</th><th>STATUT</th><th>DÉTAILS</th></tr></thead><tbody id="orderRows">'+state.orders.map(orderTableRow).join("")+'</tbody></table></div>';
}
function orderTableRow(o){return '<tr data-order="'+o.id+'"><td><b>#'+o.order_number+'</b><small>'+esc(o.source||"website")+'</small></td><td><b>'+esc(o.customer_name)+'</b><small>'+esc(o.customer_phone)+'</small></td><td>'+date(o.created_at)+'</td><td><b>'+money(o.total)+'</b></td><td>À la livraison</td><td><select class="order-status-select" data-id="'+o.id+'">'+["pending","confirmed","processing","shipped","delivered","cancelled","returned"].map(s=>'<option value="'+s+'" '+(o.status===s?"selected":"")+'>'+statusLabel(s)+'</option>').join("")+'</select></td><td><button class="mini-btn" data-action="order-detail" data-id="'+o.id+'"><span class="ht-arrow" aria-hidden="true"></span></button></td></tr>';}
function inventoryPage(){
 const low=state.products.filter(p=>p.status==="active"&&Number(p.stock_quantity)<=Number(p.low_stock_threshold));
 return pageHead("STOCK","Inventaire","Contrôlez les quantités et conservez l’historique de chaque mouvement.")+
 '<div class="stats-grid">'+statCard("Références actives",state.products.filter(p=>p.status==="active").length,"▦","Produits publiés")+statCard("Unités disponibles",state.products.reduce((n,p)=>n+Number(p.stock_quantity),0),"◫","Stock actuel")+statCard("Alertes de stock",low.length,"!","Sous le seuil configuré","gold")+statCard("Mouvements enregistrés",state.movementsCount??"—","↕","Historique disponible")+'</div>'+
 '<div class="toolbar"><input id="inventorySearch" placeholder="Rechercher un produit…"><button class="btn primary" data-action="stock-adjust">＋ Ajuster le stock</button></div>'+
 '<div class="table-wrap"><table><thead><tr><th>PRODUIT</th><th>SKU</th><th>STOCK ACTUEL</th><th>SEUIL D’ALERTE</th><th>ÉTAT</th><th>ACTION</th></tr></thead><tbody>'+state.products.map(p=>'<tr><td><b>'+esc(p.name)+'</b></td><td>'+esc(p.sku||"—")+'</td><td><b>'+p.stock_quantity+'</b></td><td>'+p.low_stock_threshold+'</td><td>'+(Number(p.stock_quantity)<=Number(p.low_stock_threshold)?'<span class="status pending">Stock bas</span>':'<span class="status delivered">Disponible</span>')+'</td><td><button class="mini-btn" data-action="stock-adjust" data-id="'+p.id+'">↕</button></td></tr>').join("")+'</tbody></table></div>';
}
function customersPage(){
 const counts={};state.orders.forEach(o=>{if(o.customer_id){counts[o.customer_id]??={n:0,total:0};counts[o.customer_id].n++;counts[o.customer_id].total+=Number(o.total);}});
 const rows=state.customers.map(c=>{const x=counts[c.id]||{n:0,total:0};return '<tr><td><b>'+esc(c.full_name)+'</b><small>'+esc(c.email||"")+'</small></td><td>'+esc(c.phone)+'</td><td>'+esc(c.city||"—")+'</td><td>'+x.n+'</td><td><b>'+money(x.total)+'</b></td><td><button class="mini-btn" data-action="customer-detail" data-id="'+c.id+'"><span class="ht-arrow" aria-hidden="true"></span></button></td></tr>';}).join("");
 return pageHead("RELATION CLIENT","Clients","Historique et valeur d’achat de votre clientèle.")+
 '<div class="toolbar"><input id="customerSearch" placeholder="Nom ou numéro de téléphone…"></div><div class="table-wrap"><table><thead><tr><th>CLIENT</th><th>TÉLÉPHONE</th><th>VILLE</th><th>COMMANDES</th><th>ACHATS CUMULÉS</th><th></th></tr></thead><tbody id="customerRows">'+rows+'</tbody></table></div>';
}
function analyticsPage(){
 const list=ordersForRange(),revenue=list.reduce((n,o)=>n+Number(o.total),0);
 const expense=state.expenses.filter(e=>new Date(e.expense_date)>=rangeStart()).reduce((n,e)=>n+Number(e.amount),0);
 const costByOrder={};state.items.forEach(it=>{const order=state.orders.find(o=>o.id===it.order_id);if(order&&order.status==="delivered"&&new Date(order.created_at)>=rangeStart()){costByOrder[it.order_id]=(costByOrder[it.order_id]||0)+Number(it.quantity)*Number(state.costs[it.product_id]||0);}});
 const cost=Object.values(costByOrder).reduce((a,b)=>a+b,0),margin=revenue-cost-expense;
 const top={};state.items.forEach(it=>{top[it.product_name]=(top[it.product_name]||0)+Number(it.quantity);});
 const best=Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,7);
 return pageHead("PILOTAGE","Analyses & rentabilité","Indicateurs calculés à partir des commandes réellement enregistrées.",'<button class="btn secondary" data-action="export-analytics">↓ Export Excel</button>')+
 '<div class="toolbar"><select id="analyticsRange"><option value="day" '+(state.range==="day"?"selected":"")+'>Aujourd’hui</option><option value="week" '+(state.range==="week"?"selected":"")+'>7 derniers jours</option><option value="month" '+(state.range==="month"?"selected":"")+'>Mois en cours</option><option value="year" '+(state.range==="year"?"selected":"")+'>Année en cours</option></select></div>'+
 '<div class="stats-grid">'+statCard("Chiffre d’affaires",money(revenue),"◈",list.length+" commandes livrées")+statCard("Coût des produits",money(cost),"▦","Basé sur les coûts renseignés")+statCard("Charges enregistrées",money(expense),"↘","Registre des dépenses")+statCard("Résultat estimé",money(margin),"⌁","Après coûts et charges","green")+'</div>'+
 '<div class="grid-two"><section class="panel"><div class="panel-head"><div><h3>Meilleures ventes</h3><p>Quantités commandées · historique complet</p></div></div>'+ (best.length?best.map((x,i)=>'<div class="order-row"><div class="order-mark">0'+(i+1)+'</div><div class="order-main"><b>'+esc(x[0])+'</b><small>Unités vendues</small></div><div class="order-amount">'+x[1]+'</div></div>').join(""):empty("Pas encore de ventes"))+'</section><section class="panel"><div class="panel-head"><div><h3>Lecture du résultat</h3><p>Transparence du calcul</p></div></div><div class="detail-grid"><div class="detail-box"><small>Ventes livrées</small><b>'+money(revenue)+'</b></div><div class="detail-box"><small>Coût d’achat</small><b>'+money(cost)+'</b></div><div class="detail-box"><small>Charges saisies</small><b>'+money(expense)+'</b></div><div class="detail-box"><small>Résultat estimé</small><b>'+money(margin)+'</b></div></div><p class="subtle" style="font-size:10px;line-height:1.7;margin-top:15px">Le résultat reste estimatif : renseignez les coûts d’achat et toutes les charges, notamment le coût réel du transporteur. Les frais de livraison facturés au client ne sont pas assimilés au coût transporteur.</p></section></div>';
}
function rangeStart(){const d=new Date();if(state.range==="day")d.setHours(0,0,0,0);else if(state.range==="week")d.setDate(d.getDate()-6);else if(state.range==="month")d.setDate(1);else d.setMonth(0,1);return d;}
function storefrontPage(){
 const hero=state.sections.find(s=>s.section_key==="hero");
 return pageHead("EXPÉRIENCE CLIENT","Page d’accueil","Choisissez le produit à la une et organisez les sections de la boutique.")+
 '<section class="panel"><div class="panel-head"><div><h3>Produit à la une · Hero</h3><p>Le produit mis en avant en haut de la page d’accueil</p></div></div><div class="field"><label>Produit sélectionné</label><select id="heroProduct"><option value="">Aucun produit</option>'+state.products.map(p=>'<option value="'+p.id+'" '+(hero?.selected_product_id===p.id?"selected":"")+'>'+esc(p.name)+'</option>').join("")+'</select></div><div style="margin-top:13px">'+btn("Enregistrer le Hero","save-hero","primary")+'</div></section><section class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Sections visibles</h3><p>Activez, désactivez et réorganisez les blocs de la boutique.</p></div></div><div id="sectionList">'+state.sections.map(s=>'<div class="section-editor"><div><b>'+esc(s.title||s.section_key)+'</b><small>'+esc(s.section_key)+'</small></div><input class="toggle section-toggle" type="checkbox" data-id="'+s.id+'" '+(s.is_enabled?"checked":"")+'><div class="sort-actions"><button class="mini-btn" data-action="edit-section" data-id="'+s.id+'" title="Modifier la bannière"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19.2 8.3l-3.5-3.5L4 16.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m13.9 6.6 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button> <button class="mini-btn" data-action="section-up" data-id="'+s.id+'">↑</button> <button class="mini-btn" data-action="section-down" data-id="'+s.id+'">↓</button></div></div>').join("")+'</div></section><section class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Nouveautés</h3><p>La sélection est manuelle depuis la fiche de chaque produit.</p></div></div><p class="subtle">Activez « New Arrival » dans l’ajout ou la modification d’un produit.</p></section>';
}
function sectionModal(s){
 const body='<form id="sectionForm"><input type="hidden" name="id" value="'+s.id+'"><label class="field">Nom de la section<input name="title" value="'+esc(s.title||"")+'"></label><label class="field" style="margin-top:12px">Texte secondaire<input name="subtitle" value="'+esc(s.subtitle||"")+'"></label><label class="field" style="margin-top:12px">Image de bannière (URL)<input name="image_url" value="'+esc(s.image_url||"")+'" placeholder="https://…"></label><label class="field" style="margin-top:12px">Texte du bouton<input name="button_label" value="'+esc(s.button_label||"")+'"></label><label class="field" style="margin-top:12px">Lien du bouton<input name="button_url" value="'+esc(s.button_url||"")+'"></label></form>';
 openModal("Modifier la section",body,false,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" form="sectionForm">Enregistrer</button>');
}
function offersPage(){
 return pageHead("OFFRES","Promotions & packs","Créez et gérez vos offres commerciales.",btn("+ Nouvelle promotion","new-offer","primary"))+
 '<div class="table-wrap"><table><thead><tr><th>OFFRE</th><th>CODE</th><th>TYPE</th><th>VALEUR</th><th>ÉTAT</th><th>ACTIONS</th></tr></thead><tbody>'+state.offers.map(o=>'<tr><td><b>'+esc(o.title)+'</b><small>'+esc(o.description||"")+'</small></td><td>'+esc(o.coupon_code||"—")+'</td><td>'+esc(o.discount_type)+'</td><td>'+o.discount_value+(o.discount_type==="percentage"?"%":" DH")+'</td><td>'+ (o.is_active?'<span class="status delivered">Active</span>':'<span class="status">Inactive</span>')+'</td><td><div class="actions"><button class="mini-btn" data-action="edit-offer" data-id="'+o.id+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19.2 8.3l-3.5-3.5L4 16.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m13.9 6.6 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button><button class="mini-btn del" data-action="delete-offer" data-id="'+o.id+'">×</button></div></td></tr>').join("")+'</tbody></table></div>';
}
function settingsPage(){
 const s=state.settings||{};
 return pageHead("CONFIGURATION","Paramètres du magasin","Coordonnées, livraison, dépenses et préférences de votre boutique.")+
 '<div class="settings-grid"><section class="setting-card"><h3>Identité & contact</h3><p>Informations affichées aux clients.</p><form id="settingsForm" class="setting-form"><label class="field">Nom du magasin<input name="store_name" value="'+esc(s.store_name||"HIGHEND TECH")+'"></label><label class="field">Téléphone support<input name="support_phone" value="'+esc(s.support_phone||"")+'"></label><label class="field">WhatsApp<input name="whatsapp_phone" value="'+esc(s.whatsapp_phone||"")+'"></label><label class="field">E-mail support<input name="support_email" value="'+esc(s.support_email||"")+'"></label><button class="btn primary">Enregistrer les coordonnées</button></form></section>'+
 '<section class="setting-card"><h3>Livraison</h3><p>Tarif standard et seuil de livraison gratuite.</p><form id="shippingForm" class="setting-form"><label class="field">Frais par défaut (DH)<input name="default_shipping_fee" type="number" min="0" step=".5" value="'+Number(s.default_shipping_fee||0)+'"></label><label class="field">Livraison gratuite à partir de (DH)<input name="free_shipping_threshold" type="number" min="0" step="1" value="'+(s.free_shipping_threshold??"")+'"></label><button class="btn primary">Enregistrer la livraison</button></form></section></div>'+
 '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Tarifs par ville</h3><p>Ces tarifs seront prioritaires sur le tarif par défaut.</p></div><button class="btn secondary" data-action="new-rate">＋ Ajouter une ville</button></div>'+ (state.rates.length?state.rates.map(r=>'<div class="section-editor"><div><b>'+esc(r.city)+'</b><small>'+money(r.fee)+'</small></div><input class="toggle rate-toggle" type="checkbox" data-id="'+r.id+'" '+(r.is_active?"checked":"")+'><div><button class="mini-btn" data-action="edit-rate" data-id="'+r.id+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19.2 8.3l-3.5-3.5L4 16.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m13.9 6.6 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button><button class="mini-btn del" data-action="delete-rate" data-id="'+r.id+'">×</button></div></div>').join(""):empty("Aucun tarif par ville"))+'</section>'+
 '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Registre des dépenses</h3><p>Ajoutez les coûts réels de livraison, emballage, publicité et autres charges pour fiabiliser le résultat.</p></div><button class="btn primary" data-action="new-expense">＋ Ajouter une dépense</button></div>'+ (state.expenses.length?'<div class="table-wrap"><table><thead><tr><th>DATE</th><th>LIBELLÉ</th><th>CATÉGORIE</th><th>MONTANT</th><th></th></tr></thead><tbody>'+state.expenses.slice(0,25).map(e=>'<tr><td>'+date(e.expense_date)+'</td><td><b>'+esc(e.label)+'</b></td><td>'+esc(e.category)+'</td><td><b>'+money(e.amount)+'</b></td><td><button class="mini-btn del" data-action="delete-expense" data-id="'+e.id+'">×</button></td></tr>').join("")+'</tbody></table></div>':empty("Aucune dépense enregistrée"))+'</section>';
}
function openModal(title,body,wide=false,foot=""){
 $("#modalRoot").innerHTML='<div class="modal-backdrop" data-action="close-modal"><section class="modal '+(wide?"wide":"")+'" role="dialog" aria-modal="true"><div class="modal-head"><h2>'+title+'</h2><button class="icon-btn" data-action="close-modal">×</button></div><div class="modal-body">'+body+'</div>'+(foot?'<div class="modal-foot">'+foot+'</div>':"")+'</section></div>';
}
function closeModal(){$("#modalRoot").innerHTML="";}
function productModal(p){
 const edit=!!p,spec=p?.specifications&&typeof p.specifications==="object"?p.specifications:{};
 const initialImages=(p?.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||Number(a.sort_order)-Number(b.sort_order)).map(x=>({kind:"url",url:x.image_url,label:x.alt_text||"Image produit"}));
 const details=Array.isArray(spec.details)?spec.details.map(x=>(x.label||"")+" | "+(x.value||"")).join("\n"):"";
 const currentSlug=p?.slug||slug(p?.name||"");
 const body='<form id="productForm"><input type="hidden" name="id" value="'+(p?.id||"")+'">'+
 '<div class="product-wizard-intro"><div><span class="section-kicker">CATALOGUE · FICHE PRODUIT</span><h3>'+(edit?"Mettre à jour votre produit":"Construire une nouvelle fiche produit")+'</h3><p>Avancez section par section. Vos informations restent dans le formulaire jusqu’à l’enregistrement.</p></div><span class="product-wizard-count">6 ÉTAPES</span></div>'+
 '<nav class="product-stepper" aria-label="Étapes du produit">'+
 '<button type="button" class="product-step active" data-product-goto="0"><span>01</span><b>Essentiel</b></button>'+
 '<button type="button" class="product-step" data-product-goto="1"><span>02</span><b>Images</b></button>'+
 '<button type="button" class="product-step" data-product-goto="2"><span>03</span><b>Prix & stock</b></button>'+
 '<button type="button" class="product-step" data-product-goto="3"><span>04</span><b>Variantes</b></button>'+
 '<button type="button" class="product-step" data-product-goto="4"><span>05</span><b>Contenu</b></button>'+
 '<button type="button" class="product-step" data-product-goto="5"><span>06</span><b>Publication</b></button></nav>'+
 '<div class="product-step-progress"><span id="productStepProgress"></span></div>'+
 '<div class="product-step-panel active" data-product-panel="0"><div class="product-section-heading"><span>01 / IDENTITÉ</span><h3>Informations générales</h3><p>Les informations qui identifient votre produit dans la boutique et dans le catalogue.</p></div><div class="modal-grid">'+
 '<label class="field full">Nom du produit <em>*</em><input name="name" required maxlength="120" value="'+esc(p?.name||"")+'" placeholder="Ex. Écouteurs sans fil Pro"></label>'+
 '<label class="field">Marque<input name="brand" value="'+esc(p?.brand||"")+'" placeholder="Ex. Anker, Apple…"></label>'+
 '<label class="field">SKU / Référence<input name="sku" value="'+esc(p?.sku||"")+'" placeholder="HT-0001"></label>'+
 '<label class="field">Catégorie<select name="category_id"><option value="">Sans catégorie</option>'+state.categories.filter(c=>c.is_active||c.id===p?.category_id).map(c=>'<option value="'+c.id+'" '+(p?.category_id===c.id?"selected":"")+'>'+esc(c.name)+'</option>').join("")+'</select></label>'+
 '<label class="field">Statut<select name="status"><option value="draft" '+(p?.status==="draft"?"selected":"")+'>Brouillon</option><option value="active" '+(p?.status==="active"?"selected":"")+'>Actif</option><option value="archived" '+(p?.status==="archived"?"selected":"")+'>Archivé</option></select></label>'+
 '<label class="field full">Slug / URL personnalisée<input name="slug" maxlength="140" value="'+esc(currentSlug)+'" placeholder="nom-du-produit"><small>Généré automatiquement depuis le nom. Vous pouvez le modifier librement.</small></label>'+
 '<label class="field full">Description courte<textarea name="short_description" rows="3" maxlength="240" placeholder="Une phrase claire qui présente le bénéfice principal…">'+esc(p?.short_description||"")+'</textarea><small>Courte présentation visible dans les aperçus du produit.</small></label>'+
 '<label class="field full">Description détaillée<textarea name="description" rows="6" placeholder="Présentez les caractéristiques, les bénéfices et les détails utiles…">'+esc(p?.description||"")+'</textarea><small>La mise en forme avancée sera ajoutée dans une étape dédiée sans casser le contenu existant.</small></label></div></div>'+
 '<div class="product-step-panel" data-product-panel="1"><div class="product-section-heading"><span>02 / VISUELS</span><h3>Galerie du produit</h3><p>Ajoutez vos photos, réorganisez-les et choisissez l’image principale en la plaçant en première position.</p></div><div class="product-image-admin"><div class="image-standard-note"><strong>FORMAT VISUEL HIGHEND TECH</strong><b>2048 × 2048 px · ratio 1:1 · WebP</b><small>Les images importées sont optimisées automatiquement, sans étirer ni couper le produit. Maximum 5 Mo après optimisation.</small></div><label class="field product-upload-zone"><span class="product-upload-icon">＋</span><b>Importer des photos depuis votre appareil</b><small>JPG, PNG, WEBP ou AVIF · sélection multiple possible</small><input id="productImageFiles" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple></label><div id="productImageList" class="product-image-list"></div><label class="field full">Ajouter des liens d’images<textarea id="productImageUrls" rows="2" placeholder="https://image-1.jpg&#10;https://image-2.jpg"></textarea></label><button type="button" class="btn secondary" id="addProductImageUrls">Ajouter les liens à la galerie</button></div></div>'+
 '<div class="product-step-panel" data-product-panel="2"><div class="product-section-heading"><span>03 / COMMERCIAL</span><h3>Prix & disponibilité</h3><p>Définissez le prix affiché et les quantités de départ. Les mouvements détaillés seront gérés depuis Inventaire.</p></div><div class="modal-grid">'+
 '<label class="field">Prix de vente (DH) <em>*</em><input name="price" type="number" min="0" step=".01" required value="'+(p?.price??"")+'" placeholder="0.00"></label>'+
 '<label class="field">Prix avant réduction (DH)<input name="compare_at_price" type="number" min="0" step=".01" value="'+(p?.compare_at_price??"")+'" placeholder="Facultatif"></label>'+
 '<label class="field">Quantité initiale en stock<input name="stock_quantity" type="number" min="0" step="1" value="'+(p?.stock_quantity??0)+'"></label>'+
 '<label class="field">Seuil d’alerte<input name="low_stock_threshold" type="number" min="0" step="1" value="'+(p?.low_stock_threshold??5)+'"></label>'+
 '<div class="product-info-note full"><b>Gestion du stock</b><p>Pour tracer les entrées, sorties, retours et corrections, utilisez la page Inventaire. Nous garderons cette logique de mouvements plutôt que de modifier le stock silencieusement.</p></div></div></div>'+
 '<div class="product-step-panel" data-product-panel="3"><div class="product-section-heading"><span>04 / CONFIGURATION</span><h3>Variantes & combinaisons</h3><p>Créez des options comme la couleur, le modèle ou la capacité. Les combinaisons, prix, SKU et stocks sont gérés individuellement.</p></div><div id="variantEditor" class="variant-editor"><div class="variant-editor-toolbar"><div><b>Groupes d’options</b><small>Ex. Couleur · Capacité · Modèle</small></div><button type="button" class="btn secondary" id="variantAddGroup">＋ Ajouter un groupe</button></div><div id="variantGroups" class="variant-groups"></div><div class="variant-generation-bar"><div><b id="variantCombinationCount">0 combinaison</b><small>Générez les combinaisons puis personnalisez chaque ligne.</small></div><button type="button" class="btn primary" id="variantGenerate">Générer les combinaisons</button></div><div class="variant-bulk-toolbar"><input id="variantSearch" type="search" placeholder="Rechercher SKU, couleur, stock…"><label>Ajustement groupé (DH)<input id="variantBulkDelta" type="number" step=".01" value="0"></label><button type="button" class="btn secondary" id="variantApplyDelta">Appliquer l’ajustement</button><label>Statut groupé<select id="variantBulkStatus"><option value="">Ne pas modifier</option><option value="true">Activer tout</option><option value="false">Désactiver tout</option></select></label><button type="button" class="btn secondary" id="variantApplyStatus">Appliquer</button></div><div class="variant-table-wrap"><table class="variant-table"><thead><tr><th>Combinaison</th><th>SKU</th><th>Prix DH</th><th>Ajustement</th><th>Ancien prix</th><th>Stock</th><th>Vendus</th><th>Statut</th><th>Image URL</th><th></th></tr></thead><tbody id="variantRows"><tr><td colspan="10" class="variant-empty">Ajoutez des groupes puis générez les combinaisons.</td></tr></tbody></table></div><p class="variant-editor-note">Les combinaisons inactives ou en rupture ne seront pas proposées aux clients. Elles restent accessibles dans l’administration.</p></div></div><div class="product-step-panel" data-product-panel="4"><div class="product-section-heading"><span>05 / INFORMATIONS</span><h3>Détails & caractéristiques</h3><p>Ajoutez les informations qui aident le client à comprendre le produit et à choisir correctement.</p></div><div class="modal-grid">'+
 '<label class="field full">Caractéristiques techniques<textarea name="technical_specs" rows="6" placeholder="Connectivité | Bluetooth 5.3&#10;Autonomie | 30 heures&#10;Garantie | 12 mois">'+esc(details)+'</textarea><small>Une caractéristique par ligne : Nom | Valeur.</small></label>'+
 '<label class="field full">Points forts<textarea name="highlights" rows="4" placeholder="Réduction de bruit active&#10;Autonomie longue durée">'+esc(Array.isArray(spec.highlights)?spec.highlights.join("\n"):"")+'</textarea><small>Un avantage par ligne.</small></label>'+
 '<label class="field full">FAQ produit<textarea name="product_faq" rows="4" placeholder="Est-il compatible ? | Oui, avec…">'+esc(Array.isArray(spec.faq)?spec.faq.map(x=>(x.question||"")+" | "+(x.answer||"")).join("\n"):"")+'</textarea><small>Une question par ligne : Question | Réponse.</small></label></div></div>'+
 '<div class="product-step-panel" data-product-panel="5"><div class="product-section-heading"><span>06 / MISE EN LIGNE</span><h3>Affichage & référencement</h3><p>Contrôlez la présence du produit dans les espaces de la boutique et les informations SEO.</p></div><div class="modal-grid">'+
 '<label class="field full">Badge personnalisé<input name="badge_label" maxlength="24" value="'+esc(spec.badge_label||"")+'" placeholder="Ex. ÉDITION LIMITÉE"><small>Un libellé court affiché sur la fiche produit, si le thème le prévoit.</small></label>'+
 '<label class="field full">SEO — Titre de la page<input name="seo_title" maxlength="70" value="'+esc(p?.seo_title||"")+'" placeholder="Généré automatiquement si vide"></label>'+
 '<label class="field full">SEO — Description<textarea name="seo_description" rows="3" maxlength="160" placeholder="Une description concise pour les moteurs de recherche…">'+esc(p?.seo_description||"")+'</textarea></label>'+
 '<div class="field full product-check-grid"><label class="check-row"><input type="checkbox" name="is_featured" '+(p?.is_featured?"checked":"")+'> Produit à la une</label><label class="check-row"><input type="checkbox" name="is_new_arrival" '+(p?.is_new_arrival?"checked":"")+'> New Arrival</label></div>'+
 '<div class="product-info-note full"><b>Avant publication</b><p>Utilisez « Aperçu » pour vérifier les informations saisies. L’enregistrement conserve le fonctionnement actuel de Supabase et retourne à la liste des produits.</p></div></div></div></form>'+
 '<div class="product-wizard-actions"><button type="button" class="btn secondary" id="productPrevStep" disabled>← Précédent</button><span id="productStepLabel">Étape 1 sur 6</span><button type="button" class="btn primary" id="productNextStep">Étape suivante <span aria-hidden="true">→</span></button></div>';
 openModal(edit?"Modifier le produit":"Ajouter un produit",body,true,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn secondary" type="button" id="productPreviewButton">Aperçu</button><button class="btn primary" type="button" id="productSaveButton">Enregistrer le produit</button>');
 const form=$("#productForm"),list=$("#productImageList"),fileInput=$("#productImageFiles");
 form._htImageItems=initialImages;form._htImagesChanged=false;form._htDragIndex=null;form._htStep=0;
  loadVariantEditor(form,p).catch(error=>{console.error('[HIGHEND TECH] Variants load failed',error);toast('Impossible de charger les variantes : '+error.message,true);});
 const panels=[...form.querySelectorAll("[data-product-panel]")],steps=[...form.querySelectorAll("[data-product-goto]")];
 const showStep=(index)=>{form._htStep=Math.max(0,Math.min(5,index));panels.forEach((el,i)=>el.classList.toggle("active",i===form._htStep));steps.forEach((el,i)=>{el.classList.toggle("active",i===form._htStep);el.classList.toggle("complete",i<form._htStep);});$("#productStepProgress").style.width=((form._htStep+1)/6*100)+"%";$("#productStepLabel").textContent="Étape "+(form._htStep+1)+" sur 6";$("#productPrevStep").disabled=form._htStep===0;$("#productNextStep").innerHTML=form._htStep===5?"Terminé ✓":"Étape suivante <span aria-hidden=\"true\">→</span>";$("#productNextStep").dataset.last=form._htStep===5?"yes":"no";$("#productNextStep").disabled=false;};
 const validateStep=()=>{const panel=panels[form._htStep];for(const field of panel.querySelectorAll("input,select,textarea")){if(!field.checkValidity()){field.reportValidity();field.focus();return false;}}return true;};
 $("#productPrevStep").addEventListener("click",()=>showStep(form._htStep-1));
 $("#productNextStep").addEventListener("click",()=>{if(!validateStep())return;if(form._htStep<5)showStep(form._htStep+1);else showStep(5);});
 steps.forEach(el=>el.addEventListener("click",()=>{const target=Number(el.dataset.productGoto);if(target<=form._htStep||validateStep())showStep(target);}));
 const nameInput=form.elements.name,slugInput=form.elements.slug;let slugTouched=!!p?.slug;
 nameInput.addEventListener("input",()=>{if(!slugTouched)slugInput.value=slug(nameInput.value);});
 slugInput.addEventListener("input",()=>{slugTouched=true;});
 const renderImages=()=>{list.innerHTML=form._htImageItems.length?form._htImageItems.map((item,i)=>'<div class="product-image-item" draggable="true" data-image-index="'+i+'"><span class="image-drag-handle" title="Glisser pour réorganiser">⠿</span><img src="'+esc(item.kind==="file"?item.preview:item.url)+'" alt=""><span class="image-order">'+(i===0?"PRINCIPALE":"IMAGE "+(i+1))+'</span><span class="image-file-name">'+esc(item.label||"Image produit")+'</span><button type="button" class="image-remove" data-remove-image="'+i+'" aria-label="Supprimer cette image">×</button></div>').join(""):'<div class="image-empty">Aucune image ajoutée. Importez vos photos ou ajoutez des liens.</div>';};
 list.addEventListener("click",e=>{const b=e.target.closest("[data-remove-image]");if(!b)return;const item=form._htImageItems.splice(Number(b.dataset.removeImage),1)[0];if(item?.preview)URL.revokeObjectURL(item.preview);form._htImagesChanged=true;renderImages();});
 list.addEventListener("dragstart",e=>{const item=e.target.closest("[data-image-index]");if(!item)return;form._htDragIndex=Number(item.dataset.imageIndex);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(form._htDragIndex));item.classList.add("dragging");});
 list.addEventListener("dragend",()=>list.querySelectorAll(".dragging,.drag-over").forEach(x=>x.classList.remove("dragging","drag-over")));
 list.addEventListener("dragover",e=>{e.preventDefault();const target=e.target.closest("[data-image-index]");list.querySelectorAll(".drag-over").forEach(x=>x.classList.remove("drag-over"));if(target)target.classList.add("drag-over");});
 list.addEventListener("drop",e=>{e.preventDefault();const target=e.target.closest("[data-image-index]");if(!target||form._htDragIndex===null)return;const from=form._htDragIndex,to=Number(target.dataset.imageIndex),moved=form._htImageItems.splice(from,1)[0];form._htImageItems.splice(to,0,moved);form._htDragIndex=null;form._htImagesChanged=true;renderImages();});
 fileInput.addEventListener("change",()=>{for(const file of [...fileInput.files]){if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)){toast("Format non pris en charge : "+file.name);continue;}if(file.size>20*1024*1024){toast("Fichier trop volumineux : "+file.name);continue;}form._htImageItems.push({kind:"file",file,preview:URL.createObjectURL(file),label:file.name});}form._htImagesChanged=true;fileInput.value="";renderImages();});
 const uploadZone=form.querySelector(".product-upload-zone");
 ["dragenter","dragover"].forEach(type=>uploadZone.addEventListener(type,e=>{e.preventDefault();uploadZone.classList.add("is-dragging");}));
 ["dragleave","drop"].forEach(type=>uploadZone.addEventListener(type,e=>{e.preventDefault();uploadZone.classList.remove("is-dragging");}));
 uploadZone.addEventListener("drop",e=>{for(const file of [...(e.dataTransfer?.files||[])]){if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>20*1024*1024){toast("Fichier image non accepté : "+file.name);continue;}form._htImageItems.push({kind:"file",file,preview:URL.createObjectURL(file),label:file.name});}form._htImagesChanged=true;renderImages();});
 $("#addProductImageUrls").addEventListener("click",()=>{const input=$("#productImageUrls"),urls=input.value.split(/\n+/).map(x=>x.trim()).filter(Boolean);let added=0;for(const url of urls){try{const parsed=new URL(url);if(!["http:","https:"].includes(parsed.protocol))continue;if(form._htImageItems.some(x=>x.kind==="url"&&x.url===url))continue;form._htImageItems.push({kind:"url",url,label:parsed.hostname});added++;}catch{}}input.value="";if(added){form._htImagesChanged=true;renderImages();}else toast("Aucun lien d’image valide à ajouter.");});
 $("#productPreviewButton").addEventListener("click",()=>{const f=new FormData(form),previewName=String(f.get("name")||"Produit sans nom"),price=String(f.get("price")||"—"),image=form._htImageItems[0],imageSrc=image?(image.kind==="file"?image.preview:image.url):"",modal=$(".modal"),overlay=document.createElement("div");overlay.className="product-preview-overlay";overlay.innerHTML='<div class="product-preview-top"><span class="section-kicker">APERÇU · HIGHEND TECH</span><button type="button" class="btn secondary" id="productPreviewClose">← Retour au formulaire</button></div><div class="product-preview-card">'+(imageSrc?'<img src="'+esc(imageSrc)+'" alt="">':'<div class="product-preview-placeholder">HIGHEND TECH</div>')+'<div><span class="section-kicker">'+esc(f.get("brand")||"HIGHEND TECH")+'</span><h3>'+esc(previewName)+'</h3><strong>'+money(price)+'</strong><p>'+esc(f.get("short_description")||"La description courte apparaîtra ici.")+'</p><small>Slug : /'+esc(f.get("slug")||slug(previewName))+'</small></div></div>';modal.append(overlay);$("#productPreviewClose").addEventListener("click",()=>overlay.remove());});
renderImages();showStep(0);
 const saveButton=$("#productSaveButton");
 saveButton?.addEventListener("click",async()=>{if(!form)return;const nameField=form.elements.name,priceField=form.elements.price;if(!nameField.checkValidity()){showStep(0);nameField.reportValidity();nameField.focus();return;}if(!priceField.checkValidity()){showStep(2);priceField.reportValidity();priceField.focus();return;}if(form._htImageItems.length>5){showStep(1);toast("La galerie accepte 5 images au maximum.",true);return;}saveButton.disabled=true;saveButton.textContent="Enregistrement…";try{await saveProduct(form);}catch(error){fail(error);saveButton.disabled=false;saveButton.textContent="Réessayer";}});
}
async function normalizeProductImage(file){
 if(!file||!file.type.startsWith("image/"))throw new Error("Veuillez choisir un fichier image valide.");
 const imageUrl=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("Impossible de lire cette image. Essayez JPG, PNG ou WebP."));img.src=imageUrl;});
  const size=2048,canvas=document.createElement("canvas");canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Votre navigateur ne permet pas de préparer l’image.");
  ctx.fillStyle="#F7F8FC";ctx.fillRect(0,0,size,size);
  const cover=Math.max(size/image.naturalWidth,size/image.naturalHeight);ctx.save();ctx.filter="blur(36px)";ctx.drawImage(image,(size-image.naturalWidth*cover)/2,(size-image.naturalHeight*cover)/2,image.naturalWidth*cover,image.naturalHeight*cover);ctx.restore();
  const scale=Math.min(size*.92/image.naturalWidth,size*.92/image.naturalHeight);
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
  ctx.drawImage(image,(size-width)/2,(size-height)/2,width,height);
  // Prefer WebP, but fall back to JPEG when canvas WebP encoding is unavailable.
  const toBlob=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  let blob=null,extension="webp";
  try{blob=await toBlob("image/webp",.88);}catch{}
  if(!blob||blob.type!=="image/webp"){extension="jpg";try{blob=await toBlob("image/jpeg",.88);}catch{}}
  if(!blob||!/^image\/(webp|jpeg)$/.test(blob.type))throw new Error("Impossible de convertir cette image sur votre navigateur. Essayez une image JPG ou PNG moins volumineuse.");
  const output=new File([blob],(file.name.replace(/\.[^.]+$/,"")||"highend-product")+"."+extension,{type:blob.type,lastModified:Date.now()});
  if(output.size>5*1024*1024)throw new Error("L’image reste supérieure à 5 Mo après optimisation. Choisissez une photo moins volumineuse.");
  return output;
 }finally{URL.revokeObjectURL(imageUrl);}
}
async function loadVariantEditor(form,product){
 const root=$("#variantEditor");if(!root)return;
 form._htVariantGroups=[];form._htVariants=[];form._htVariantNeedsGeneration=false;
 const pid=product?.id;
 if(pid){
  const [gr,vr]=await Promise.all([
   db.from("product_variant_groups").select("id,name,option_type,sort_order,product_variant_options(id,value,color_hex,image_url,sort_order)").eq("product_id",pid).eq("is_active",true).eq("product_variant_options.is_active",true).order("sort_order"),
   db.from("product_variants").select("id,sku,price,compare_at_price,price_adjustment,stock_quantity,is_active,sort_order,image_url,selection_key,product_variant_option_values(group_id,product_variant_options(value))").eq("product_id",pid).order("sort_order")
  ]);
  if(gr.error)throw gr.error;if(vr.error)throw vr.error;
  form._htVariantGroups=(gr.data||[]).map(g=>({name:g.name,type:g.option_type,options:(g.product_variant_options||[]).sort((a,b)=>a.sort_order-b.sort_order).map(o=>({value:o.value,color_hex:o.color_hex||"",image_url:o.image_url||""}))}));
  form._htVariants=(vr.data||[]).map(v=>({id:v.id,sku:v.sku||"",price:Number(v.price),compare_at_price:v.compare_at_price??"",price_adjustment:Number(v.price_adjustment||0),stock_quantity:Number(v.stock_quantity||0),is_active:v.is_active!==false,sort_order:Number(v.sort_order||0),image_url:v.image_url||"",selection_key:v.selection_key,options:(v.product_variant_option_values||[]).map(x=>({group:(form._htVariantGroups.find((g,i)=>g.name===x.product_variant_groups?.name)||{}).name||"",value:x.product_variant_options?.value||""})).filter(x=>x.group&&x.value)}));
  // Re-read option mapping with explicit group IDs to avoid relying on nested relation naming.
  const idsForLinks=(vr.data||[]).map(v=>v.id);const links=idsForLinks.length?await db.from("product_variant_option_values").select("variant_id,group_id,product_variant_groups(name),product_variant_options(value)").in("variant_id",idsForLinks):{data:[],error:null};
  if(links.error)throw links.error;
  const map=new Map();for(const x of links.data||[]){if(!map.has(x.variant_id))map.set(x.variant_id,[]);map.get(x.variant_id).push({group:x.product_variant_groups?.name,value:x.product_variant_options?.value});}
  form._htVariants=(vr.data||[]).map(v=>({id:v.id,sku:v.sku||"",price:Number(v.price),compare_at_price:v.compare_at_price??"",price_adjustment:Number(v.price_adjustment||0),stock_quantity:Number(v.stock_quantity||0),is_active:v.is_active!==false,sort_order:Number(v.sort_order||0),image_url:v.image_url||"",selection_key:v.selection_key,options:(map.get(v.id)||[]).filter(x=>x.group&&x.value)}));
  const variantIds=(vr.data||[]).map(v=>v.id);
  if(variantIds.length){
   const sales=await db.from("order_items").select("variant_id,quantity,orders(status)").in("variant_id",variantIds);
   const sold=new Map();
   if(sales.error)console.warn("[HIGHEND TECH] Variant sales stats unavailable",sales.error);
   else for(const item of sales.data||[]){const status=item.orders?.status;if(["confirmed","processing","shipped","delivered"].includes(status))sold.set(item.variant_id,(sold.get(item.variant_id)||0)+Number(item.quantity||0));}
   form._htVariants.forEach(v=>v.sold=sold.get(v.id)||0);
  }
 }
 const groupsEl=$("#variantGroups"),rowsEl=$("#variantRows");
 const parseOptions=raw=>raw.split(/\n+/).map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(.*?)\s*\|\s*(#[0-9a-fA-F]{6})$/);const parts=x.split("|").map(y=>y.trim());return {value:parts[0],color_hex:/^#[0-9a-fA-F]{6}$/.test(parts[1]||"")?parts[1]:"",image_url:parts[2]||""};});
 const renderGroups=()=>{
  groupsEl.innerHTML=form._htVariantGroups.length?form._htVariantGroups.map((g,i)=>'<section class="variant-group-card" data-vg="'+i+'"><div class="variant-group-head"><b>Groupe '+(i+1)+'</b><button type="button" class="variant-remove-group" data-remove-group="'+i+'" aria-label="Désactiver le groupe">Désactiver</button></div><div class="variant-group-fields"><label class="field">Nom du groupe<input data-group-name="'+i+'" value="'+esc(g.name)+'" placeholder="Ex. Couleur"></label><label class="field">Type d’affichage<select data-group-type="'+i+'"><option value="buttons" '+(g.type==="buttons"?"selected":"")+'>Boutons</option><option value="color" '+(g.type==="color"?"selected":"")+'>Cercles de couleur</option><option value="dropdown" '+(g.type==="dropdown"?"selected":"")+'>Liste déroulante</option><option value="text" '+(g.type==="text"?"selected":"")+'>Texte</option></select></label><label class="field full">Valeurs disponibles<textarea data-group-options="'+i+'" rows="3" placeholder="Noir | #111111&#10;Blanc | #FFFFFF&#10;Bleu | #2449A8">'+g.options.map(o=>o.value+(o.color_hex?" | "+o.color_hex:"")+(o.image_url?" | "+o.image_url:"")).join("\n")+'</textarea><small>Une valeur par ligne. Pour les couleurs : Nom | #HEX | URL image (facultatif).</small></label></div></section>').join(""):'<div class="variant-empty-group">Aucun groupe. Ajoutez Couleur, Capacité, Modèle…</div>';
 };
 const renderRows=()=>{
  $("#variantCombinationCount").textContent=form._htVariants.length+" combinaison"+(form._htVariants.length===1?"":"s");
  rowsEl.innerHTML=form._htVariants.length?form._htVariants.map((v,i)=>'<tr data-variant-row="'+i+'"><td><b>'+esc(v.options.map(o=>o.value).join(" · ")||"Combinaison")+'</b><small>'+esc(v.options.map(o=>o.group+": "+o.value).join(" / "))+'</small></td><td><input data-vfield="sku" value="'+esc(v.sku)+'" placeholder="SKU"></td><td><input data-vfield="price" type="number" min="0" step=".01" value="'+v.price+'"></td><td><input data-vfield="price_adjustment" type="number" step=".01" value="'+Number(v.price_adjustment||0)+'"></td><td><input data-vfield="compare_at_price" type="number" min="0" step=".01" value="'+esc(v.compare_at_price)+'" placeholder="—"></td><td><input data-vfield="stock_quantity" type="number" min="0" step="1" value="'+v.stock_quantity+'"></td><td><b>'+Number(v.sold||0)+'</b></td><td><select data-vfield="is_active"><option value="true" '+(v.is_active?"selected":"")+'>Active</option><option value="false" '+(!v.is_active?"selected":"")+'>Inactive</option></select></td><td><input data-vfield="image_url" value="'+esc(v.image_url)+'" placeholder="URL image"></td><td><div class="variant-row-actions"><button type="button" class="variant-duplicate" data-move-up="'+i+'" title="Monter">↑</button><button type="button" class="variant-duplicate" data-move-down="'+i+'" title="Descendre">↓</button><button type="button" class="variant-duplicate" data-duplicate-variant="'+i+'" title="Copier les réglages vers la combinaison suivante">⧉</button></div></td></tr>').join(""):'<tr><td colspan="9" class="variant-empty">Aucune combinaison générée.</td></tr>';
 };
 groupsEl.addEventListener("change",e=>{
  const name=e.target.closest("[data-group-name]");const type=e.target.closest("[data-group-type]");const options=e.target.closest("[data-group-options]");
  if(name)form._htVariantGroups[Number(name.dataset.groupName)].name=name.value.trim();
  if(type)form._htVariantGroups[Number(type.dataset.groupType)].type=type.value;
  if(options)form._htVariantGroups[Number(options.dataset.groupOptions)].options=parseOptions(options.value);
  if(name||type||options)form._htVariantNeedsGeneration=true;
 });
 groupsEl.addEventListener("click",e=>{const b=e.target.closest("[data-remove-group]");if(!b)return;form._htVariantGroups.splice(Number(b.dataset.removeGroup),1);form._htVariantNeedsGeneration=true;renderGroups();});
 $("#variantAddGroup").addEventListener("click",()=>{form._htVariantGroups.push({name:"",type:"buttons",options:[]});form._htVariantNeedsGeneration=true;renderGroups();});
 $("#variantGenerate").addEventListener("click",()=>{
  form._htVariantGroups.forEach((g,i)=>{const el=groupsEl.querySelector('[data-group-options="'+i+'"]');if(el)g.options=parseOptions(el.value);const n=groupsEl.querySelector('[data-group-name="'+i+'"]');if(n)g.name=n.value.trim();const t=groupsEl.querySelector('[data-group-type="'+i+'"]');if(t)g.type=t.value;});
  if(!form._htVariantGroups.length||form._htVariantGroups.some(g=>!g.name||!g.options.length)){toast("Chaque groupe doit avoir un nom et au moins une valeur.",true);return;}
  if(new Set(form._htVariantGroups.map(g=>g.name.toLowerCase())).size!==form._htVariantGroups.length){toast("Les noms des groupes doivent être uniques.",true);return;}
  let combos=[{options:[]}];for(const g of form._htVariantGroups){combos=combos.flatMap(c=>g.options.map(o=>({options:[...c.options,{group:g.name,value:o.value}]})));if(combos.length>5000){toast("Plus de 5 000 combinaisons : réduisez les options.",true);return;}}
  const old=new Map(form._htVariants.map(v=>[JSON.stringify(v.options.map(o=>[o.group,o.value]).sort()),v]));
  form._htVariants=combos.map((c,i)=>{const key=JSON.stringify(c.options.map(o=>[o.group,o.value]).sort()),prior=old.get(key);return prior?{...prior,options:c.options,sort_order:i}:{sku:"",price:Number(form.elements.price.value||0),compare_at_price:form.elements.compare_at_price.value||"",price_adjustment:0,stock_quantity:0,is_active:true,sort_order:i,image_url:"",options:c.options,selection_key:key};});
  form._htVariantNeedsGeneration=false;renderRows();
 });
 rowsEl.addEventListener("change",e=>{const row=e.target.closest("[data-variant-row]"),field=e.target.dataset.vfield;if(!row||!field)return;const v=form._htVariants[Number(row.dataset.variantRow)];const previous=v[field];v[field]=field==="is_active"?e.target.value==="true":field==="price"||field==="price_adjustment"||field==="stock_quantity"?Number(e.target.value):field==="compare_at_price"?(e.target.value===""?"":Number(e.target.value)):e.target.value;const base=Number(form.elements.price.value||0);if(field==="price_adjustment"){v.price=Math.max(0,base+v.price_adjustment);row.querySelector('[data-vfield="price"]').value=v.price;}else if(field==="price"){v.price_adjustment=v.price-base;row.querySelector('[data-vfield="price_adjustment"]').value=v.price_adjustment.toFixed(2);}if(field==="sku"&&v.id&&previous!==v[field])toast("Attention : la modification du SKU ne change pas les références enregistrées dans les anciennes commandes.");});
 $("#variantSearch").addEventListener("input",()=>{const q=$("#variantSearch").value.trim().toLowerCase();rowsEl.querySelectorAll("[data-variant-row]").forEach(row=>{const v=form._htVariants[Number(row.dataset.variantRow)];row.hidden=!!q&&!([v.sku,...v.options.map(o=>o.value),String(v.stock_quantity)].join(" ").toLowerCase().includes(q));});});
 $("#variantApplyDelta").addEventListener("click",()=>{const delta=Number($("#variantBulkDelta").value||0);form._htVariants.forEach(v=>{v.price_adjustment=delta;v.price=Math.max(0,Number(form.elements.price.value||0)+delta);});renderRows();toast("Ajustement appliqué à toutes les combinaisons.");});
 $("#variantApplyStatus").addEventListener("click",()=>{const value=$("#variantBulkStatus").value;if(value==="")return;form._htVariants.forEach(v=>v.is_active=value==="true");renderRows();toast("Statut groupé mis à jour.");});
 rowsEl.addEventListener("click",e=>{const b=e.target.closest("[data-duplicate-variant],[data-move-up],[data-move-down]");if(!b)return;const i=Number(b.dataset.duplicateVariant??b.dataset.moveUp??b.dataset.moveDown),v=form._htVariants[i];if(b.hasAttribute("data-move-up")||b.hasAttribute("data-move-down")){const next=i+(b.hasAttribute("data-move-up")?-1:1);if(next<0||next>=form._htVariants.length)return;form._htVariants.splice(i,1);form._htVariants.splice(next,0,v);renderRows();return;}const target=form._htVariants[i+1];if(!target){toast("Aucune combinaison suivante pour recevoir ces réglages.");return;}target.price=v.price;target.price_adjustment=v.price_adjustment;target.compare_at_price=v.compare_at_price;target.stock_quantity=v.stock_quantity;target.is_active=v.is_active;target.image_url=v.image_url;target.sku=v.sku? v.sku+"-COPY":target.sku;renderRows();toast("Réglages copiés vers la combinaison suivante.");});
 renderGroups();renderRows();
}
async function uniqueProductSlug(value,excludeId){
 const base=slug(value)||"produit";
 for(let attempt=1;attempt<=1000;attempt++){
  const candidate=attempt===1?base:base+"-"+attempt;
  let query=db.from("products").select("id").eq("slug",candidate);
  if(excludeId)query=query.neq("id",excludeId);
  const check=await query.limit(1);
  if(check.error)throw check.error;
  if(!check.data?.length)return candidate;
 }
 throw new Error("Impossible de générer une URL unique pour ce produit. Modifiez le slug manuellement.");
}
async function saveProduct(form){
 const f=new FormData(form),id=f.get("id"),name=String(f.get("name")).trim(),items=form._htImageItems||[];
 const productSlug=await uniqueProductSlug(String(f.get("slug")||"").trim()||name,id);
 if(form._htVariantGroups?.length&&form._htVariantNeedsGeneration)throw new Error("Les groupes ou leurs options ont changé. Régénérez les combinaisons avant l’enregistrement.");
 if(form._htVariantGroups?.length&&!form._htVariants?.length)throw new Error("Générez au moins une combinaison avant l’enregistrement.");
 if(id&&!form._htVariantGroups?.length){const existing=await db.from("product_variant_groups").select("id").eq("product_id",id).eq("is_active",true).limit(1);if(existing.error)throw existing.error;if(existing.data?.length)throw new Error("Ce produit possède déjà des variantes. Désactivez-les individuellement ou restaurez leurs groupes avant de continuer.");}
 const payload={
  name,slug:productSlug,brand:String(f.get("brand")||"").trim()||null,sku:String(f.get("sku")||"").trim()||null,
  category_id:f.get("category_id")||null,price:Number(f.get("price")),compare_at_price:String(f.get("compare_at_price")||"").trim()===""?null:Number(f.get("compare_at_price")),
  stock_quantity:Number(f.get("stock_quantity")||0),low_stock_threshold:Number(f.get("low_stock_threshold")||0),status:f.get("status"),
  short_description:String(f.get("short_description")||""),description:String(f.get("description")||""),
  seo_title:String(f.get("seo_title")||"").trim()||null,seo_description:String(f.get("seo_description")||"").trim()||null,
  is_featured:f.has("is_featured"),is_new_arrival:f.has("is_new_arrival"),
  specifications:{...(state.products.find(x=>x.id===id)?.specifications||{}),variants:form._htVariantGroups?.length?[]:(state.products.find(x=>x.id===id)?.specifications?.variants||[]),
   details:String(f.get("technical_specs")||"").split(/\n+/).map(line=>{const parts=line.split("|");return {label:(parts.shift()||"").trim(),value:parts.join("|").trim()};}).filter(x=>x.label&&x.value),
   highlights:String(f.get("highlights")||"").split(/\n+/).map(x=>x.trim()).filter(Boolean),
   video_url:String(f.get("video_url")||"").trim()||null,badge_label:String(f.get("badge_label")||"").trim()||null,
   faq:String(f.get("product_faq")||"").split(/\n+/).map(line=>{const parts=line.split("|");return {question:(parts.shift()||"").trim(),answer:parts.join("|").trim()};}).filter(x=>x.question&&x.answer)}
 };
 if(!name)throw new Error("Le nom du produit est obligatoire.");
 if(!Number.isFinite(payload.price)||payload.price<0)throw new Error("Prix de vente invalide.");
 if(payload.compare_at_price!==null&&(!Number.isFinite(payload.compare_at_price)||payload.compare_at_price<0))throw new Error("Prix avant réduction invalide.");
 let result=id?await db.from("products").update(payload).eq("id",id).select("id").single():await db.from("products").insert(payload).select("id").single();
 if(result.error)throw result.error;const pid=result.data.id;
 const cost=String(f.get("cost_price")||"").trim();if(cost!==""){const c=await db.from("product_costs").upsert({product_id:pid,cost_price:Number(cost),updated_at:new Date().toISOString()});if(c.error)throw c.error;}
 if(form._htImagesChanged||items.some(x=>x.kind==="file")){
  const orderedUrls=[];
  for(let i=0;i<items.length;i++){
   const item=items[i];
   if(item.kind==="url"){orderedUrls.push({url:item.url,alt:item.label||name});continue;}
   const optimized=await normalizeProductImage(item.file),extension=optimized.type==="image/webp"?"webp":"jpg",path="products/"+pid+"/"+Date.now()+"-"+i+"-"+slug(item.file.name)+"."+extension;
   const up=await db.storage.from("product-images").upload(path,optimized,{contentType:optimized.type,upsert:false});if(up.error)throw up.error;
   const pub=db.storage.from("product-images").getPublicUrl(path);orderedUrls.push({url:pub.data.publicUrl,alt:name+" — image "+(i+1)});
  }
  const del=await db.from("product_images").delete().eq("product_id",pid);if(del.error)throw del.error;
  if(orderedUrls.length){const ins=await db.from("product_images").insert(orderedUrls.map((item,i)=>({product_id:pid,image_url:item.url,alt_text:item.alt,sort_order:i,is_primary:i===0})));if(ins.error)throw ins.error;}
 }
 if(form._htVariantGroups?.length){
  if(form._htVariantNeedsGeneration)throw new Error("Les groupes ou leurs options ont changé. Régénérez les combinaisons avant l’enregistrement.");
  const groups=form._htVariantGroups.map((g,i)=>({name:g.name.trim(),type:g.type||"buttons",sort_order:i,options:g.options.map((o,j)=>({value:o.value,color_hex:o.color_hex||null,image_url:o.image_url||null,sort_order:j}))}));
  const variants=(form._htVariants||[]).map((v,i)=>({selection_key:v.selection_key||JSON.stringify(v.options.map(o=>[o.group,o.value]).sort()),options:v.options,sku:v.sku||null,price:Math.max(0,Number(f.get("price")||0)+Number(v.price_adjustment||0)),compare_at_price:v.compare_at_price===""?null:Number(v.compare_at_price),price_adjustment:Number(v.price_adjustment||0),stock_quantity:Number(v.stock_quantity||0),is_active:!!v.is_active,sort_order:i,image_url:v.image_url||null}));
  if(variants.some(v=>!Number.isFinite(v.price)||v.price<0||!Number.isInteger(v.stock_quantity)||v.stock_quantity<0))throw new Error("Vérifiez le prix et le stock de chaque combinaison.");
  const saved=await db.rpc("save_product_variant_configuration",{p_product_id:pid,p_configuration:{groups,variants}});
  if(saved.error)throw saved.error;
 }else if(id){
  const {data:existingGroups,error:groupError}=await db.from("product_variant_groups").select("id").eq("product_id",pid).eq("is_active",true).limit(1);
  if(groupError)throw groupError;
  if(existingGroups?.length)throw new Error("Ce produit possède déjà des variantes. Ajoutez ou modifiez ses combinaisons avant de retirer les groupes.");
 }
 closeModal();await loadAll();render();toast("Produit enregistré.");
}
function orderModal(o){
 const {data:unused}= {data:null};
 openModal("Commande #"+o.order_number,'<div class="detail-grid"><div class="detail-box"><small>Client</small><b>'+esc(o.customer_name)+'</b></div><div class="detail-box"><small>Téléphone</small><b>'+esc(o.customer_phone)+'</b></div><div class="detail-box"><small>Ville</small><b>'+esc(o.shipping_city)+'</b></div><div class="detail-box"><small>Date</small><b>'+stamp(o.created_at)+'</b></div><div class="detail-box"><small>Adresse</small><b>'+esc(o.shipping_address)+'</b></div><div class="detail-box"><small>Total</small><b>'+money(o.total)+'</b></div></div><div class="panel-head" style="margin-top:20px"><h3>Articles</h3><span>'+status(o.status)+'</span></div><div id="orderItemsBox">Chargement des articles…</div><p class="subtle" style="margin-top:15px">'+esc(o.customer_note||"Aucune note client")+'</p>',true,'<a class="btn secondary" target="_blank" rel="noopener" href="https://wa.me/'+String(o.customer_phone||"").replace(/\D/g,"")+'">WhatsApp <span class="ht-arrow" aria-hidden="true"></span></a><button class="btn secondary" data-action="print-order" data-id="'+o.id+'">Imprimer</button><button class="btn primary" data-action="close-modal">Fermer</button>');
 db.from("order_items").select("*").eq("order_id",o.id).then(({data,error})=>{$("#orderItemsBox").innerHTML=error?esc(error.message):(data||[]).map(i=>'<div class="order-row"><div class="order-main"><b>'+esc(i.product_name)+(i.variant_label?' · '+esc(i.variant_label):'')+'</b><small>'+(i.sku?'SKU '+esc(i.sku)+' · ':'')+i.quantity+' × '+money(i.unit_price)+'</small></div><div class="order-amount">'+money(i.line_total)+'</div></div>').join("")||empty("Aucun article");});
}
async function adjustStock(id){
 const p=state.products.find(x=>x.id===id);openModal("Ajuster le stock",'<form id="stockForm"><input type="hidden" name="id" value="'+(id||"")+'"><label class="field">Produit<select name="product_id" required>'+state.products.map(x=>'<option value="'+x.id+'" '+(x.id===id?"selected":"")+'>'+esc(x.name)+' · '+x.stock_quantity+' en stock</option>').join("")+'</select></label><div class="modal-grid" style="margin-top:14px"><label class="field">Type<select name="type"><option value="restock">Réapprovisionnement (+)</option><option value="adjustment">Correction (+/-)</option><option value="return">Retour client (+)</option></select></label><label class="field">Quantité<input name="quantity" type="number" step="1" required></label><label class="field full">Motif<input name="reason" placeholder="Ex. Réception fournisseur"></label></div></form>',false,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" form="stockForm">Valider le mouvement</button>');
}
async function saveStock(form){
 const f=new FormData(form),p=state.products.find(x=>x.id===f.get("product_id")),qty=Number(f.get("quantity")),type=f.get("type"),delta=type==="adjustment"?qty:qty;
 if(!p||!qty)throw new Error("Produit ou quantité invalide.");
 if(type!=="adjustment"&&qty<=0)throw new Error("La quantité doit être positive.");const newQty=Number(p.stock_quantity)+delta;if(newQty<0)throw new Error("Le stock ne peut pas devenir négatif.");
 const result=await db.rpc("admin_adjust_inventory",{p_product_id:p.id,p_quantity_change:delta,p_movement_type:type,p_reason:String(f.get("reason")||"Ajustement manuel")});
 if(result.error)throw result.error;
 closeModal();await loadAll();render();toast("Stock mis à jour.");
}
function rateModal(r){openModal(r?"Modifier le tarif":"Ajouter une ville",'<form id="rateForm"><input type="hidden" name="id" value="'+(r?.id||"")+'"><label class="field">Ville<input name="city" required value="'+esc(r?.city||"")+'"></label><label class="field">Frais de livraison (DH)<input name="fee" type="number" min="0" step=".5" required value="'+(r?.fee??"")+'"></label></form>',false,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" form="rateForm">Enregistrer</button>');}
function expenseModal(){openModal("Nouvelle dépense",'<form id="expenseForm"><div class="modal-grid"><label class="field">Date<input name="expense_date" type="date" required value="'+new Date().toISOString().slice(0,10)+'"></label><label class="field">Montant (DH)<input name="amount" type="number" min="0" step=".01" required></label><label class="field full">Libellé<input name="label" required placeholder="Ex. Livraison transporteur"></label><label class="field">Catégorie<select name="category"><option value="delivery">Livraison</option><option value="packaging">Emballage</option><option value="marketing">Marketing</option><option value="operations">Opérations</option><option value="other">Autre</option></select></label><label class="field full">Note<textarea name="note"></textarea></label></div></form>',false,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" form="expenseForm">Enregistrer</button>');}
function offerModal(o){openModal(o?"Modifier la promotion":"Nouvelle promotion",'<form id="offerForm"><input type="hidden" name="id" value="'+(o?.id||"")+'"><div class="modal-grid"><label class="field full">Titre<input name="title" required value="'+esc(o?.title||"")+'"></label><label class="field full">Description<textarea name="description">'+esc(o?.description||"")+'</textarea></label><label class="field">Type<select name="discount_type"><option value="percentage" '+(o?.discount_type==="percentage"?"selected":"")+'>Pourcentage</option><option value="fixed_amount" '+(o?.discount_type==="fixed_amount"?"selected":"")+'>Montant fixe</option></select></label><label class="field">Valeur<input name="discount_value" type="number" min=".01" step=".01" required value="'+(o?.discount_value||"")+'"></label><label class="field">Code promo<input name="coupon_code" value="'+esc(o?.coupon_code||"")+'"></label><label class="field">Début<input name="starts_at" type="date" value="'+(o?.starts_at?o.starts_at.slice(0,10):"")+'"></label><label class="field">Fin<input name="ends_at" type="date" value="'+(o?.ends_at?o.ends_at.slice(0,10):"")+'"></label><label class="check-row"><input name="is_active" type="checkbox" '+(o?.is_active!==false?"checked":"")+'> Promotion active</label></div></form>',true,'<button class="btn secondary" data-action="close-modal">Annuler</button><button class="btn primary" form="offerForm">Enregistrer</button>');}
function customerModal(c){
 const orders=state.orders.filter(o=>o.customer_id===c.id);
 openModal("Fiche client",'<div class="detail-grid"><div class="detail-box"><small>Nom</small><b>'+esc(c.full_name)+'</b></div><div class="detail-box"><small>Téléphone</small><b>'+esc(c.phone)+'</b></div><div class="detail-box"><small>Ville</small><b>'+esc(c.city||"—")+'</b></div><div class="detail-box"><small>Commandes</small><b>'+orders.length+'</b></div><div class="detail-box"><small>Total des commandes</small><b>'+money(orders.reduce((n,o)=>n+Number(o.total),0))+'</b></div><div class="detail-box"><small>Client depuis</small><b>'+date(c.created_at)+'</b></div></div><h3 style="margin-top:22px">Historique des commandes</h3>'+orderRows(orders),true,'<button class="btn secondary" data-action="close-modal">Fermer</button>');
}
function exportCSV(rows,name){const csv="\ufeff"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name+".csv";a.click();URL.revokeObjectURL(a.href);}
function bindFilters(){
 $("#productSearch")?.addEventListener("input",filterProducts);$("#productStatus")?.addEventListener("change",filterProducts);$("#categorySearchAdmin")?.addEventListener("input",filterCategoriesAdmin);$("#categoryFilterAdmin")?.addEventListener("change",filterCategoriesAdmin);
 $("#orderSearch")?.addEventListener("input",filterOrders);$("#orderStatus")?.addEventListener("change",filterOrders);
 $("#customerSearch")?.addEventListener("input",filterCustomers);$("#inventorySearch")?.addEventListener("input",filterInventory);
 $("#analyticsRange")?.addEventListener("change",e=>{state.range=e.target.value;render();});
}
function filterProducts(){const q=($("#productSearch")?.value||"").toLowerCase(),s=$("#productStatus")?.value||"";$$('#productRows tr').forEach(tr=>{const p=state.products.find(x=>x.id===tr.querySelector("[data-id]")?.dataset.id)||null;const text=tr.innerText.toLowerCase();tr.hidden=!(text.includes(q)&&(!s||text.includes(({active:"actif",draft:"brouillon",archived:"archivé"}[s]))));});}
function filterOrders(){const q=($("#orderSearch")?.value||"").toLowerCase(),s=$("#orderStatus")?.value||"";$$('#orderRows tr').forEach(tr=>{const o=state.orders.find(x=>x.id===tr.dataset.order);tr.hidden=!(o&&(String(o.order_number).includes(q)||o.customer_name.toLowerCase().includes(q)||o.customer_phone.includes(q))&&(!s||o.status===s));});}
function filterCustomers(){const q=($("#customerSearch")?.value||"").toLowerCase();$$('#customerRows tr').forEach(tr=>tr.hidden=!tr.innerText.toLowerCase().includes(q));}
function filterInventory(){const q=($("#inventorySearch")?.value||"").toLowerCase();$$('#pageContent tbody tr').forEach(tr=>tr.hidden=!tr.innerText.toLowerCase().includes(q));}
async function onAction(el){
 const a=el.dataset.action,id=el.dataset.id;
 try{
 if(a==="close-modal")closeModal();
 else if(a==="refresh"){await loadAll();render();toast("Données actualisées.");}
 else if(a==="new-product")productModal();
 else if(a==="new-category")categoryModal();
 else if(a==="edit-category")categoryModal(state.categories.find(c=>c.id===id));
 else if(a==="delete-category"){const c=state.categories.find(x=>x.id===id),linked=state.products.filter(p=>p.category_id===id).length;if(linked){throw new Error("Cette catégorie contient "+linked+" produit(s). Réaffectez-les à une autre catégorie avant de la supprimer.");}if(confirm("Supprimer définitivement la catégorie « "+(c?.name||"")+" » ?")){const r=await db.from("categories").delete().eq("id",id);if(r.error)throw r.error;await loadAll();render();toast("Catégorie supprimée.");}}
 else if(a==="edit-product")productModal(state.products.find(p=>p.id===id));
 else if(a==="delete-product"){if(confirm("Supprimer définitivement ce produit ?")){const r=await db.from("products").delete().eq("id",id);if(r.error)throw r.error;await loadAll();render();toast("Produit supprimé.");}}
 else if(a==="toggle-product"){const p=state.products.find(x=>x.id===id),next=p.status==="active"?"archived":"active";const r=await db.from("products").update({status:next}).eq("id",id);if(r.error)throw r.error;await loadAll();render();toast("Statut modifié.");}
 else if(a==="order-detail")orderModal(state.orders.find(o=>o.id===id));
 else if(a==="print-order"){const o=state.orders.find(x=>x.id===id);const items=await db.from("order_items").select("*").eq("order_id",id);const w=window.open("","_blank");w.document.write('<html><head><title>Commande #'+o.order_number+'</title><style>body{font:14px Arial;padding:35px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}</style></head><body><h1>HIGHEND TECH</h1><h2>Bon de commande #'+o.order_number+'</h2><p>'+esc(o.customer_name)+' · '+esc(o.customer_phone)+'<br>'+esc(o.shipping_address)+' · '+esc(o.shipping_city)+'</p><table><tr><th>Article</th><th>Qté</th><th>Prix</th></tr>'+(items.data||[]).map(i=>'<tr><td>'+esc(i.product_name)+'</td><td>'+i.quantity+'</td><td>'+money(i.line_total)+'</td></tr>').join("")+'</table><h2>Total : '+money(o.total)+'</h2></body></html>');w.document.close();w.print();}
 else if(a==="stock-adjust")adjustStock(id);
 else if(a==="new-rate")rateModal();
 else if(a==="edit-rate")rateModal(state.rates.find(x=>x.id===id));
 else if(a==="delete-rate"){if(confirm("Supprimer ce tarif ?")){const r=await db.from("shipping_rates").delete().eq("id",id);if(r.error)throw r.error;await loadAll();render();}}
 else if(a==="new-expense")expenseModal();
 else if(a==="delete-expense"){if(confirm("Supprimer cette dépense ?")){const r=await db.from("store_expenses").delete().eq("id",id);if(r.error)throw r.error;await loadAll();render();}}
 else if(a==="new-offer")offerModal();
 else if(a==="edit-offer")offerModal(state.offers.find(x=>x.id===id));
 else if(a==="delete-offer"){if(confirm("Supprimer cette promotion ?")){const r=await db.from("offers").delete().eq("id",id);if(r.error)throw r.error;await loadAll();render();}}
 else if(a==="customer-detail")customerModal(state.customers.find(x=>x.id===id));
 else if(a==="save-hero"){const product=$("#heroProduct").value;const section=state.sections.find(x=>x.section_key==="hero");const payload={section_key:"hero",title:"Produit à la une",is_enabled:true,selected_product_id:product||null};const r=section?await db.from("storefront_sections").update(payload).eq("id",section.id):await db.from("storefront_sections").insert(payload);if(r.error)throw r.error;await loadAll();render();toast("Produit à la une enregistré.");}
 else if(a==="edit-section"){const s=state.sections.find(x=>x.id===id);if(s)sectionModal(s);}
 else if(a==="section-up"||a==="section-down"){const ix=state.sections.findIndex(x=>x.id===id),to=ix+(a==="section-up"?-1:1);if(to<0||to>=state.sections.length)return;const one=state.sections[ix],two=state.sections[to];await db.from("storefront_sections").update({sort_order:two.sort_order}).eq("id",one.id);await db.from("storefront_sections").update({sort_order:one.sort_order}).eq("id",two.id);await loadAll();render();}
 else if(a==="export-orders")exportCSV([["Commande","Client","Téléphone","Date","Ville","Total","Statut"],...state.orders.map(o=>[o.order_number,o.customer_name,o.customer_phone,o.created_at,o.shipping_city,o.total,statusLabel(o.status)])],"highend-commandes");
 else if(a==="export-analytics")exportCSV([["Commande","Date","Client","Total","Statut"],...state.orders.map(o=>[o.order_number,o.created_at,o.customer_name,o.total,statusLabel(o.status)])],"highend-analyses");
 }catch(e){fail(e);}
}
document.addEventListener("click",e=>{const el=e.target.closest("[data-action],[data-page]");if(!el)return;if(el.classList.contains("modal-backdrop")&&e.target!==el)return;if(el.dataset.page){navigate(el.dataset.page);return;}onAction(el);});
document.addEventListener("submit",async e=>{
 e.preventDefault();const f=e.target;
 try{
 if(f.id==="loginForm"){const {data,error}=await db.auth.signInWithPassword({email:$("#loginEmail").value,password:$("#loginPassword").value});if(error)throw error;await enter(data.user);}
 if(f.id==="productForm")await saveProduct(f);
 if(f.id==="categoryForm")await saveCategory(f);
 if(f.id==="stockForm")await saveStock(f);
 if(f.id==="rateForm"){const d=Object.fromEntries(new FormData(f));const r=d.id?await db.from("shipping_rates").update({city:d.city,fee:Number(d.fee)}).eq("id",d.id):await db.from("shipping_rates").insert({city:d.city,fee:Number(d.fee)});if(r.error)throw r.error;closeModal();await loadAll();render();toast("Tarif enregistré.");}
 if(f.id==="expenseForm"){const d=Object.fromEntries(new FormData(f));d.amount=Number(d.amount);d.created_by=state.user.id;const r=await db.from("store_expenses").insert(d);if(r.error)throw r.error;closeModal();await loadAll();render();toast("Dépense enregistrée.");}
 if(f.id==="sectionForm"){const d=Object.fromEntries(new FormData(f));const id=d.id;delete d.id;const r=await db.from("storefront_sections").update(d).eq("id",id);if(r.error)throw r.error;closeModal();await loadAll();render();toast("Section mise à jour.");}
 if(f.id==="offerForm"){const d=Object.fromEntries(new FormData(f));const id=d.id;delete d.id;d.discount_value=Number(d.discount_value);d.is_active=f.elements.is_active.checked;d.starts_at=d.starts_at||null;d.ends_at=d.ends_at||null;const r=id?await db.from("offers").update(d).eq("id",id):await db.from("offers").insert(d);if(r.error)throw r.error;closeModal();await loadAll();render();toast("Promotion enregistrée.");}
 if(f.id==="settingsForm"||f.id==="shippingForm"){const d=Object.fromEntries(new FormData(f));if(f.id==="shippingForm"){d.default_shipping_fee=Number(d.default_shipping_fee);d.free_shipping_threshold=d.free_shipping_threshold===""?null:Number(d.free_shipping_threshold);}const r=await db.from("store_settings").update(d).eq("id",1);if(r.error)throw r.error;await loadAll();render();toast("Paramètres enregistrés.");}
 }catch(err){fail(err);}
});
document.addEventListener("change",async e=>{
 const el=e.target;
 try{
 if(el.classList.contains("order-status-select")){const r=await db.from("orders").update({status:el.value}).eq("id",el.dataset.id);if(r.error)throw r.error;const o=state.orders.find(x=>x.id===el.dataset.id);if(o)o.status=el.value;$("#pendingBadge").textContent=state.orders.filter(x=>["pending","confirmed","processing"].includes(x.status)).length;toast("Statut de commande mis à jour.");}
 if(el.classList.contains("section-toggle")){const r=await db.from("storefront_sections").update({is_enabled:el.checked}).eq("id",el.dataset.id);if(r.error)throw r.error;toast("Section mise à jour.");}
 if(el.classList.contains("rate-toggle")){const r=await db.from("shipping_rates").update({is_active:el.checked}).eq("id",el.dataset.id);if(r.error)throw r.error;toast("Tarif mis à jour.");}
 }catch(err){fail(err);}
});
$("#mainNav").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b)navigate(b.dataset.page);});
$("#sidebarToggle").addEventListener("click",()=>{if(innerWidth<=720)document.body.classList.toggle("mobile-nav");else document.body.classList.toggle("collapsed");});
$("#themeToggle").addEventListener("click",()=>{state.theme=state.theme==="dark"?"light":"dark";document.body.classList.toggle("dark",state.theme==="dark");localStorage.setItem("ht-admin-theme",state.theme);});
$("#refreshBtn").addEventListener("click",async()=>{try{await loadAll();render();toast("Données actualisées.");}catch(e){fail(e);}});
$("#logoutBtn").addEventListener("click",async()=>{await db.auth.signOut();state.user=null;$("#app").hidden=true;$("#loginScreen").hidden=false;});
db?.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"){ $("#app").hidden=true;$("#loginScreen").hidden=false;}});
let ordersChannel=null;
function subscribeOrders(){if(ordersChannel)db.removeChannel(ordersChannel);ordersChannel=db.channel("ht-admin-orders").on("postgres_changes",{event:"INSERT",schema:"public",table:"orders"},async payload=>{toast("Nouvelle commande reçue · #"+(payload.new.order_number||""));try{await loadAll();if(["overview","orders"].includes(state.page))render();}catch(e){fail(e);}}).subscribe();}
window.addEventListener("resize",()=>{if(innerWidth>720)document.body.classList.remove("mobile-nav");});
authStart().catch(fail);
})();