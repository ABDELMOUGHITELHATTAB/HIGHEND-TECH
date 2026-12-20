// HIGHEND TECH — Product page V24
(async () => {
  "use strict";
  const $ = (selector, root=document) => root.querySelector(selector);
  const money = value => new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(value||0))+" DH";
  const params = new URLSearchParams(location.search);
  const productId = params.get("product_id");
  const cities = ["Agadir","Al Hoceïma","Azrou","Beni Mellal","Berkane","Berrechid","Casablanca","Chefchaouen","Dakhla","El Jadida","Errachidia","Essaouira","Fès","Fnideq","Guelmim","Ifrane","Kenitra","Khémisset","Khouribga","Ksar El Kebir","Laâyoune","Larache","Marrakech","Meknès","Mohammedia","Nador","Ouarzazate","Oujda","Rabat","Safi","Salé","Sefrou","Settat","Sidi Kacem","Sidi Slimane","Tanger","Taourirt","Taroudant","Taza","Témara","Tétouan"];
  const fallback = {name:params.get("name")||"Produit HIGHEND TECH",price:Number(params.get("price")||0),image:params.get("image")||"",description:params.get("description")||"",category:params.get("category")||""};
  let product=null, images=[], activeImage=0, quantity=1, selectedVariant="", shippingDefault=0, hasShippingDefault=false, freeShippingThreshold=null, shippingRates=new Map(), storePhone="", currentShippingFee=null, activeOffers=[], appliedCoupon="";
  const loading=$("#productLoading"), content=$("#productContent"), unavailable=$("#productUnavailable");
  const safe = value => String(value??"");
  const setText=(selector,value)=>{const el=$(selector);if(el)el.textContent=safe(value);};
  const esc = value => safe(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const categoryLabel = product => product.categories?.name || product.categoryName || "SÉLECTION HIGHEND TECH";
  function productLink(p){return "product.html?"+new URLSearchParams({product_id:p.id});}
  function renderUnavailable(){loading.hidden=true;content.hidden=true;unavailable.hidden=false;}
  function normaliseSpecifications(value){return value && typeof value==="object" ? value : {};}
  try {
    if(window.HT_SUPABASE_READY) await window.HT_SUPABASE_READY;
    const db=window.HT_SUPABASE;
    if(productId && db){
      const {data,error}=await db.from("products").select("*,categories(name,slug),product_images(id,image_url,alt_text,sort_order,is_primary)").eq("id",productId).eq("status","active").maybeSingle();
      if(error) throw error;
      if(!data) return renderUnavailable();
      product=data;
    } else {
      product={...fallback,id:null,categories:{name:fallback.category},product_images:[],stock_quantity:1,specifications:{}};
    }
    if(!product) return renderUnavailable();
    product.price=Number(product.price||0);
    product.compare_at_price=Number(product.compare_at_price||0);
    product.specifications=normaliseSpecifications(product.specifications);
    images=(product.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||Number(a.sort_order)-Number(b.sort_order)).map(x=>({url:x.image_url,alt:x.alt_text||product.name}));
    if(!images.length && (product.image||fallback.image)) images=[{url:product.image||fallback.image,alt:product.name}];
    const videoUrl=String(product.specifications.video_url||"").trim();
    if(videoUrl && /^https?:\/\//i.test(videoUrl) && /\.(mp4|webm)(?:[?#].*)?$/i.test(videoUrl)) images.push({type:"video",url:videoUrl,alt:product.name+" — vidéo"});
    if(!images.length) images=[{url:"",alt:product.name}];
    loading.hidden=true;content.hidden=false;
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
    const available=Number(product.stock_quantity||0)>0;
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
    const defaultFeatures=["Sélection HIGHEND TECH","Commande directe et sécurisée","Paiement à la livraison"];
    $("#productHighlights").innerHTML=(features.length?features:defaultFeatures).slice(0,4).map((x,i)=>'<div class="productHighlight"><i>'+(i+1).toString().padStart(2,"0")+"</i><span>"+esc(x)+"</span></div>").join("");
    const variants=Array.isArray(product.specifications.variants)?product.specifications.variants:[];
    if(variants.length){$("#variantBlock").hidden=false;$("#variantOptions").innerHTML=variants.map((v,i)=>'<button class="variantOption" type="button" data-variant="'+esc(v)+'">'+esc(v)+"</button>").join("");$("#variantOptions").addEventListener("click",e=>{const b=e.target.closest("[data-variant]");if(!b)return;selectedVariant=b.dataset.variant;$("#variantOptions").querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));setText("#variantSelected",selectedVariant);});}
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
      const {data:settings}=await db.from("store_settings").select("default_shipping_fee,free_shipping_threshold,whatsapp_phone,support_phone").eq("id",1).maybeSingle();
      if(settings){shippingDefault=Number(settings.default_shipping_fee||0);hasShippingDefault=settings.default_shipping_fee!==null&&settings.default_shipping_fee!==undefined&&Number.isFinite(shippingDefault);freeShippingThreshold=settings.free_shipping_threshold===null||settings.free_shipping_threshold===undefined?null:Number(settings.free_shipping_threshold);storePhone=String(settings.whatsapp_phone||settings.support_phone||"").replace(/\D/g,"");}
      if(storePhone){for(const id of ["headerWhatsApp","productWhatsApp","footerWhatsApp"]){const el=$("#"+id);if(el){el.href="https://wa.me/"+storePhone+(id==="productWhatsApp"?"?text="+encodeURIComponent("Bonjour HIGHEND TECH, j'ai une question concernant : "+product.name):"");el.hidden=false;}}setText("#footerPhone",settings?.support_phone||("+"+storePhone));$("#footerPhone").href="https://wa.me/"+storePhone;}
      const {data:rates,error:ratesError}=await db.from("shipping_rates").select("city,fee").eq("is_active",true).order("city");
      if(!ratesError)(rates||[]).forEach(r=>shippingRates.set(String(r.city).trim().toLocaleLowerCase("fr"),Number(r.fee)));
      const {data:offers,error:offersError}=await db.from("offers").select("coupon_code,discount_type,discount_value,starts_at,ends_at,is_active").eq("is_active",true).order("created_at",{ascending:false});
      if(!offersError)activeOffers=offers||[];
    }
    // Real related products only; no invented demo cards.
    if(db&&product.id){
      const {data:related}=await db.from("products").select("id,name,price,compare_at_price,short_description,category_id,product_images(image_url,sort_order,is_primary),categories(name,slug)").eq("status","active").gt("stock_quantity",0).neq("id",product.id).order("created_at",{ascending:false}).limit(12);
      const categoryId=product.category_id;const picks=(related||[]).sort((a,b)=>Number(b.category_id===categoryId)-Number(a.category_id===categoryId)).slice(0,4);
      if(picks.length){$("#relatedSection").hidden=false;$("#relatedGrid").innerHTML=picks.map(p=>{const im=(p.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order)[0]?.image_url||"";return '<a class="relatedCard" href="'+productLink(p)+'"><div class="relatedCardMedia"><img src="'+esc(im)+'" alt="'+esc(p.name)+'" loading="lazy"></div><small>'+esc(p.categories?.name||"HIGHEND TECH")+"</small><h3>"+esc(p.name)+"</h3><strong>"+money(p.price)+"<span>↗</span></strong></a>";}).join("");}
    }
    const sticky=document.createElement("aside");sticky.className="productStickyBar";sticky.innerHTML='<div class="stickyPrice"><small>'+esc(product.name)+'</small><strong>'+money(product.price)+'</strong></div><button class="htPrimaryButton" type="button"><span>Acheter maintenant</span><b>↗</b></button>';document.body.appendChild(sticky);
    sticky.querySelector("button").addEventListener("click",()=>openOrder());
    const buyObserver=new IntersectionObserver(entries=>sticky.classList.toggle("visible",!entries[0].isIntersecting),{threshold:.2});buyObserver.observe($("#buyNow"));
    const modal=$("#orderModal"),form=$("#orderForm"),citySelect=$("#orderCity"),error=$("#orderError");
    const cityList=[...new Set([...cities,...Array.from(shippingRates.keys()).map(x=>x.replace(/\b\p{L}/gu,c=>c.toLocaleUpperCase("fr")))])].sort((a,b)=>a.localeCompare(b,"fr"));
    citySelect.innerHTML='<option value="">Choisissez votre ville</option>'+cityList.map(c=>'<option value="'+esc(c)+'">'+esc(c)+"</option>").join("");
    function couponDiscount(subtotal){
      if(!appliedCoupon)return 0;
      const offer=activeOffers.find(o=>String(o.coupon_code||"").trim().toLocaleUpperCase("fr")===appliedCoupon);
      if(!offer||offer.is_active===false)return 0;
      const now=Date.now(),start=offer.starts_at?new Date(String(offer.starts_at).slice(0,10)+"T00:00:00").getTime():null,end=offer.ends_at?new Date(String(offer.ends_at).slice(0,10)+"T23:59:59.999").getTime():null;
      if((start!==null&&(!Number.isFinite(start)||start>now))||(end!==null&&(!Number.isFinite(end)||end<now)))return 0;
      const value=Number(offer.discount_value||0);
      if(value<=0)return 0;
      if(offer.discount_type==="percentage")return value<=100?Math.round(subtotal*value)/100:0;
      if(offer.discount_type==="fixed_amount")return Math.min(subtotal,value);
      return 0;
    }
    function updateOrderTotal(){
      const subtotal=product.price*quantity,city=citySelect.value,rate=city?shippingRates.get(city.toLocaleLowerCase("fr")):undefined;
      let fee=!city?null:(rate!==undefined?rate:(hasShippingDefault?shippingDefault:null));
      if(fee!==null&&freeShippingThreshold!==null&&Number.isFinite(freeShippingThreshold)&&freeShippingThreshold>0&&subtotal>=freeShippingThreshold)fee=0;
      const discount=couponDiscount(subtotal),total=fee===null?null:Math.max(0,subtotal-discount+fee);
      currentShippingFee=fee;setText("#modalSubtotal",money(subtotal));setText("#modalShipping",fee===null?"Non configurés":money(fee));setText("#modalDiscount",discount?("−"+money(discount)):money(0));setText("#modalTotal",total===null?"—":money(total));setText("#modalQty",quantity);
      const row=$("#couponDiscountRow");if(row)row.hidden=discount<=0;
    }
    function openOrder(){
      if(!Number(product.stock_quantity||0)){return;}
      if(variants.length&&!selectedVariant){$("#variantBlock").scrollIntoView({behavior:"smooth",block:"center"});$("#variantOptions").classList.add("needsChoice");setTimeout(()=>$("#variantOptions").classList.remove("needsChoice"),1200);return;}
      setText("#modalProductName",product.name+(selectedVariant?" · "+selectedVariant:""));setText("#modalProductPrice",money(product.price));$("#modalProductImage").src=images[0]?.url||"";
      error.textContent="";form.reset();quantity=1;appliedCoupon="";setText("#couponFeedback","");citySelect.value="";updateOrderTotal();modal.hidden=false;modal.setAttribute("aria-hidden","false");document.body.classList.add("orderOpen");setTimeout(()=>form.elements.fullName.focus(),80);
    }
    function closeOrder(){modal.hidden=true;modal.setAttribute("aria-hidden","true");document.body.classList.remove("orderOpen");}
    $("#buyNow").addEventListener("click",openOrder);modal.querySelectorAll("[data-close-order]").forEach(el=>el.addEventListener("click",closeOrder));
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)closeOrder();});
    $("#modalQtyMinus").addEventListener("click",()=>{quantity=Math.max(1,quantity-1);updateOrderTotal();});$("#modalQtyPlus").addEventListener("click",()=>{quantity=Math.min(50,quantity+1);updateOrderTotal();});
    citySelect.addEventListener("change",updateOrderTotal);
    $("#couponCode").addEventListener("input",()=>{if(String($("#couponCode").value||"").trim().toLocaleUpperCase("fr")!==appliedCoupon){appliedCoupon="";setText("#couponFeedback","");updateOrderTotal();}});
    $("#applyCoupon").addEventListener("click",()=>{
      const code=String($("#couponCode").value||"").trim().toLocaleUpperCase("fr");
      if(!code){appliedCoupon="";setText("#couponFeedback","Saisissez un code promo.");updateOrderTotal();return;}
      const offer=activeOffers.find(o=>String(o.coupon_code||"").trim().toLocaleUpperCase("fr")===code);
      const now=Date.now(),start=offer?.starts_at?new Date(String(offer.starts_at).slice(0,10)+"T00:00:00").getTime():null,end=offer?.ends_at?new Date(String(offer.ends_at).slice(0,10)+"T23:59:59.999").getTime():null;
      const valid=offer&&offer.is_active!==false&&(start===null||(Number.isFinite(start)&&start<=now))&&(end===null||(Number.isFinite(end)&&end>=now))&&Number(offer.discount_value)>0&&(offer.discount_type==="fixed_amount"||(offer.discount_type==="percentage"&&Number(offer.discount_value)<=100));
      if(!valid){appliedCoupon="";setText("#couponFeedback","Code promo invalide ou expiré.");updateOrderTotal();return;}
      appliedCoupon=code;setText("#couponFeedback","Code promo appliqué. La réduction sera vérifiée à la confirmation.");updateOrderTotal();
    });
    form.addEventListener("submit",async e=>{
      e.preventDefault();error.textContent="";
      const data=new FormData(form),fullName=String(data.get("fullName")||"").trim(),rawPhone=String(data.get("phone")||"").trim(),digits=rawPhone.replace(/\D/g,""),city=String(data.get("city")||""),address=String(data.get("address")||"").trim();
      if(fullName.length<3||!/^(0[67]\d{8}|[67]\d{8}|212[67]\d{8})$/.test(digits)||!city||address.length<6){error.textContent="Vérifiez votre nom, votre numéro marocain, votre ville et votre adresse.";return;}
      if(currentShippingFee===null){error.textContent="Les frais de livraison ne sont pas encore configurés pour cette ville. Contactez notre équipe avant de confirmer.";return;}
      if(!product.id||!db){error.textContent="Ce lien de prévisualisation ne permet pas d'enregistrer une commande. Ouvrez le produit depuis la boutique.";return;}
      const submit=$("#orderSubmit");submit.disabled=true;submit.querySelector("span").textContent="Enregistrement en cours…";
      try{
        const phone=digits.startsWith("0")?"+212"+digits.slice(1):digits.startsWith("212")?"+"+digits:"+212"+digits;
        const {data:order,error:orderError}=await db.rpc("submit_cod_order",{p_customer_name:fullName,p_customer_phone:phone,p_shipping_city:city,p_shipping_address:address,p_items:[{product_id:product.id,quantity}],p_customer_email:null,p_customer_note:[selectedVariant?"Option : "+selectedVariant:"",String(data.get("note")||"").trim()].filter(Boolean).join(" | ")||null,p_coupon_code:appliedCoupon||null});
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
