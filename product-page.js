(async () => {
  const WHATSAPP_NUMBER = "212600000000"; // À remplacer par le numéro WhatsApp Business réel avant publication.
  const params = new URLSearchParams(window.location.search);
  const defaults = {
    name: "AirPods Pro 2", price: "349",
    image: "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=1000&q=90",
    category: "audio",
    description: "Un son immersif, une réduction de bruit remarquable et un confort pensé pour vous accompagner partout."
  };
  let product = {
    name: (params.get("name") || defaults.name).slice(0, 100),
    price: Number(params.get("price") || defaults.price),
    image: params.get("image") || defaults.image,
    category: params.get("category") || defaults.category,
    description: (params.get("description") || defaults.description).slice(0, 500)
  };
  const productId = params.get("product_id");
  if (productId && window.HT_SUPABASE) {
    const {data:dbProduct,error:dbError}=await window.HT_SUPABASE.from("products").select("id,name,price,short_description,description,status,categories(name,slug),product_images(image_url,sort_order,is_primary)").eq("id",productId).eq("status","active").maybeSingle();
    if (dbError) console.error("[HIGHEND TECH] Product lookup:",dbError.message);
    if (dbProduct) {
      const images=(dbProduct.product_images||[]).sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order);
      const catSlug=dbProduct.categories?.slug||"gadgets";
      product={id:dbProduct.id,name:dbProduct.name,price:Number(dbProduct.price),image:images[0]?.image_url||defaults.image,images:images.map(x=>x.image_url),category:catSlug,description:dbProduct.short_description||dbProduct.description||"Un accessoire soigneusement sélectionné par HIGHEND TECH."};
    } else { document.querySelector(".orderSection")?.insertAdjacentHTML("afterbegin",'<p class="formNotice">Ce produit n’est plus disponible. Retournez au catalogue pour choisir un autre article.</p>'); }
  }
  const productId=params.get("product_id");
  if(productId&&window.HT_SUPABASE){
    const {data:dbProduct,error:dbError}=await window.HT_SUPABASE.from("products").select("id,name,price,short_description,description,status,categories(name,slug),product_images(image_url,sort_order,is_primary)").eq("id",productId).eq("status","active").maybeSingle();
    if(dbError)console.warn("[HIGHEND TECH] Product lookup:",dbError.message);
    if(dbProduct){
      const imgs=(dbProduct.product_images||[]).sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order);
      product={id:dbProduct.id,name:dbProduct.name,price:Number(dbProduct.price),image:imgs[0]?.image_url||defaults.image,category:dbProduct.categories?.slug||"gadgets",description:dbProduct.short_description||dbProduct.description||"Un accessoire soigneusement sélectionné par HIGHEND TECH."};
    }else{const n=document.querySelector(".orderSection");if(n)n.insertAdjacentHTML("afterbegin",'<p class="formNotice">Ce produit n’est plus disponible. Retournez au catalogue.</p>');}
  }
  if (!Number.isFinite(product.price) || product.price < 0) product.price = Number(defaults.price);
  const money = value => `${Number(value || 0).toLocaleString("fr-FR")} DH`;
  const safeText = value => String(value ?? "");
  const categoryNames = {audio:"AUDIO · SANS FIL", protection:"PROTECTION · DESIGN", charge:"ÉNERGIE · CHARGE", gadgets:"GADGETS · ACCESSOIRES"};
  const categoryDetails = {
    audio:["Une expérience audio agréable","Format pratique au quotidien","Un accessoire facile à emporter"],
    protection:["Pensé pour accompagner votre téléphone","Design discret et fonctionnel","Usage quotidien"],
    charge:["Une solution pratique pour vos appareils","Format adapté à votre quotidien","Utilisation simple"],
    gadgets:["Un accessoire utile au quotidien","Design fonctionnel","Facile à intégrer à votre setup"]
  };
  const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  setText("productName", product.name); setText("crumbName", product.name);
  setText("productShort", product.description); setText("productPrice", money(product.price));
  setText("formProductName", product.name); setText("formProductPrice", money(product.price));
  setText("productCategory", categoryNames[product.category] || "ACCESSOIRE · SÉLECTION HIGHEND");
  setText("descriptionTitle", `Découvrez ${product.name}`);
  setText("productDescription", `${product.description} Chez HIGHEND TECH, nous privilégions les accessoires qui associent utilité, simplicité et design. Pour toute question sur la compatibilité ou les caractéristiques précises, contactez notre équipe avant de confirmer votre commande.`);
  document.title = `${product.name} — HIGHEND TECH`;
  const image = document.getElementById("productImage"); image.src = product.image; image.alt = product.name;
  const highlights = document.getElementById("productHighlights");
  (categoryDetails[product.category] || categoryDetails.gadgets).forEach(item => {
    const line = document.createElement("span"); line.innerHTML = `<b>✓</b><span>${item}</span>`; highlights.appendChild(line);
  });

  let quantity = 1;
  const quantityInput = document.getElementById("quantity");
  const quantityOutput = document.getElementById("qtyValue");
  function updateQuantity(next) {
    quantity = Math.max(1, Math.min(99, next));
    quantityInput.value = String(quantity); quantityOutput.textContent = String(quantity);
    setText("orderTotal", money(product.price * quantity));
  }
  document.getElementById("qtyMinus").addEventListener("click", () => updateQuantity(quantity - 1));
  document.getElementById("qtyPlus").addEventListener("click", () => updateQuantity(quantity + 1));
  updateQuantity(1);

  const related = [
    {name:"Studio Buds",price:249,category:"audio",description:"Un son immersif. Une liberté totale.",image:"https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=700&q=85"},
    {name:"Minimal Case",price:99,category:"protection",description:"Une protection discrète, un style affirmé.",image:"https://images.unsplash.com/photo-1601593346740-925612772716?auto=format&fit=crop&w=700&q=85"},
    {name:"Compact 30W",price:179,category:"charge",description:"La puissance, sans l'encombrement.",image:"https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=700&q=85"},
    {name:"Flex Desk",price:129,category:"gadgets",description:"Votre espace, mieux organisé.",image:"https://images.unsplash.com/photo-1523206489230-c012c64b2b48?auto=format&fit=crop&w=700&q=85"},
    {name:"Power Bank Slim",price:229,category:"charge",description:"Votre énergie, partout avec vous.",image:"https://images.unsplash.com/photo-1609592424845-6d7f8b6f5b4a?auto=format&fit=crop&w=700&q=85"},
    {name:"Stand Flex",price:119,category:"gadgets",description:"Le bon angle, à chaque instant.",image:"https://images.unsplash.com/photo-1586953208448-b95a79798f07?auto=format&fit=crop&w=700&q=85"},
    {name:"Sound Mini",price:199,category:"audio",description:"Un son qui vous accompagne.",image:"https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=700&q=85"},
    {name:"Clear Shield",price:69,category:"protection",description:"Une protection simple et efficace.",image:"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=700&q=85"}
  ];
  const picks = related.filter(item => item.name.toLowerCase() !== product.name.toLowerCase()).sort((a,b) => Number(b.category === product.category) - Number(a.category === product.category) || a.price - b.price).slice(0,4);
  const makeUrl = item => `product.html?${new URLSearchParams({name:item.name,price:String(item.price),image:item.image,category:item.category,description:item.description})}`;
  const grid = document.getElementById("relatedGrid");
  picks.forEach(item => {
    const a = document.createElement("a"); a.className = "relatedCard"; a.href = makeUrl(item);
    const media = document.createElement("div"); media.className = "relatedMedia";
    const img = document.createElement("img"); img.src = item.image; img.alt = item.name; img.loading = "lazy";
    media.appendChild(img);
    const small = document.createElement("small"); small.textContent = categoryNames[item.category] || "SÉLECTION HIGHEND";
    const h = document.createElement("h3"); h.textContent = item.name;
    const strong = document.createElement("strong"); strong.textContent = money(item.price);
    const arrow = document.createElement("span"); arrow.textContent = "↗"; strong.appendChild(arrow);
    a.append(media,small,h,strong); grid.appendChild(a);
  });

  const form = document.getElementById("directOrderForm");
  const notice = document.getElementById("formNotice");
  function error(field, message) {
    const wrap = field.closest(".field"); if (!wrap) return;
    wrap.classList.toggle("invalid", Boolean(message));
    const errorEl = wrap.querySelector(".fieldError"); if (errorEl) errorEl.textContent = message || "";
  }
  form.querySelectorAll("input,textarea").forEach(field => field.addEventListener("input", () => error(field, "")));
  form.addEventListener("submit", async event => {
    event.preventDefault(); notice.textContent = "";
    const data = new FormData(form);
    const fullName = String(data.get("fullName") || "").trim();
    const rawPhone = String(data.get("phone") || "").trim();
    const digits = rawPhone.replace(/\D/g, "");
    const validPhone = /^(0[67]\d{8}|[67]\d{8}|212[67]\d{8})$/.test(digits);
    const city = String(data.get("city") || "").trim();
    const address = String(data.get("address") || "").trim();
    let valid = true;
    const fields = [...form.querySelectorAll(".field")];
    fields.forEach(wrap => {
      const field = wrap.querySelector("input,textarea"); let message = "";
      if (field.name === "note") return;
      if (!String(field.value || "").trim()) message = "Ce champ est obligatoire.";
      else if (field.name === "fullName" && fullName.length < 3) message = "Veuillez saisir votre nom complet.";
      else if (field.name === "phone" && !validPhone) message = "Entrez un numéro marocain valide (06/07…).";
      else if (field.name === "address" && address.length < 6) message = "Ajoutez une adresse plus précise.";
      error(field, message); if (message) valid = false;
    });
    if (!valid) { notice.textContent = "Vérifiez les informations signalées avant de continuer."; form.querySelector(".field.invalid input, .field.invalid textarea")?.focus(); return; }
    const phone = digits.startsWith("0") ? `+212 ${digits.slice(1)}` : digits.startsWith("212") ? `+${digits}` : `+212 ${digits}`;
    if (product.id && window.HT_SUPABASE) {
      const submitButton=form.querySelector('button[type="submit"]');
      if(submitButton){submitButton.disabled=true;submitButton.dataset.originalText=submitButton.textContent;submitButton.textContent="Envoi en cours…";}
      try {
        const {data:order,error:orderError}=await window.HT_SUPABASE.rpc("submit_cod_order",{
          p_customer_name:fullName,p_customer_phone:phone,p_shipping_city:city,p_shipping_address:address,
          p_items:[{product_id:product.id,quantity:quantity}],p_customer_email:null,p_customer_note:String(data.get("note")||"").trim()||null
        });
        if(orderError) throw orderError;
        notice.textContent="Votre commande #"+order.order_number+" a bien été enregistrée. Total : "+money(order.total)+", livraison : "+money(order.shipping_fee)+". Notre équipe vous contactera pour confirmer.";
        notice.style.color="#15966d";form.reset();updateQuantity(1);
      } catch(err) {
        notice.textContent=err.message||"Impossible d’enregistrer la commande. Réessayez ou contactez-nous sur WhatsApp.";
        notice.style.color="#d6535b";
      } finally {if(submitButton){submitButton.disabled=false;submitButton.textContent=submitButton.dataset.originalText||"Envoyer ma commande";}}
      return;
    }
    if(product.id&&window.HT_SUPABASE){
      const submit=form.querySelector('button[type="submit"]');
      if(submit){submit.disabled=true;submit.dataset.oldText=submit.textContent;submit.textContent="Envoi en cours…";}
      try{
        const {data:order,error:orderError}=await window.HT_SUPABASE.rpc("submit_cod_order",{
          p_customer_name:fullName,p_customer_phone:phone,p_shipping_city:city,p_shipping_address:address,
          p_items:[{product_id:product.id,quantity}],p_customer_email:null,p_customer_note:String(data.get("note")||"").trim()||null
        });
        if(orderError)throw orderError;
        notice.textContent="Commande #"+order.order_number+" enregistrée. Total : "+money(order.total)+" (livraison : "+money(order.shipping_fee)+"). Notre équipe vous contactera pour confirmer.";
        notice.style.color="#15966d";form.reset();updateQuantity(1);
      }catch(err){notice.textContent=err.message||"Impossible d’enregistrer la commande. Réessayez ou contactez-nous sur WhatsApp.";notice.style.color="#d6535b";}
      finally{if(submit){submit.disabled=false;submit.textContent=submit.dataset.oldText||"Envoyer ma commande";}}
      return;
    }
    const total = product.price * quantity;
    const note = String(data.get("note") || "").trim();
    const message = [
      "Salam, je souhaite commander ce produit sur HIGHEND TECH :", "",
      `Produit : ${product.name}`, `Prix unitaire : ${money(product.price)}`, `Quantité : ${quantity}`, `Total produits : ${money(total)}`, "Livraison : à confirmer avec votre équipe", "",
      `Nom complet : ${fullName}`, `Téléphone : ${phone}`, `Ville : ${city}`, `Adresse : ${address}`,
      note ? `Précision : ${note}` : "", "", "Merci de me confirmer la disponibilité, les frais et le délai de livraison."
    ].filter(Boolean).join("\n");
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    const opened = window.open(url, "_blank");
    if (!opened) window.location.href = url;
  });

  document.getElementById("productSearchGo").addEventListener("click", () => {
    const value = document.getElementById("productSearch").value.trim();
    window.location.href = `index.html${value ? `?search=${encodeURIComponent(value)}` : ""}#catalogue`;
  });
})();


