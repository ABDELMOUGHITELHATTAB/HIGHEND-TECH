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
 const dynamicSections=["#featuredProduct","#catalogue","#newArrivals","#offers","#categories","#packs"];
 dynamicSections.forEach(selector=>{const el=$(selector);if(el)el.hidden=true;});
 try{
 await (window.HT_SUPABASE_READY||Promise.resolve());
 const [pr,sr,cr,st,of]=await Promise.all([
 db.from("products").select("id,name,price,short_description,description,status,is_featured,is_best_seller,is_new_arrival,stock_quantity,categories(name,slug),product_images(image_url,sort_order,is_primary)").eq("status","active").gt("stock_quantity",0).order("created_at",{ascending:false}),
 db.from("storefront_sections").select("*").order("sort_order"),
 db.from("categories").select("id,name,slug,description,image_url,icon_name,sort_order,is_active,is_nav_visible,nav_sort_order,is_featured,featured_sort_order").eq("is_active",true).order("sort_order"),
 db.from("store_settings").select("whatsapp_phone,store_name").eq("id",1).maybeSingle(),
 db.from("offers").select("id,title,description,discount_type,discount_value,coupon_code,starts_at,ends_at,is_active").eq("is_active",true).order("created_at",{ascending:false})
 ]);
 if(pr.error)throw pr.error;if(cr.error)throw cr.error;
 const products=pr.data||[],sections=sr.data||[],categories=cr.data||[],section=k=>sections.find(s=>s.section_key===k);
 const setVisible=(key,selector)=>{const s=section(key),el=$(selector);if(el&&s)el.hidden=!s.is_enabled;};
 setVisible("hero","#featuredProduct");setVisible("best_sellers","#catalogue");setVisible("campaign",".campaignSlide");setVisible("new_arrivals","#newArrivals");setVisible("offers","#offers");setVisible("categories","#categories");setVisible("shipping","#shipping");setVisible("packs","#packs");setVisible("faq","#faq");
 const sectionSelectors={best_sellers:"#catalogue",campaign:".campaignSlide",new_arrivals:"#newArrivals",offers:"#offers",categories:"#categories",shipping:"#shipping",packs:"#packs",faq:"#faq"};
 const main=$("main#top"),ticker=main?.querySelector(".ticker");let anchor=ticker;
 if(main&&anchor){sections.filter(s=>sectionSelectors[s.section_key]).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).forEach(s=>{const node=$(sectionSelectors[s.section_key]);if(node){main.insertBefore(node,anchor.nextSibling);anchor=node;}});}
 const best=products.filter(p=>p.is_best_seller).slice(0,4),bestList=best.length?best:products.slice(0,4);
 const newList=products.filter(p=>p.is_new_arrival).slice(0,4);
 const bestGrid=$("#catalogue .productsGrid");if(bestGrid&&bestList.length&&section("best_sellers")?.is_enabled!==false){bestGrid.innerHTML=bestList.map(p=>card(p,best.length?"TOP VENTE":"SÉLECTION")).join("");$("#catalogue").hidden=false;}else $("#catalogue").hidden=true;
 const newGrid=$("#newArrivals .productsGrid");if(newGrid&&newList.length&&section("new_arrivals")?.is_enabled!==false){newGrid.innerHTML=newList.map(p=>card(p,"NOUVEAU")).join("");$("#newArrivals").hidden=false;}else $("#newArrivals").hidden=true;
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
 if(heroProduct&&section("hero")?.is_enabled!==false){const image=heroProduct.product_images?.slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";const n=$("#featuredName"),d=$("#featuredDescription"),price=$("#featuredPrice"),img=$("#featuredImage"),link=$("#featuredLink");if(n)n.textContent=heroProduct.name;if(d)d.textContent=heroProduct.short_description||heroProduct.description||"";if(price)price.innerHTML=money(heroProduct.price).replace(" DH"," <i>DH</i>");if(img){img.src=image;img.alt=heroProduct.name;}if(link)link.href=urlFor({...heroProduct,image,category:categoryMap(heroProduct.categories?.slug||heroProduct.categories?.name)});$("#featuredProduct").hidden=false;}else $("#featuredProduct").hidden=true;
 const offerGrid=$(".offerCards"),now=Date.now();
 const dateBoundary=(value,endOfDay=false)=>{
  if(!value)return null;
  const raw=String(value),dateOnly=raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if(dateOnly){const y=Number(dateOnly[1]),m=Number(dateOnly[2])-1,d=Number(dateOnly[3]);return endOfDay?new Date(y,m,d,23,59,59,999).getTime():new Date(y,m,d,0,0,0,0).getTime();}
  return new Date(raw).getTime();
 };
 const offersEnabled=section("offers")?.is_enabled!==false;
 const liveOffers=(of.error?[]:(of.data||[])).filter(o=>{
  if(o.is_active===false)return false;
  const startsAt=dateBoundary(o.starts_at),endsAt=dateBoundary(o.ends_at,true);
  return (startsAt===null||(Number.isFinite(startsAt)&&startsAt<=now))&&(endsAt===null||(Number.isFinite(endsAt)&&endsAt>=now));
 }).slice(0,3);
 if(offerGrid&&liveOffers.length&&section("offers")?.is_enabled!==false){
  offerGrid.innerHTML=liveOffers.map(o=>{
   const discount=String(o.discount_type)==="percentage"?Number(o.discount_value)+"%":money(o.discount_value);
   return '<article class="offerCard"><div class="offerImage"><span>'+safe(discount)+' OFF</span><div class="offerVisualMark" aria-hidden="true">HT</div></div><div><small>OFFRE HIGHEND TECH</small><h3>'+safe(o.title)+'</h3><p class="offerDescription">'+safe(o.description||"Offre disponible selon conditions.")+'</p>'+(o.coupon_code?'<p class="offerCoupon">Code : <b>'+safe(o.coupon_code)+'</b></p>':'')+'</div></article>';
  }).join("");
  $("#offers").hidden=false;
 }
 if($("#offers"))$("#offers").hidden=!liveOffers.length||!offersEnabled;
 $("#packs").hidden=true;
 const featuredCats=categories.filter(c=>c.is_featured).sort((a,b)=>Number(a.featured_sort_order)-Number(b.featured_sort_order)||Number(a.sort_order)-Number(b.sort_order)).slice(0,4);
 const mini=$("#featuredCategoryGrid"),miniSection=$("#categories");if(mini&&miniSection){miniSection.hidden=!featuredCats.length||section("categories")?.is_enabled===false;mini.dataset.count=String(featuredCats.length);mini.innerHTML=featuredCats.map(c=>'<a href="category.html?slug='+encodeURIComponent(c.slug)+'"><span class="miniIcon material-symbols-rounded" aria-hidden="true">'+safe(c.icon_name||"category")+'</span><b>'+safe(c.name)+'</b><small>'+safe(c.description||"Découvrez notre sélection") .slice(0,68)+'</small><i><span class="ht-arrow" aria-hidden="true"></span></i></a>').join("");}
 
 document.querySelectorAll("#catalogue .product,#newArrivals .product").forEach(el=>{const p=products.find(x=>el.dataset.name.startsWith(x.name.toLowerCase()));if(!p)return;el.addEventListener("click",()=>location.href=urlFor({...p,image:p.image,category:p.category}));el.addEventListener("keydown",e=>{if(e.key==="Enter")location.href=urlFor({...p,image:p.image,category:p.category});});});
 $("#searchInput")?.addEventListener("input",applyFilters);
 const phone=st.data?.whatsapp_phone;if(phone){document.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{const u=new URL(a.href);u.pathname="/"+phone.replace(/\D/g,"");a.href=u.toString();});}
 }catch(e){console.warn("[HIGHEND TECH] Storefront sync unavailable:",e);}
}
init();
})();