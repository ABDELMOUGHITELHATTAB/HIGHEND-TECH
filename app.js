// HIGHEND TECH — navigation, recherche et accès aux fiches produits.
const featuredProductData = {
  name: "AirPods Pro 2",
  description: "Un son immersif, une réduction de bruit remarquable et un confort pensé pour vous accompagner partout.",
  price: 349,
  badge: "COUP DE CŒUR",
  image: "https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?auto=format&fit=crop&w=1400&q=90",
  category: "audio"
};
const productUrl = product => {
  if (product.id) return `product.html?id=${encodeURIComponent(product.id)}`;
  const params = new URLSearchParams({
    name: product.name || "Accessoire tech",
    price: String(product.price || 0),
    image: product.image || "",
    category: product.category || "gadgets",
    description: product.description || "Un accessoire soigneusement sélectionné par HIGHEND TECH."
  });
  return `product.html?${params.toString()}`;
};
function renderFeaturedProduct(product) {
  const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  set("featuredName", product.name); set("featuredDescription", product.description);
  set("featuredBadge", product.badge); set("featuredPrice", `${product.price} DH`);
  const image = document.getElementById("featuredImage");
  if (image) { image.src = product.image; image.alt = product.name; }
  const link = document.getElementById("featuredLink");
  if (link) link.href = productUrl(product);
}
renderFeaturedProduct(featuredProductData);

let cards = [...document.querySelectorAll(".product")];
const filterLinks = [...document.querySelectorAll("[data-filter]")];
let filter = "all";
const input = document.getElementById("searchInput");
if (input) input.value = new URLSearchParams(window.location.search).get("search") || "";
function apply() {
  const q = input ? input.value.trim().toLowerCase() : ""; let visible = 0;
  cards.forEach(card => {
    const matchesFilter = filter === "all" || card.dataset.cat === filter;
    const matchesSearch = !q || (card.dataset.name + " " + card.innerText).toLowerCase().includes(q);
    card.hidden = !(matchesFilter && matchesSearch); if (!card.hidden) visible++;
  });
  const count = document.getElementById("countLabel"); if (count) count.textContent = `${String(visible).padStart(2, "0")} ARTICLES`;
  const empty = document.getElementById("empty"); if (empty) empty.hidden = visible > 0;
}
function setFilter(next) { filter = next || "all"; filterLinks.forEach(link => link.classList.toggle("active", link.dataset.filter === filter && link.classList.contains("categoryLink"))); apply(); }
filterLinks.forEach(link => link.addEventListener("click", () => { setFilter(link.dataset.filter); if (link.closest(".miniCatGrid")) document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"}); }));
document.getElementById("searchGo")?.addEventListener("click", () => document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"}));
if (input) { input.addEventListener("input", apply); input.addEventListener("keydown", e => { if (e.key === "Enter") document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"}); if (e.key === "Escape") { input.value = ""; apply(); } }); }

// Toute la carte produit ouvre sa fiche ; le bouton d'accès rapide fait la même chose.
function getCardProduct(card) {
  const priceText = card.querySelector(".prodInfo>b")?.textContent || "0";
  const price = Number(priceText.replace(/[^0-9.,]/g, "").replace(",", "."));
  return {
    id: card.dataset.productId || "",
    name: card.querySelector(".prodInfo h3")?.textContent.trim() || "Accessoire tech",
    price: Number.isFinite(price) ? price : 0,
    image: card.querySelector(".photo img")?.src || "",
    category: card.dataset.cat || "gadgets",
    description: card.querySelector(":scope > p")?.textContent.trim() || "Un accessoire soigneusement sélectionné par HIGHEND TECH."
  };
}
// Les offres et les packs ouvrent eux aussi une fiche produit dédiée.
document.querySelectorAll(".offerCard").forEach(card => {
  const name = card.querySelector("h3")?.textContent.trim() || "Offre spéciale";
  const priceText = card.querySelector("p b")?.textContent || "0";
  const price = Number(priceText.replace(/[^0-9.,]/g, "").replace(",", ".")) || 0;
  const image = card.querySelector("img")?.src || "";
  const label = card.querySelector("small")?.textContent.toLowerCase() || "";
  const category = label.includes("audio") ? "audio" : label.includes("énergie") ? "charge" : "protection";
  const item = {name, price, image, category, description: `Profitez de notre offre ${name}, sélectionnée par HIGHEND TECH.`};
  card.classList.add("productClickable"); card.setAttribute("tabindex", "0"); card.setAttribute("role", "link");
  card.addEventListener("click", () => { window.location.href = productUrl(item); });
  card.addEventListener("keydown", e => { if (e.key === "Enter") window.location.href = productUrl(item); });
});
document.querySelectorAll(".packCard").forEach(card => {
  const name = card.querySelector("h3")?.textContent.trim() || "Pack HIGHEND";
  const priceText = card.querySelector("strong")?.textContent || "0";
  const price = Number(priceText.replace(/[^0-9.,]/g, "").replace(",", ".")) || 0;
  const image = card.querySelector("img")?.src || "";
  const description = card.querySelector("p")?.textContent.trim() || "Une sélection d'accessoires réunis dans un pack.";
  const item = {name, price, image, category: "gadgets", description};
  card.classList.add("productClickable");
  const link = card.querySelector("a"); if (link) { link.href = productUrl(item); link.removeAttribute("target"); }
  card.addEventListener("click", e => { if (!e.target.closest("a")) window.location.href = productUrl(item); });
});

cards.forEach(card => {
  card.classList.add("productClickable");
  card.setAttribute("tabindex", "0");
  card.setAttribute("role", "link");
  card.setAttribute("aria-label", `Voir le détail de ${getCardProduct(card).name}`);
  const go = () => { window.location.href = productUrl(getCardProduct(card)); };
  card.addEventListener("click", go);
  card.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); go(); } });
});
apply();

// Cinematic scroll reveals: each section and its cards appear progressively as the visitor scrolls.
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealTargets = document.querySelectorAll(".section, .campaignSlide, .offersSection, .shippingSlide, .packsSection, .aiSection, .faqSection, .services, .footerMain");
  revealTargets.forEach((el, index) => {
    el.classList.add("reveal-ready");
    el.style.setProperty("--reveal-delay", `${Math.min(index % 3, 2) * 70}ms`);
    const children = el.querySelectorAll(".product, .offerCard, .miniCatGrid>a, .packCard, .shippingSteps>div, .faqList details, .footerColumn, .footerContact");
    children.forEach((child, childIndex) => {
      child.classList.add("reveal-child-ready");
      child.style.setProperty("--child-delay", `${Math.min(childIndex, 6) * 85}ms`);
    });
  });
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
  }), {threshold: 0.10, rootMargin: "0px 0px -8% 0px"});
  revealTargets.forEach(el => observer.observe(el));
}