// HIGHEND TECH signature product motion.
(async () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bar = document.createElement("div");
  bar.className = "ht-progress";
  document.body.appendChild(bar);
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = `${max > 0 ? scrollY / max * 100 : 0}%`;
  };
  addEventListener("scroll", update, {passive:true}); update();

  const targets = document.querySelectorAll(".productHero,.orderSection,.descriptionSection,.relatedSection");
  if (!reduce && "IntersectionObserver" in window) {
    targets.forEach((el,i) => {el.style.opacity="0";el.style.transform="translateY(35px)";el.style.filter="blur(5px)";el.style.transition=`opacity .9s ease ${i*.08}s,transform 1s cubic-bezier(.16,1,.3,1) ${i*.08}s,filter .9s ease`;});
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if(entry.isIntersecting){entry.target.style.opacity="1";entry.target.style.transform="none";entry.target.style.filter="none";observer.unobserve(entry.target);}
    }),{threshold:.08});
    targets.forEach(el=>observer.observe(el));
  }
  const gallery=document.querySelector(".productGallery");
  const image=document.getElementById("productImage");
  if(gallery && image && !reduce && matchMedia("(pointer:fine)").matches){
    gallery.addEventListener("pointermove",e=>{
      const r=gallery.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
      image.style.transform=`translate3d(${x*10}px,${y*8}px,35px) rotateX(${-y*7}deg) rotateY(${x*9}deg) scale(1.035)`;
    });
    gallery.addEventListener("pointerleave",()=>image.style.transform="");
  }
})();

// V12: consistent scroll reveal for product details and order flow.
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  const nodes = document.querySelectorAll('.productHero,.orderSection,.descriptionSection,.relatedSection');
  document.documentElement.classList.add('reveal-ready');
  const observed = [];
  nodes.forEach((node,index) => {
    node.dataset.reveal = '';
    node.style.setProperty('--reveal-delay', `${index * 90}ms`);
    observed.push(node);
    node.querySelectorAll('.orderPanel,.orderForm,.productHighlights>span,.productTrust>div,.relatedSection .product').forEach((child,i) => {
      child.dataset.revealChild = '';
      child.style.setProperty('--child-delay', `${Math.min(i,5)*80}ms`);
      observed.push(child);
    });
  });
  const io = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
  }), {threshold:.12,rootMargin:'0px 0px -7% 0px'});
  observed.forEach(node => io.observe(node));
})();
