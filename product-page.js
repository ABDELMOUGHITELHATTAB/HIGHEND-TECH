// HIGHEND TECH — Product page V24
(async () => {
  "use strict";
  const $ = (selector, root=document) => root.querySelector(selector);
  const money = value => new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(value||0))+" DH";
  const params = new URLSearchParams(location.search);
  const productId = params.get("product_id");
  const cities = ["Agadir","Al Hoceïma","Azrou","Beni Mellal","Berkane","Berrechid","Casablanca","Chefchaouen","Dakhla","El Jadida","Errachidia","Essaouira","Fès","Fnideq","Guelmim","Ifrane","Kenitra","Khémisset","Khouribga","Ksar El Kebir","Laâyoune","Larache","Marrakech","Meknès","Mohammedia","Nador","Ouarzazate","Oujda","Rabat","Safi","Salé","Sefrou","Settat","Sidi Kacem","Sidi Slimane","Tanger","Taourirt","Taroudant","Taza","Témara","Tétouan"];
  const fallback = {name:params.get("name")||"Produit HIGHEND TECH",price:Number(params.get("price")||0),image:params.get("image")||"",description:params.get("description")||"",category:params.get("category")||""};
  let product=null, images=[], activeImage=0, quantity=1, selectedVariant="", selectedVariantId=null, selectedVariantRecord=null, variantGroups=[], availableVariants=[], currentPrice=0, currentComparePrice=0, shippingDefault=0, shippingRates=new Map(), storePhone="", currentShippingFee=null, orderCart=[];
  const loading=$("#productLoading"), content=$("#productContent"), unavailable=$("#productUnavailable");
  // Remove the loading node instead of relying only on the HTML hidden attribute;
  // page CSS/layout rules must never be able to keep the loader visible.
  function hideLoading(){if(loading){loading.hidden=true;loading.setAttribute("hidden","");loading.style.setProperty("display","none","important");loading.remove();}}
  const withTimeout=(promise,ms,label)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+" timed out")),ms))]);
  const safe = value => String(value??"");
  const setText=(selector,value)=>{const el=$(selector);if(el)el.textContent=safe(value);};
  const esc = value => safe(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const categoryLabel = product => product.categories?.name || product.categoryName || "SÉLECTION HIGHEND TECH";
  function productLink(p){return "product.html?"+new URLSearchParams({product_id:p.id});}
  function renderUnavailable(){hideLoading();content.hidden=true;unavailable.hidden=false;}
  function normaliseSpecifications(value){return value && typeof value==="object" ? value : {};}
  try {
    // Do not block product rendering on the unrelated store-settings readiness query.
    // HT_SUPABASE is created synchronously by supabase-client.js before this script runs.
    const db=window.HT_SUPABASE;
    if(productId && db){
      const {data,error}=await withTimeout(db.from("products").select("*,categories(name,slug),product_images(id,image_url,alt_text,sort_order,is_primary)").eq("id",productId).eq("status","active").maybeSingle(),12000,"Product request");
      if(error) throw error;
      if(!data) return renderUnavailable();
      product=data;
    } else {
      product={...fallback,id:null,categories:{name:fallback.category},product_images:[],stock_quantity:1,specifications:{}};
    }
    if(!product) return renderUnavailable();
     currentPrice=Number(product.price||0);currentComparePrice=Number(product.compare_at_price||0);
     if(product.id&&db){
       const [groupsResult,variantsResult]=await Promise.all([
         db.from("product_variant_groups").select("id,name,option_type,sort_order,product_variant_options(id,value,color_hex,image_url,sort_order)").eq("product_id",product.id).eq("is_active",true).order("sort_order"),
         db.from("product_variants").select("id,sku,price,compare_at_price,price_adjustment,stock_quantity,is_active,sort_order,image_url,selection_key").eq("product_id",product.id).eq("is_active",true).gt("stock_quantity",0).order("sort_order")
       ]);
       if(groupsResult.error)throw groupsResult.error;if(variantsResult.error)throw variantsResult.error;
       variantGroups=(groupsResult.data||[]).map(g=>({...g,product_variant_options:(g.product_variant_options||[]).filter(o=>o.is_active!==false).sort((a,b)=>a.sort_order-b.sort_order)}));
       availableVariants=variantsResult.data||[];
       if(variantGroups.length&&availableVariants.length){
         const links=await db.from("product_variant_option_values").select("variant_id,group_id,option_id,product_variant_options(value,color_hex,image_url)").in("variant_id",availableVariants.map(v=>v.id));
         if(links.error)throw links.error;
         const map=new Map();for(const link of links.data||[]){if(!map.has(link.variant_id))map.set(link.variant_id,[]);map.get(link.variant_id).push({group_id:link.group_id,value:link.product_variant_options?.value,color_hex:link.product_variant_options?.color_hex,image_url:link.product_variant_options?.image_url});}
         availableVariants=availableVariants.map(v=>({...v,options:map.get(v.id)||[]})).filter(v=>v.options.length===variantGroups.length);
       }
     }
    product.price=Number(product.price||0);
    product.compare_at_price=Number(product.compare_at_price||0);
    product.specifications=normaliseSpecifications(product.specifications);
    images=(product.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||Number(a.sort_order)-Number(b.sort_order)).map(x=>({url:x.image_url,alt:x.alt_text||product.name}));
    if(!images.length && (product.image||fallback.image)) images=[{url:product.image||fallback.image,alt:product.name}];
    const videoUrl=String(product.specifications.video_url||"").trim();
    if(videoUrl && /^https?:\/\//i.test(videoUrl) && /\.(mp4|webm)(?:[?#].*)?$/i.test(videoUrl)) images.push({type:"video",url:videoUrl,alt:product.name+" — vidéo"});
    if(!images.length) images=[{url:"",alt:product.name}];
    hideLoading();content.hidden=false;
    document.title=(product.seo_title||product.name)+" — HIGHEND TECH";
    const meta=$('meta[name="description"]');if(meta)meta.content=product.seo_description||product.short_description||product.description||"Découvrez ce produit HIGHEND TECH.";
    const og=$('meta[property="og:title"]');if(og)og.content=product.name+" — HIGHEND TECH";
    setText("#crumbName",product.name);setText("#crumbCategory",categoryLabel(product));
    const crumb=$("#crumbCategory");if(crumb)crumb.href=product.categories?.slug?"category.html?slug="+encodeURIComponent(product.categories.slug):"category.html?view=all";
    setText("#productCategory",categoryLabel(product).toUpperCase());
    setText("#productName",product.name);setText("#productShort",product.short_description||product.description||"Un accessoire soigneusement sélectionné par HIGHEND TECH.");
    setText("#productPrice",money(product.price));setText("#descriptionTitle","À propos de "+product.name);
    setText("#productDescription",product.description||product.short_description||"Ce produit a été sélectionné par HIGHEND TECH pour associer utilité, design et simplicité au quotidien.");
    if(product.sku)setText("#productSku","Réf. "+product.sku);
    const old=$("#comparePrice"),discount=$("#discountPill");
    if(product.compare_at_price>product.price){old.hidden=false;old.textContent=money(product.compare_at_price);discount.hidden=false;discount.textContent="-"+Math.round((1-product.price/product.compare_at_price)*100)+"%";}
    const available=variantGroups.length?availableVariants.length>0:Number(product.stock_quantity||0)>0;
    $("#availabilityDot").parentElement.classList.toggle("out",!available);
    setText("#productAvailability",available?"En stock — prêt à être commandé":"Rupture de stock");
    $("#buyNow").disabled=!available;
    const badges=[];
    if(product.specifications.badge_label)badges.push([product.specifications.badge_label,""]);
    if(product.is_new_arrival)badges.push(["NOUVEAUTÉ","new"]);
    if(product.is_best_seller)badges.push(["BEST SELLER",""]);
    if(product.compare_at_price>product.price)badges.push(["OFFRE SPÉCIALE","sale"]);
    $("#productBadges").innerHTML=badges.map(([label,cls])=>'<span class="productBadge '+cls+'">'+label+"</span>").join("");
    $("#galleryBadges").innerHTML=badges.slice(0,2).map(([label,cls])=>'<span class="galleryBadge">'+label+"</span>").join("");
    const features=Array.isArray(product.specifications.highlights)?product.specifications.highlights:[];
    const highlights=$("#productHighlights");
    highlights.innerHTML=features.slice(0,4).map((x,i)=>'<div class="productHighlight"><i>'+(i+1).toString().padStart(2,"0")+"</i><span>"+esc(x)+"</span></div>").join("");
    highlights.hidden=!features.length;
    const variants=Array.isArray(product.specifications.variants)?product.specifications.variants:[];
     const variantBlock=$("#variantBlock"),variantOptionsEl=$("#variantOptions");
     function findVariant(){return availableVariants.find(v=>variantGroups.every(g=>v.options.some(o=>o.group_id===g.id&&o.value===selectedOptions[g.id])));}
     const selectedOptions={};
     function applySelectedVariant(){
       selectedVariantRecord=findVariant();
       if(!selectedVariantRecord){selectedVariantId=null;$("#buyNow").disabled=true;setText("#productPrice","—");$("#comparePrice").hidden=true;$("#discountPill").hidden=true;setText("#productSku","");setText("#productAvailability","غير متوفر");$("#availabilityDot").parentElement.classList.add("out");const sticky=document.querySelector(".productStickyBar .stickyPrice strong");if(sticky)sticky.textContent="—";return;}
       selectedVariantId=selectedVariantRecord.id;selectedVariant=selectedVariantRecord.options.map(o=>{const g=variantGroups.find(x=>x.id===o.group_id);return g.name+": "+o.value;}).join(" · ");
       currentPrice=Number(selectedVariantRecord.price||0);currentComparePrice=Number(selectedVariantRecord.compare_at_price||0);
       setText("#productPrice",money(currentPrice));const old=$("#comparePrice"),discount=$("#discountPill");
       old.hidden=!(currentComparePrice>currentPrice);if(!old.hidden)old.textContent=money(currentComparePrice);
       discount.hidden=!(currentComparePrice>currentPrice);if(!discount.hidden)discount.textContent="-"+Math.round((1-currentPrice/currentComparePrice)*100)+"%";
       setText("#variantSelected",selectedVariant);setText("#productSku",selectedVariantRecord.sku?"Réf. "+selectedVariantRecord.sku:(product.sku?"Réf. "+product.sku:""));
       const stock=Number(selectedVariantRecord.stock_quantity||0)>0;$("#availabilityDot").parentElement.classList.toggle("out",!stock);setText("#productAvailability",stock?"متوفر":"غير متوفر");$("#buyNow").disabled=!stock;
       variantOptionsEl.querySelectorAll("[data-variant-value]").forEach(b=>{const active=selectedOptions[b.dataset.groupId]===b.dataset.variantValue;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
       const selectedColor=selectedVariantRecord.options.find(o=>o.image_url),imageUrl=selectedVariantRecord.image_url||selectedColor?.image_url;
       if(imageUrl&&/^https?:\/\//i.test(imageUrl)){const main=$("#productImage");main.src=imageUrl;main.alt=product.name+" — "+selectedVariant;$("#lightboxImage").src=imageUrl;$("#lightboxImage").alt=main.alt;}else{const main=$("#productImage");if(images[0]?.url){main.src=images[0].url;main.alt=images[0].alt||product.name;$("#lightboxImage").src=images[0].url;$("#lightboxImage").alt=main.alt;}}
       const stickyPrice=document.querySelector(".productStickyBar .stickyPrice strong");if(stickyPrice)stickyPrice.textContent=money(currentPrice);
     }
     if(variantGroups.length){
       if(!availableVariants.length){variantBlock.hidden=false;variantOptionsEl.innerHTML='<p class="variantUnavailable">Aucune combinaison disponible pour le moment.</p>';$("#buyNow").disabled=true;setText("#productAvailability","غير متوفر");}
       else{
         variantBlock.hidden=false;variantGroups.forEach(g=>{const first=availableVariants[0].options.find(o=>o.group_id===g.id);selectedOptions[g.id]=first?.value||"";});
         variantOptionsEl.innerHTML=variantGroups.map(g=>{
           const optionsMarkup=g.option_type==="dropdown"
             ? '<select class="variantDropdown" data-group-select="'+g.id+'">'+g.product_variant_options.map(o=>'<option value="'+esc(o.value)+'" '+(selectedOptions[g.id]===o.value?"selected":"")+'">'+esc(o.value)+'</option>').join("")+'</select>'
             : g.product_variant_options.map(o=>g.option_type==="color"
                 ? '<button class="variantOption colorOption" type="button" data-group-id="'+g.id+'" data-variant-value="'+esc(o.value)+'" aria-label="'+esc(o.value)+'" title="'+esc(o.value)+'" style="--variant-color:'+esc(o.color_hex||"#d9deea")+'"><span></span></button>'
                 : '<button class="variantOption" type="button" data-group-id="'+g.id+'" data-variant-value="'+esc(o.value)+'">'+esc(o.value)+'</button>').join("");
           return '<section class="variantChoiceGroup"><div class="variantChoiceHeading"><b>'+esc(g.name)+'</b><small>'+esc(selectedOptions[g.id]||"")+'</small></div><div class="variantChoiceValues">'+optionsMarkup+'</div></section>';
         }).join("");
         variantOptionsEl.addEventListener("change",e=>{const select=e.target.closest("[data-group-select]");if(!select)return;selectedOptions[select.dataset.groupSelect]=select.value;variantOptionsEl.querySelectorAll(".variantChoiceHeading").forEach((el,i)=>{el.querySelector("small").textContent=selectedOptions[variantGroups[i].id]||"";});applySelectedVariant();});variantOptionsEl.addEventListener("click",e=>{const b=e.target.closest("[data-variant-value]");if(!b)return;selectedOptions[b.dataset.groupId]=b.dataset.variantValue;variantOptionsEl.querySelectorAll(".variantChoiceHeading").forEach((el,i)=>{el.querySelector("small").textContent=selectedOptions[variantGroups[i].id]||"";});applySelectedVariant();});applySelectedVariant();
       }
     }else if(variants.length){variantBlock.hidden=false;variantOptionsEl.innerHTML=variants.map(v=>'<button class="variantOption" type="button" data-variant="'+esc(v)+'">'+esc(v)+"</button>").join("");variantOptionsEl.addEventListener("click",e=>{const b=e.target.closest("[data-variant]");if(!b)return;selectedVariant=b.dataset.variant;variantOptionsEl.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));setText("#variantSelected",selectedVariant);});}
     if(variantGroups.length){
      const cartPanel=document.createElement("section");cartPanel.className="variantCartPanel";cartPanel.id="variantCartPanel";
      cartPanel.innerHTML='<div class="variantCartHead"><div><b>Votre sélection</b><small>Ajoutez plusieurs combinaisons à la même commande.</small></div><strong id="variantCartCount">0 article</strong></div><button type="button" class="variantCartAdd" id="variantCartAdd">＋ Ajouter cette combinaison</button><div id="variantCartLines" class="variantCartLines"></div>';
      variantBlock.insertAdjacentElement("afterend",cartPanel);
      function renderVariantCart(){
        $("#variantCartCount").textContent=orderCart.reduce((n,x)=>n+x.quantity,0)+" article(s)";
        $("#variantCartLines").innerHTML=orderCart.map((item,i)=>'<div class="variantCartLine"><div><b>'+esc(item.label)+'</b><small>'+money(item.price)+' · '+item.quantity+' unité(s)</small></div><div class="variantCartActions"><button type="button" data-cart-minus="'+i+'">−</button><button type="button" data-cart-plus="'+i+'">+</button><button type="button" data-cart-remove="'+i+'" aria-label="Retirer">×</button></div></div>').join("");
      }
      $("#variantCartAdd").addEventListener("click",()=>{
        if(!selectedVariantRecord){toast("Choisissez une combinaison disponible.",true);return;}
        const found=orderCart.find(x=>x.variant_id===selectedVariantRecord.id);
        if(found){if(found.quantity>=Number(selectedVariantRecord.stock_quantity)){toast("La quantité disponible pour cette combinaison est atteinte.",true);return;}found.quantity++;}
        else orderCart.push({product_id:product.id,variant_id:selectedVariantRecord.id,quantity:1,price:Number(selectedVariantRecord.price),label:selectedVariant,sku:selectedVariantRecord.sku||null});
        renderVariantCart();toast("Combinaison ajoutée à votre sélection.");
      });
      $("#variantCartLines").addEventListener("click",e=>{
        const b=e.target.closest("[data-cart-minus],[data-cart-plus],[data-cart-remove]");if(!b)return;
        const i=Number(b.dataset.cartMinus??b.dataset.cartPlus??b.dataset.cartRemove),item=orderCart[i];if(!item)return;
        if(b.hasAttribute("data-cart-remove"))orderCart.splice(i,1);
        else if(b.hasAttribute("data-cart-minus")){item.quantity--;if(item.quantity<=0)orderCart.splice(i,1);}
        else{const v=availableVariants.find(x=>x.id===item.variant_id);if(item.quantity>=Number(v?.stock_quantity||0)){toast("Stock maximum atteint.");return;}item.quantity++;}
        renderVariantCart();
      });
      renderVariantCart();
    }
    const faqRows=Array.isArray(product.specifications.faq)?product.specifications.faq.filter(x=>x&&x.question&&x.answer):[];
    if(faqRows.length){$("#faqTab").hidden=false;$("#productFaq").innerHTML=faqRows.map(x=>'<details class="faqItem"><summary>'+esc(x.question)+'<span>＋</span></summary><p>'+esc(x.answer)+'</p></details>').join("");}
    const specRows=Array.isArray(product.specifications.details)?product.specifications.details:[];
    const compatibility=Array.isArray(product.compatibility)?product.compatibility:[];
    const rows=[...specRows.filter(x=>x&&x.label&&x.value),...(product.brand?[{label:"Marque",value:product.brand}]:[]),...(product.sku?[{label:"Référence",value:product.sku}]:[]),...(compatibility.length?[{label:"Compatibilité",value:compatibility.join(", ")}]:[])];
    $("#specificationsContent").innerHTML=rows.length?'<table class="specTable"><tbody>'+rows.map(x=>"<tr><th>"+esc(x.label)+"</th><td>"+esc(x.value)+"</td></tr>").join("")+"</tbody></table>":'<p class="richDescription">Les caractéristiques détaillées seront ajoutées prochainement.</p>';
    // Gallery: consistent square source images, no crop; controls work on touch and desktop.
    const mainImage=$("#productImage"),thumbs=$("#galleryThumbs");
    function displayImage(index){
      activeImage=(index+images.length)%images.length;
      const item=images[activeImage],video=$("#productVideo");
      if(item.type==="video"){mainImage.hidden=true;video.hidden=false;if(video.src!==item.url){video.pause();video.src=item.url;video.load();}}
      else{video.pause();video.removeAttribute("src");video.load();video.hidden=true;mainImage.hidden=false;mainImage.src=item.url;mainImage.alt=item.alt||product.name;}
      $("#galleryCounter").textContent=String(activeImage+1).padStart(2,"0")+" / "+String(images.length).padStart(2,"0");
      $("#galleryProgress").style.transform="scaleX("+(activeImage+1)/images.length+")";
      thumbs.querySelectorAll("button").forEach((b,i)=>{b.classList.toggle("active",i===activeImage);b.setAttribute("aria-pressed",String(i===activeImage));});
      if(item.type!=="video"){$("#lightboxImage").src=item.url;$("#lightboxImage").alt=item.alt||product.name;}setText("#lightboxCaption",product.name+" · "+(activeImage+1)+" / "+images.length);
      $("#galleryPrev").hidden=$("#galleryNext").hidden=images.length<2;
    }
    thumbs.innerHTML=images.map((item,i)=>{if(item.type==="video")return '<button type="button" class="galleryThumb galleryVideoThumb" data-image-index="'+i+'" aria-label="Lire la vidéo">▶<small>VIDÉO</small></button>';return '<button type="button" class="galleryThumb '+(i===0?"active":"")+'" data-image-index="'+i+'" aria-label="Afficher la photo '+(i+1)+'"><img src="'+esc(item.url)+'" alt="" loading="lazy"></button>';}).join("");
    thumbs.addEventListener("click",e=>{const b=e.target.closest("[data-image-index]");if(b)displayImage(Number(b.dataset.imageIndex));});
    $("#galleryPrev").addEventListener("click",()=>displayImage(activeImage-1));$("#galleryNext").addEventListener("click",()=>displayImage(activeImage+1));
    displayImage(0);
    let touchStartX=0,touchStartY=0;
    $("#productGallery").addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].clientX;touchStartY=e.changedTouches[0].clientY;},{passive:true});
    $("#productGallery").addEventListener("touchend",e=>{const dx=e.changedTouches[0].clientX-touchStartX,dy=e.changedTouches[0].clientY-touchStartY;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.2)displayImage(activeImage+(dx<0?1:-1));},{passive:true});
    $("#productGallery").addEventListener("pointermove",e=>{if(e.pointerType!=="mouse"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;const r=$("#productGallery").getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;mainImage.style.transform="rotateX("+(-y*5)+"deg) rotateY("+(x*7)+"deg) scale(1.035)";});
    $("#productGallery").addEventListener("pointerleave",()=>{mainImage.style.transform="";});
    const lightbox=$("#productLightbox");
    $("#galleryOpen").addEventListener("click",()=>{if(images[activeImage].type==="video"){const v=$("#productVideo");v.play().catch(()=>{});return;}if(!images[activeImage].url)return;lightbox.showModal();});
    const moveLightbox=direction=>{let next=activeImage;for(let i=0;i<images.length;i++){next=(next+direction+images.length)%images.length;if(images[next].type!=="video"){displayImage(next);return;}}};
    $("#lightboxClose").addEventListener("click",()=>lightbox.close());$("#lightboxPrev").addEventListener("click",()=>moveLightbox(-1));$("#lightboxNext").addEventListener("click",()=>moveLightbox(1));
    lightbox.addEventListener("click",e=>{if(e.target===lightbox)lightbox.close();});
    document.addEventListener("keydown",e=>{if(!lightbox.open)return;if(e.key==="ArrowLeft")moveLightbox(-1);if(e.key==="ArrowRight")moveLightbox(1);});
    // WhatsApp details are read from store settings; no placeholder number is exposed.
    if(db){
      const {data:settings}=await db.from("store_settings").select("default_shipping_fee,whatsapp_phone,support_phone").eq("id",1).maybeSingle();
      if(settings){shippingDefault=Number(settings.default_shipping_fee||0);storePhone=String(settings.whatsapp_phone||settings.support_phone||"").replace(/\D/g,"");}
      if(storePhone){for(const id of ["headerWhatsApp","productWhatsApp","footerWhatsApp"]){const el=$("#"+id);if(el){el.href="https://wa.me/"+storePhone+(id==="productWhatsApp"?"?text="+encodeURIComponent("Bonjour HIGHEND TECH, j'ai une question concernant : "+product.name):"");el.hidden=false;}}setText("#footerPhone",settings?.support_phone||("+"+storePhone));$("#footerPhone").href="https://wa.me/"+storePhone;}
      const {data:rates,error:ratesError}=await db.from("shipping_rates").select("city,fee").eq("is_active",true).order("city");
      if(!ratesError)(rates||[]).forEach(r=>shippingRates.set(String(r.city).trim().toLocaleLowerCase("fr"),Number(r.fee)));
    }
    // Show only active, in-stock products from the exact same category.
    if(db&&product.id&&product.category_id){
      const {data:related,error:relatedError}=await db.from("products").select("id,name,price,compare_at_price,short_description,category_id,product_images(image_url,sort_order,is_primary),categories(name,slug)").eq("status","active").eq("category_id",product.category_id).gt("stock_quantity",0).neq("id",product.id).order("created_at",{ascending:false}).limit(4);
      const picks=relatedError?[]:(related||[]);
      if(picks.length){
        const categorySlug=product.categories?.slug;
        $("#relatedCategoryLink").href=categorySlug?"category.html?slug="+encodeURIComponent(categorySlug):"category.html?view=all";
        $("#relatedSection").hidden=false;
        $("#relatedGrid").innerHTML=picks.map(p=>{const im=(p.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";return '<a class="relatedCard" href="'+productLink(p)+'"><div class="relatedCardMedia"><img src="'+esc(im)+'" alt="'+esc(p.name)+'" loading="lazy"></div><small>'+esc(p.categories?.name||categoryLabel(product))+"</small><h3>"+esc(p.name)+"</h3><strong>"+money(p.price)+"<span>↗</span></strong></a>";}).join("");
      }
    }
    const sticky=document.createElement("aside");sticky.className="productStickyBar";sticky.innerHTML='<div class="stickyPrice"><small>'+esc(product.name)+'</small><strong>'+money(currentPrice)+'</strong></div><button class="htPrimaryButton" type="button"><span>Acheter maintenant</span><b>↗</b></button>';document.body.appendChild(sticky);
    sticky.querySelector("button").addEventListener("click",()=>openOrder());
    const buyObserver=new IntersectionObserver(entries=>sticky.classList.toggle("visible",!entries[0].isIntersecting),{threshold:.2});buyObserver.observe($("#buyNow"));
    const modal=$("#orderModal"),form=$("#orderForm"),citySelect=$("#orderCity"),error=$("#orderError");
    const cityList=[...new Set([...cities,...Array.from(shippingRates.keys()).map(x=>x.replace(/\b\p{L}/gu,c=>c.toLocaleUpperCase("fr")))])].sort((a,b)=>a.localeCompare(b,"fr"));
    citySelect.innerHTML='<option value="">Choisissez votre ville</option>'+cityList.map(c=>'<option value="'+esc(c)+'">'+esc(c)+"</option>").join("");
    function updateOrderTotal(){
      const subtotal=variantGroups.length?orderCart.reduce((sum,item)=>sum+item.price*item.quantity,0):currentPrice*quantity;
      const totalQuantity=variantGroups.length?orderCart.reduce((sum,item)=>sum+item.quantity,0):quantity;
      const city=citySelect.value,rate=city?shippingRates.get(city.toLocaleLowerCase("fr")):undefined,fee=!city?null:(rate!==undefined?rate:(shippingDefault>0?shippingDefault:null));
      currentShippingFee=fee;setText("#modalSubtotal",money(subtotal));setText("#modalShipping",fee===null?"Non configurés":money(fee));setText("#modalTotal",fee===null?"—":money(subtotal+fee));setText("#modalQty",totalQuantity);
      const variantSummary=$("#modalVariantCart");
      if(variantSummary){variantSummary.hidden=!variantGroups.length;variantSummary.innerHTML=variantGroups.length?orderCart.map(item=>'<div><span>'+esc(item.label)+'</span><b>'+item.quantity+' × '+money(item.price)+'</b></div>').join(""):"";}

      if(variantGroups.length){setText("#modalProductName",product.name+" · "+orderCart.length+" combinaison(s)");setText("#modalProductPrice",money(subtotal));}
    }
    function openOrder(){
      if(!variantGroups.length&&variants.length&&!selectedVariant){$("#variantBlock").scrollIntoView({behavior:"smooth",block:"center"});$("#variantOptions").classList.add("needsChoice");setTimeout(()=>$("#variantOptions").classList.remove("needsChoice"),1200);return;}
      if(variantGroups.length){
        if(!orderCart.length){
          if(!selectedVariantRecord)return;
          orderCart.push({product_id:product.id,variant_id:selectedVariantRecord.id,quantity:1,price:Number(selectedVariantRecord.price),label:selectedVariant,sku:selectedVariantRecord.sku||null});
          const counter=$("#variantCartCount");if(counter)counter.textContent="1 article(s)";
          const lines=$("#variantCartLines");if(lines)lines.innerHTML='<div class="variantCartLine"><div><b>'+esc(selectedVariant)+'</b><small>'+money(currentPrice)+' · 1 unité(s)</small></div></div>';
        }
      }else if(!Number(product.stock_quantity||0))return;
      setText("#modalProductName",variantGroups.length?product.name+" · "+orderCart.length+" combinaison(s)":product.name+(selectedVariant?" · "+selectedVariant:""));
      setText("#modalProductPrice",money(currentPrice));$("#modalProductImage").src=images[0]?.url||"";
      error.textContent="";form.reset();quantity=1;citySelect.value="";updateOrderTotal();modal.hidden=false;modal.setAttribute("aria-hidden","false");document.body.classList.add("orderOpen");setTimeout(()=>form.elements.fullName.focus(),80);
    }
    function closeOrder(){modal.hidden=true;modal.setAttribute("aria-hidden","true");document.body.classList.remove("orderOpen");}
    $("#buyNow").addEventListener("click",openOrder);modal.querySelectorAll("[data-close-order]").forEach(el=>el.addEventListener("click",closeOrder));
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)closeOrder();});
    $("#modalQtyMinus").addEventListener("click",()=>{if(variantGroups.length){const last=orderCart[orderCart.length-1];if(last)last.quantity=Math.max(1,last.quantity-1);}else quantity=Math.max(1,quantity-1);updateOrderTotal();});$("#modalQtyPlus").addEventListener("click",()=>{if(variantGroups.length){const last=orderCart[orderCart.length-1],v=availableVariants.find(x=>x.id===last?.variant_id);if(last&&last.quantity<Number(v?.stock_quantity||0))last.quantity++;else if(last)toast("Stock maximum atteint.");}else quantity=Math.min(50,quantity+1);updateOrderTotal();});
    citySelect.addEventListener("change",updateOrderTotal);
    form.addEventListener("submit",async e=>{
      e.preventDefault();error.textContent="";
      const data=new FormData(form),fullName=String(data.get("fullName")||"").trim(),rawPhone=String(data.get("phone")||"").trim(),digits=rawPhone.replace(/\D/g,""),city=String(data.get("city")||""),address=String(data.get("address")||"").trim();
      if(fullName.length<3||!/^(0[67]\d{8}|[67]\d{8}|212[67]\d{8})$/.test(digits)||!city||address.length<6){error.textContent="Vérifiez votre nom, votre numéro marocain, votre ville et votre adresse.";return;}
      if(currentShippingFee===null){error.textContent="Les frais de livraison ne sont pas encore configurés pour cette ville. Contactez notre équipe avant de confirmer.";return;}
      if(!product.id||!db){error.textContent="Ce lien de prévisualisation ne permet pas d'enregistrer une commande. Ouvrez le produit depuis la boutique.";return;}
      const submit=$("#orderSubmit");submit.disabled=true;submit.querySelector("span").textContent="Enregistrement en cours…";
      try{
        const phone=digits.startsWith("0")?"+212"+digits.slice(1):digits.startsWith("212")?"+"+digits:"+212"+digits;
        const {data:order,error:orderError}=await db.rpc("submit_cod_order",{p_customer_name:fullName,p_customer_phone:phone,p_shipping_city:city,p_shipping_address:address,p_items:variantGroups.length?orderCart.map(item=>({product_id:item.product_id,variant_id:item.variant_id,quantity:item.quantity})):[{product_id:product.id,quantity}],p_customer_email:null,p_customer_note:[selectedVariant&&!selectedVariantId?"Option : "+selectedVariant:"",String(data.get("note")||"").trim()].filter(Boolean).join(" | ")||null});
        if(orderError)throw orderError;
        const result=typeof order==="string"?JSON.parse(order):order;
        location.href="order-success.html?order="+encodeURIComponent(result.order_number||"")+"&total="+encodeURIComponent(result.total||0)+"&shipping="+encodeURIComponent(result.shipping_fee||0);
      }catch(err){error.textContent=err.message||"Une erreur est survenue. Réessayez dans quelques instants.";}
      finally{submit.disabled=false;submit.querySelector("span").textContent="Confirmer ma commande";}
    });
    $("#productSearchGo").addEventListener("click",()=>{const q=$("#productSearch").value.trim();location.href="index.html"+(q?"?search="+encodeURIComponent(q):"")+"#catalogue";});
    $("#productSearch").addEventListener("keydown",e=>{if(e.key==="Enter")$("#productSearchGo").click();});
    document.querySelectorAll(".productTab").forEach(tab=>tab.addEventListener("click",()=>{document.querySelectorAll(".productTab").forEach(b=>{const active=b===tab;b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active));});document.querySelectorAll(".tabPanel").forEach(panel=>{const active=panel.id==="tab-"+tab.dataset.tab;panel.hidden=!active;panel.classList.toggle("active",active);});}));
  } catch(error) {
    console.error("[HIGHEND TECH] Product page failed:",error);
    renderUnavailable();
  }
})();
