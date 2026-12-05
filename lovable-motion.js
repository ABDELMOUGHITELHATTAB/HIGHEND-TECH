/* HIGHEND TECH — self-contained scroll motion (no CDN / no external library) */
(() => {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, root=document) => Array.from(root.querySelectorAll(s));
  const one = (s, root=document) => root.querySelector(s);
  if (reduce) return;

  // Mark elements for progressive reveal. They remain visible if JS is unavailable.
  const reveal = (el, delay=0) => {
    if (!el) return;
    el.classList.add('ht-reveal');
    el.style.setProperty('--ht-delay', `${delay}ms`);
  };
  const revealGroup = (els, step=110) => els.forEach((el,i)=>reveal(el,i*step));

  const hero = one('.featuredProduct');
  if (hero) {
    reveal(one('.featuredEyebrow',hero),80);
    reveal(one('.featuredKicker',hero),150);
    reveal(one('.featuredCopy h1',hero),220);
    reveal(one('.featuredDescription',hero),360);
    reveal(one('.heroActions',hero),460);
    reveal(one('.featuredMeta',hero),540);
    reveal(one('.featuredImageFrame',hero),260);
    reveal(one('.heroPrice',hero),500);
    reveal(one('.heroSideNote',hero),580);
    reveal(one('.heroScrollCue',hero),680);
  }
  $('.productSection').forEach(section=>{
    reveal(one('.heading',section));
    revealGroup($('.product',section),115);
  });
  const campaign=one('.campaignSlide');
  if(campaign){reveal(one('.campaignCopy',campaign),80);reveal(one('.campaignVisual',campaign),180);reveal(one('.campaignNumber',campaign),300);}
  reveal(one('.offersIntro'));
  revealGroup($('.offerCard'),140);
  reveal(one('.miniCategories .heading'));
  revealGroup($('.miniCatGrid>a'),85);
  const ship=one('.shippingSlide');
  if(ship){reveal(one('.shippingGraphic',ship),80);reveal(one('.shippingCopy',ship),180);revealGroup($('.shippingSteps > *',ship),120);}
  reveal(one('.packsSection .heading'));
  revealGroup($('.packCard'),130);
  reveal(one('.faqSection .heading'));
  revealGroup($('.faqList details'),90);
  const productPage=one('.productPage');
  if(productPage){reveal(one('.productGallery',productPage),60);reveal(one('.productSummary',productPage),180);reveal(one('.relatedHeading',productPage),80);revealGroup($('#relatedGrid>a'),110);}

  // Activate CSS reveal only after every target has been prepared.
  document.documentElement.classList.add('ht-motion-ready');

  // IntersectionObserver reveals sections as they enter the viewport.
  const io = ('IntersectionObserver' in window) ? new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.add('ht-visible');io.unobserve(entry.target);}
    });
  },{threshold:0.12,rootMargin:'0px 0px -6% 0px'}) : null;
  $('.ht-reveal').forEach(el=>{if(io)io.observe(el);else el.classList.add('ht-visible');});

  // Scroll-linked parallax: direct progress mapping, no third-party runtime.
  const parallax=[];
  const addParallax=(el,amount,scale=1)=>{if(el)parallax.push({el,amount,scale});};
  addParallax(one('.featuredImageFrame img'),-72,1.045);
  addParallax(one('.featuredHalo'),-35,1.12);
  addParallax(one('.campaignVisual img'),-58,1.06);
  addParallax(one('.shippingCircle'),-24,1.0);
  let ticking=false;
  const update=()=>{
    const vh=window.innerHeight||800;
    parallax.forEach(({el,amount,scale})=>{
      const r=el.getBoundingClientRect();
      const progress=(vh-r.top)/(vh+r.height);
      const y=(progress-.5)*amount;
      el.style.transform=`translate3d(0,${y.toFixed(1)}px,0) scale(${scale})`;
    });
    ticking=false;
  };
  const onScroll=()=>{if(!ticking){requestAnimationFrame(update);ticking=true;}};
  if(parallax.length){window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',onScroll);update();}

  // Subtle pointer depth on desktop product tiles.
  if(window.matchMedia('(hover:hover) and (pointer:fine)').matches){
    $('.product,.offerCard,.packCard').forEach(card=>{
      card.addEventListener('pointermove',e=>{
        const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
        card.style.transform=`translateY(-5px) rotateX(${(-y*2.2).toFixed(2)}deg) rotateY(${(x*2.2).toFixed(2)}deg)`;
      });
      card.addEventListener('pointerleave',()=>{card.style.transform='';});
    });
  }
  window.addEventListener('load',()=>{if(parallax.length)update();},{once:true});
})();
