(() => {
"use strict";
const db=window.HT_SUPABASE;
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function init(){
 if(!db)return;
 try{
  await (window.HT_SUPABASE_READY||Promise.resolve());
  const {data,error}=await db.from("categories").select("name,slug,sort_order,is_nav_visible,nav_sort_order,is_active").eq("is_active",true).order("sort_order");
  if(error)throw error;
  const cats=data||[],nav=document.querySelector("#nav"),params=new URLSearchParams(location.search),currentSlug=params.get("slug")||params.get("category")||"",allActive=!currentSlug;
  if(nav){
   const selected=cats.filter(c=>c.is_nav_visible).sort((a,b)=>Number(a.nav_sort_order)-Number(b.nav_sort_order)||Number(a.sort_order)-Number(b.sort_order)).slice(0,7);
   nav.innerHTML='<a href="category.html?view=all" class="categoryLink categoryAllLink'+(allActive?' active':'')+'">Toutes les catégories</a>'+selected.map(c=>'<a href="category.html?slug='+encodeURIComponent(c.slug)+'" class="categoryLink'+(c.slug===currentSlug?' active':'')+'">'+safe(c.name)+'</a>').join("");
  }
  const footer=document.querySelector("#footerCategoryLinks");
  if(footer)footer.innerHTML=cats.slice().sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).slice(0,4).map(c=>'<a href="category.html?slug='+encodeURIComponent(c.slug)+'">'+safe(c.name)+'</a>').join("");
 }catch(e){console.warn("[HIGHEND TECH] Category navigation unavailable:",e);}
}
init();
})();