// Keep remote product photography from leaving broken-image icons in the storefront.
document.querySelectorAll(".photo img, .offerImage img, .packCard img, .campaignVisual img, #featuredImage").forEach(img => {
  img.addEventListener("error", () => {
    img.classList.add("image-unavailable");
    img.alt = img.alt || "Image produit indisponible";
  }, {once:true});
});


// HIGHEND TECH signature motion layer: scroll progress, spotlight, depth and magnetic response.
(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const progress = document.createElement("div");
  progress.className = "ht-progress";
  document.body.appendChild(progress);
  const glow = document.createElement("div");
  glow.className = "ht-cursor-glow";
  document.body.appendChild(glow);

  let raf = 0;
  const updateScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
    const hero = document.querySelector(".featuredProduct");
    if (hero && window.innerWidth > 850 && !reduce) {
      const y = Math.min(window.scrollY, hero.offsetHeight);
      hero.style.setProperty("--hero-scroll", `${y * .12}px`);
      const visual = hero.querySelector(".featuredVisual");
      if (visual) visual.style.transform = `translate3d(0,${y * .10}px,0) scale(${1 - Math.min(y / 5000, .06)})`;
    }
    raf = 0;
  };
  window.addEventListener("scroll", () => {
    if (!raf) raf = requestAnimationFrame(updateScroll);
  }, {passive:true});
  updateScroll();

  if (!reduce && window.matchMedia("(pointer:fine)").matches) {
    window.addEventListener("pointermove", event => {
      root.style.setProperty("--mx", `${event.clientX}px`);
      root.style.setProperty("--my", `${event.clientY}px`);
    }, {passive:true});

    // A restrained 3D tilt: enough to create depth, never enough to obstruct text.
    document.querySelectorAll(".product, .offerCard, .packCard").forEach(card => {
      card.addEventListener("pointermove", event => {
        if (card.hidden) return;
        const r = card.getBoundingClientRect();
        const x = (event.clientX - r.left) / r.width - .5;
        const y = (event.clientY - r.top) / r.height - .5;
        card.style.transform = `perspective(900px) rotateX(${-y * 5}deg) rotateY(${x * 6}deg) translateY(-5px)`;
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });

    // Magnetic micro-interaction on primary actions.
    document.querySelectorAll(".campaignBtn,.jumpOrder,.submitOrder,.footerWhatsApp").forEach(button => {
      button.addEventListener("pointermove", event => {
        const r = button.getBoundingClientRect();
        const dx = event.clientX - (r.left + r.width / 2);
        const dy = event.clientY - (r.top + r.height / 2);
        button.style.transform = `translate(${dx * .08}px,${dy * .12}px)`;
      });
      button.addEventListener("pointerleave", () => { button.style.transform = ""; });
    });
  }

  // Hero image follows pointer with a soft 3D response on desktop.
  const visual = document.querySelector(".featuredImageFrame");
  if (visual && !reduce && window.matchMedia("(pointer:fine)").matches) {
    const hero = document.querySelector(".featuredProduct");
    hero?.addEventListener("pointermove", event => {
      const r = hero.getBoundingClientRect();
      const rx = ((event.clientY - r.top) / r.height - .5) * -7;
      const ry = ((event.clientX - r.left) / r.width - .5) * 9;
      visual.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    hero?.addEventListener("pointerleave", () => { visual.style.transform = ""; });
  }
})();

// V10 cinematic atmosphere: lightweight canvas particles + pointer/scroll parallax.
(() => {
  const canvas = document.getElementById('heroParticles');
  const hero = document.querySelector('.featuredProduct');
  const visual = document.querySelector('.featuredImageFrame');
  if (!canvas || !hero) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0, height = 0, dpr = 1, points = [], raf = 0;
  const pointer = {x: .5, y: .5};
  const makePoints = () => {
    const count = Math.min(125, Math.max(48, Math.floor(width * height / 12500)));
    points = Array.from({length: count}, () => ({x:Math.random()*width,y:Math.random()*height,r:.35+Math.random()*1.5,a:.15+Math.random()*.55,s:.08+Math.random()*.3,p:Math.random()*Math.PI*2}));
  };
  const resize = () => {
    const rect = hero.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.7);
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    canvas.style.width = width+'px'; canvas.style.height = height+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0); makePoints();
  };
  const draw = (time=0) => {
    ctx.clearRect(0,0,width,height);
    for (const p of points) {
      const drift = reduce ? 0 : Math.sin(time*.00035+p.p)*7;
      const x = p.x + drift + (pointer.x-.5)*18*p.s;
      const y = (p.y + (reduce ? 0 : time*.006*p.s)) % height;
      const alpha = p.a*(.65+.35*Math.sin(time*.001+p.p));
      ctx.beginPath(); ctx.arc(x,y,p.r,0,Math.PI*2);
      ctx.fillStyle = `rgba(157,180,255,${alpha})`; ctx.fill();
    }
    if (!reduce) raf = requestAnimationFrame(draw);
  };
  resize(); draw();
  window.addEventListener('resize', resize, {passive:true});
  if (!reduce && window.matchMedia('(pointer:fine)').matches) {
    hero.addEventListener('pointermove', e => {
      const r=hero.getBoundingClientRect(); pointer.x=(e.clientX-r.left)/r.width; pointer.y=(e.clientY-r.top)/r.height;
      hero.style.setProperty('--pointer-x', `${pointer.x*100}%`);
      hero.style.setProperty('--pointer-y', `${pointer.y*100}%`);
      if (visual) visual.style.transform = `rotateX(${(pointer.y-.5)*-5}deg) rotateY(${(pointer.x-.5)*7}deg)`;
    }, {passive:true});
    hero.addEventListener('pointerleave', () => {pointer.x=.5;pointer.y=.5;if(visual)visual.style.transform='';});
  }
  // Subtle camera pull as the visitor starts scrolling away from the hero.
  let scrollTick=false;
  window.addEventListener('scroll',()=>{
    if(scrollTick)return; scrollTick=true;
    requestAnimationFrame(()=>{
      const y=Math.min(window.scrollY,hero.offsetHeight);
      hero.style.setProperty('--hero-scroll',`${y*.16}px`);
      if(visual && window.innerWidth>760) visual.style.translate=`0 ${y*.045}px`;
      scrollTick=false;
    });
  },{passive:true});
})();

