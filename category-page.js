(() => {
"use strict";
const db=window.HT_SUPABASE;
const params=new URLSearchParams(location.search);
const viewAll=params.get("view")==="all"||!params.get("slug");
const slug=params.get("slug")||"";
const $=s=>document.querySelector(s);
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n||0).toLocaleString("fr-FR")+" DH";
const iconFor=name=>{const s=String(name||"").toLowerCase();if(/audio|son|écoute/.test(s))return"♪";if(/charge|énergie|câble|power/.test(s))return"ϟ";if(/protection|coque|écran/.test(s))return"◈";if(/montre|watch/.test(s))return"◷";if(/support|holder/.test(s))return"⌁";return"✳";};
let products=[];
let activeCategory=null;
function productUrl(p){const image=p.product_images?.slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";return "product.html?"+new URLSearchParams({product_id:p.id,name:p.name,price:String(p.price),image,category:p.categories?.slug||"",description:p.short_description||p.description||""});}
function renderDirectory(categories){
 $("#categoryCount").textContent=categories.length+" catégories";
 $("#categoryDirectory").innerHTML=categories.length?categories.map((c,i)=>'<a class="categoryTile" href="category.html?slug='+encodeURIComponent(c.slug)+'"><div class="categoryTileMedia">'+(c.image_url?'<img loading="lazy" src="'+safe(c.image_url)+'" alt="'+safe(c.name)+'">' : '<span class="material-symbols-rounded">'+safe(c.icon_name||"category")+'</span>')+'<span class="categoryTileNumber">'+String(i+1).padStart(2,"0")+'</span></div><div class="categoryTileCopy"><h2>'+safe(c.name)+'</h2><p>'+safe(c.description||"Découvrez la sélection HIGHEND TECH.")+'</p></div><span class="categoryTileArrow" aria-hidden="true">↗</span></a>').join(""):'<p class="categoryLoading">Aucune catégorie disponible pour le moment. Revenez bientôt.</p>';
}
function renderProducts(){
 const sort=$("#categorySort").value;
 let list=products.filter(p=>p.categories?.slug===activeCategory?.slug);
 if(sort==="price-low")list.sort((a,b)=>Number(a.price)-Number(b.price));
 else if(sort==="price-high")list.sort((a,b)=>Number(b.price)-Number(a.price));
 else if(sort==="name")list.sort((a,b)=>a.name.localeCompare(b.name,"fr"));
 else list.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 $("#categoryProductGrid").innerHTML=list.map(p=>{const image=p.product_images?.slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";return '<a class="categoryProductCard" href="'+productUrl(p)+'"><div class="categoryProductMedia"><img loading="lazy" src="'+safe(image)+'" alt="'+safe(p.name)+'"></div><small>'+safe(activeCategory.name)+'</small><h3>'+safe(p.name)+'</h3><strong>'+money(p.price)+'</strong></a>';}).join("");
 $("#categoryEmpty").hidden=list.length>0;
}
async function init(){
 if(!db){$("#categoryDirectory").innerHTML='<p class="categoryLoading">Le catalogue est momentanément indisponible.</p>';return;}
 try{
 await (window.HT_SUPABASE_READY||Promise.resolve());
 const [cr,pr]=await Promise.all([
 db.from("categories").select("id,name,slug,description,image_url,icon_name,sort_order,nav_sort_order,is_nav_visible,is_featured,featured_sort_order").eq("is_active",true).order("sort_order"),
 db.from("products").select("id,name,price,short_description,description,status,stock_quantity,created_at,categories(name,slug),product_images(image_url,sort_order,is_primary)").eq("status","active").gt("stock_quantity",0).order("created_at",{ascending:false})
 ]);
 if(cr.error)throw cr.error;if(pr.error)throw pr.error;
 const categories=cr.data||[];products=pr.data||[];
 if(viewAll){
  document.title="Toutes les catégories — HIGHEND TECH";
  $("#categoryTitle").textContent="Toutes les catégories.";
  $("#categoryCrumb").textContent="Toutes les catégories";
  $("#categoryDescription").textContent="Explorez nos univers et trouvez rapidement l'accessoire adapté à votre quotidien.";
  renderDirectory(categories);
 }else{
  activeCategory=categories.find(c=>c.slug===slug)||null;
  if(!activeCategory){$("#categoryTitle").textContent="Catégorie introuvable.";$("#categoryCrumb").textContent="Introuvable";$("#categoryDescription").textContent="Cette catégorie n'existe pas ou n'est plus disponible.";$("#categoryDirectory").innerHTML='<a class="categoryTile" href="category.html?view=all"><h2>Retour aux catégories</h2><p>Explorer toutes les catégories</p></a>';return;}
  document.title=activeCategory.name+" — HIGHEND TECH";
  $("#categoryTitle").textContent=activeCategory.name+".";
  $("#categoryCrumb").textContent=activeCategory.name;
  $("#categoryDescription").textContent=activeCategory.description||"Découvrez les produits disponibles dans la catégorie "+activeCategory.name+".";
  $("#categoryCount").textContent=products.filter(p=>p.categories?.slug===activeCategory.slug).length+" produits disponibles";
  $("#categoryDirectory").hidden=true;
  $("#categoryProductsSection").hidden=false;
  $("#listingTitle").textContent=activeCategory.name+".";
  $("#listingDescription").textContent=activeCategory.description||"Une sélection HIGHEND TECH dans cet univers.";
  renderProducts();
 }
 const runCategorySearch=()=>{const q=$("#categorySearch").value.trim().toLowerCase();const selector=viewAll?".categoryTile":".categoryProductCard";document.querySelectorAll(selector).forEach(el=>el.hidden=Boolean(q)&&!el.innerText.toLowerCase().includes(q));};
 $("#categorySearch").addEventListener("input",runCategorySearch);
 $("#searchGo").addEventListener("click",runCategorySearch);
 $("#categorySort").addEventListener("change",renderProducts);
 }catch(err){console.error("[HIGHEND TECH] Category page:",err);$("#categoryDirectory").innerHTML='<p class="categoryLoading">Impossible de charger les catégories. Réessayez dans quelques instants.</p>';}
}
init();
})();