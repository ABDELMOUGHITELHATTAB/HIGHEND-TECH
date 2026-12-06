(() => {
"use strict";
const db=window.HT_SUPABASE;
if(!db)return;
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug=s=>String(s||"gadgets").toLowerCase();
const money=n=>Number(n||0).toLocaleString("fr-FR")+" DH";
const urlFor=p=>"product.html?"+new URLSearchParams({product_id:p.id,name:p.name,price:String(p.price),image:p.image||"",category:p.category||"gadgets",description:p.description||""}).toString();
const categoryMap=value=>String(value||"gadgets").trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,"")||"gadgets";
const categoryIcon=name=>{const s=String(name||"").toLowerCase();if(/audio|son|écoute/.test(s))return"♪";if(/charge|énergie|câble|power/.test(s))return"ϟ";if(/protection|coque|écran/.test(s))return"◈";if(/montre|watch/.test(s))return"◷";if(/support|holder/.test(s))return"⌁";return"✳";};
function card(p,label){const image=p.product_images?.slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";p.image=image;p.category=categoryMap(p.categories?.slug||p.categories?.name||"gadgets");p.description=p.short_description||p.description||"Un accessoire soigneusement sélectionné par HIGHEND TECH.";return '<article class="product productClickable" tabindex="0" role="link" data-cat="'+safe(p.category)+'" data-name="'+safe((p.name+" "+(p.sku||"")).toLowerCase())+'"><div class="photo"><label>'+safe(label)+'</label><img loading="lazy" src="'+safe(image)+'" alt="'+safe(p.name)+'"></div><div class="prodInfo"><div><small>'+safe(p.categories?.name||"HIGHEND TECH")+'</small><h3>'+safe(p.name)+'</h3></div><b>'+money(p.price)+'</b></div><p>'+safe(p.description)+'</p></article>';}
function applyFilters(){
 const q=$("#searchInput")?.value.trim().toLowerCase()||"",active=document.querySelector(".categoryLink.active")?.dataset.filter||"all";
 document.querySelectorAll("#catalogue .productsGrid .product").forEach(el=>{const match=(active==="all"||el.dataset.cat===active)&&(!q||el.dataset.name.includes(q)||el.innerText.toLowerCase().includes(q));el.hidden=!match;});
 const visible=[...document.querySelectorAll("#catalogue .productsGrid .product")].filter(x=>!x.hidden).length;
 const count=$("#countLabel");if(count)count.textContent=String(visible).padStart(2,"0")+" ARTICLES";
 const empty=$("#empty");if(empty)empty.hidden=visible>0;
}
function $(s){return document.querySelector(s);}
async function init(){
 try{
 await (window.HT_SUPABASE_READY||Promise.resolve());
 const [pr,sr,cr,st]=await Promise.all([
 db.from("products").select("id,name,price,short_description,description,status,is_featured,is_best_seller,is_new_arrival,stock_quantity,categories(name,slug),product_images(image_url,sort_order,is_primary)").eq("status","active").gt("stock_quantity",0).order("created_at",{ascending:false}),
 db.from("storefront_sections").select("*").order("sort_order"),
 db.from("categories").select("name,slug,sort_order").eq("is_active",true).order("sort_order"),
 db.from("store_settings").select("whatsapp_phone,store_name").eq("id",1).maybeSingle()
 ]);
 if(pr.error||!pr.data?.length)return;
 const products=pr.data,sections=sr.data||[],section=k=>sections.find(s=>s.section_key===k);
 const setVisible=(key,selector)=>{const s=section(key),el=$(selector);if(el&&s)el.hidden=!s.is_enabled;};
 setVisible("hero","#featuredProduct");setVisible("best_sellers","#catalogue");setVisible("campaign",".campaignSlide");setVisible("new_arrivals","#newArrivals");setVisible("offers","#offers");setVisible("categories","#categories");setVisible("shipping","#shipping");setVisible("packs","#packs");setVisible("faq","#faq");
 const sectionSelectors={best_sellers:"#catalogue",campaign:".campaignSlide",new_arrivals:"#newArrivals",offers:"#offers",categories:"#categories",shipping:"#shipping",packs:"#packs",faq:"#faq"};
 const main=$("main#top"),ticker=main?.querySelector(".ticker");let anchor=ticker;
 if(main&&anchor){sections.filter(s=>sectionSelectors[s.section_key]).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).forEach(s=>{const node=$(sectionSelectors[s.section_key]);if(node){main.insertBefore(node,anchor.nextSibling);anchor=node;}});}
 const best=products.filter(p=>p.is_best_seller).slice(0,4),bestList=best.length?best:products.slice(0,4);
 const newList=products.filter(p=>p.is_new_arrival).slice(0,4);
 const bestGrid=$("#catalogue .productsGrid");if(bestGrid)bestGrid.innerHTML=bestList.map(p=>card(p,best.length?"TOP VENTE":"SÉLECTION")).join("");
 const newGrid=$("#newArrivals .productsGrid");if(newGrid){newGrid.innerHTML=newList.map(p=>card(p,"NOUVEAU")).join("");if(!newList.length){const sec=$("#newArrivals");if(sec)sec.hidden=true;}}
 const campaign=section("campaign");
 if(campaign){
  const heading=$(".campaignCopy h2"),copy=$(".campaignCopy>p:not(.eyebrow)"),bannerImage=$(".campaignVisual img"),cta=$(".campaignBtn");
  if(campaign.title&&campaign.title!=="Campagne"&&heading)heading.textContent=campaign.title;
  if(campaign.subtitle&&campaign.subtitle!=="Le bon choix, au bon moment"&&copy)copy.textContent=campaign.subtitle;
  if(campaign.image_url&&bannerImage)bannerImage.src=campaign.image_url;
  if(campaign.button_label&&cta)cta.textContent=campaign.button_label;
  if(campaign.button_url&&cta)cta.href=campaign.button_url;
 }
 const hero=section("hero"),heroProduct=products.find(p=>p.id===hero?.selected_product_id)||products.find(p=>p.is_featured)||bestList[0];
 if(heroProduct){const image=heroProduct.product_images?.slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";const n=$("#featuredName"),d=$("#featuredDescription"),price=$("#featuredPrice"),img=$("#featuredImage"),link=$("#featuredLink");if(n)n.textContent=heroProduct.name;if(d)d.textContent=heroProduct.short_description||heroProduct.description||"";if(price)price.innerHTML=money(heroProduct.price).replace(" DH"," <i>DH</i>");if(img){img.src=image;img.alt=heroProduct.name;}if(link)link.href=urlFor({...heroProduct,image,category:categoryMap(heroProduct.categories?.slug||heroProduct.categories?.name)});}
 const mini=$("#categories .miniCatGrid");if(mini&&cr.data?.length){mini.innerHTML=cr.data.slice(0,6).map(c=>'<a href="category.html?slug='+encodeURIComponent(c.slug||categoryMap(c.name))+'"><span class="miniIcon" aria-hidden="true">'+categoryIcon(c.name)+'</span><b>'+safe(c.name)+'</b><small>Explorer la sélection</small><i><span class="ht-arrow" aria-hidden="true"></span></i></a>').join("")+'<a class="miniCatAll" href="category.html?view=all"><span class="miniIcon" aria-hidden="true">＋</span><b>Toutes les catégories</b><small>Voir la boutique complète</small><i><span class="ht-arrow" aria-hidden="true"></span></i></a>';}
 const nav=$("#nav");if(nav&&cr.data?.length){const visibleCats=cr.data.slice(0,7);nav.innerHTML=visibleCats.map(c=>'<a href="category.html?slug='+encodeURIComponent(c.slug||categoryMap(c.name))+'" class="categoryLink">'+safe(c.name)+'</a>').join("")+'<a href="category.html?view=all" class="categoryLink categoryAllLink">Toutes les catégories <span aria-hidden="true">↗</span></a>';}
 document.querySelectorAll("#catalogue .product,#newArrivals .product").forEach(el=>{const p=products.find(x=>el.dataset.name.startsWith(x.name.toLowerCase()));if(!p)return;el.addEventListener("click",()=>location.href=urlFor({...p,image:p.image,category:p.category}));el.addEventListener("keydown",e=>{if(e.key==="Enter")location.href=urlFor({...p,image:p.image,category:p.category});});});
 $("#searchInput")?.addEventListener("input",applyFilters);
 const phone=st.data?.whatsapp_phone;if(phone){document.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{const u=new URL(a.href);u.pathname="/"+phone.replace(/\D/g,"");a.href=u.toString();});}
 }catch(e){console.warn("[HIGHEND TECH] Storefront sync unavailable:",e);}
}
init();
})();