// V12: unified, progressive scroll choreography for sections and their content.
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  const sections = document.querySelectorAll(
    '.featuredCopy,.featuredVisual,.section,.campaignSlide,.offersSection,.shippingSlide,.packsSection,.miniCategories,.aiSection,.faqSection,.services,.footerMain'
  );
  document.documentElement.classList.add('reveal-ready');
  const all = [];
  sections.forEach((section, index) => {
    section.dataset.reveal = '';
    section.style.setProperty('--reveal-delay', `${(index % 3) * 90}ms`);
    all.push(section);
    const children = section.querySelectorAll(
      '.product,.offerCard,.miniCatGrid>a,.packCard,.shippingSteps>div,.faqList details,.footerColumn,.footerContact,.serviceItem'
    );
    children.forEach((child, childIndex) => {
      child.dataset.revealChild = '';
      child.style.setProperty('--child-delay', `${Math.min(childIndex, 5) * 85}ms`);
      all.push(child);
    });
  });
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, {threshold: 0.12, rootMargin: '0px 0px -7% 0px'});
  all.forEach(node => observer.observe(node));
})();


// Live catalogue: replace the visual demo cards with active products from Supabase.
(async () => {
  const client = window.HT_SUPABASE;
  if (!client || !window.HT_SUPABASE_READY) return;
  const connection = await window.HT_SUPABASE_READY;
  if (!connection.ok) return;

  const { data: products, error } = await client
    .from("products")
    .select("id,name,slug,short_description,description,price,compare_at_price,stock_quantity,is_featured,is_best_seller,is_new_arrival,categories(name,slug),product_images(image_url,is_primary,sort_order)")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[HIGHEND TECH] Could not load live products:", error.message);
    return;
  }

  const imageFor = product => {
    const images = [...(product.product_images || [])].sort((a,b) =>
      Number(b.is_primary) - Number(a.is_primary) || Number(a.sort_order) - Number(b.sort_order)
    );
    return images[0]?.image_url || "";
  };
  const categoryFor = product => product.categories?.slug || "gadgets";
  const categoryLabel = product => product.categories?.name || "ACCESSOIRES";
  const makeCard = product => {
    const article = document.createElement("article");
    article.className = "product productClickable";
    article.dataset.cat = categoryFor(product);
    article.dataset.productId = product.id;
    article.dataset.name = product.name.toLowerCase();
    article.tabIndex = 0;
    article.setAttribute("role", "link");
    article.setAttribute("aria-label", `Voir le détail de ${product.name}`);

    const photo = document.createElement("div");
    photo.className = "photo";
    const label = document.createElement("label");
    label.textContent = product.is_best_seller ? "BEST SELLER" : product.is_new_arrival ? "NOUVEAU" : "HIGHEND TECH";
    const quick = document.createElement("span");
    quick.className = "add";
    quick.setAttribute("aria-hidden", "true");
    quick.textContent = "↗";
    const img = document.createElement("img");
    img.src = imageFor(product);
    img.alt = product.name;
    img.loading = "lazy";
    photo.append(label, quick, img);

    const info = document.createElement("div");
    info.className = "prodInfo";
    const titleWrap = document.createElement("div");
    const small = document.createElement("small");
    small.textContent = categoryLabel(product).toUpperCase();
    const title = document.createElement("h3");
    title.textContent = product.name;
    titleWrap.append(small, title);
    const price = document.createElement("b");
    price.textContent = `${Number(product.price).toLocaleString("fr-FR")} DH`;
    info.append(titleWrap, price);

    const desc = document.createElement("p");
    desc.textContent = product.short_description || product.description || "";
    article.append(photo, info, desc);
    const go = () => { window.location.href = productUrl({ id: product.id }); };
    article.addEventListener("click", go);
    article.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); go(); }
    });
    return article;
  };

  const bestGrid = document.querySelector("#catalogue .productsGrid");
  const newGrid = document.querySelector("#newArrivals .productsGrid");
  const best = products.filter(p => p.is_best_seller);
  const arrivals = products.filter(p => p.is_new_arrival);
  const showEmpty = (grid, message) => {
    if (!grid) return;
    const note = document.createElement("p");
    note.className = "demoNote";
    note.textContent = message;
    grid.replaceChildren(note);
  };
  if (bestGrid) {
    if (best.length) bestGrid.replaceChildren(...best.map(makeCard));
    else showEmpty(bestGrid, "Nos produits sélectionnés seront bientôt disponibles.");
  }
  if (newGrid) {
    if (arrivals.length) newGrid.replaceChildren(...arrivals.map(makeCard));
    else showEmpty(newGrid, "Les nouveautés seront affichées ici dès leur publication.");
  }

  const featured = products.find(p => p.is_featured);
  if (featured) {
    renderFeaturedProduct({
      id: featured.id,
      name: featured.name,
      description: featured.short_description || featured.description || "",
      price: Number(featured.price),
      badge: "SÉLECTION HIGHEND",
      image: imageFor(featured),
      category: categoryFor(featured)
    });
  }

  cards = [...document.querySelectorAll(".productsGrid .product")];
  apply();
})();
