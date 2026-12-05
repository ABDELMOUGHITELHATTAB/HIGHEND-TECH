HIGHEND TECH — V11 / IMMERSIVE EDITORIAL
=========================================

Cette version est une refonte visuelle majeure de la boutique existante.
Elle conserve les pages, les liens produits, les filtres, la recherche et le
parcours de commande WhatsApp, mais remplace entièrement le système visuel.

DIRECTION VISUELLE
------------------
- Univers sombre éditorial, contraste élevé et mise en page asymétrique.
- Hero grand format avec halo lumineux, anneaux orbitaux, particules Canvas,
  profondeur, flottement du produit et réaction au pointeur.
- Typographie Space Grotesk / Manrope avec détails techniques DM Mono.
- Accent principal acid-lime, bleu électrique et nuances froides maîtrisées.
- Cartes produits, offres et packs repensés avec scènes produit et interactions.
- Animations d'apparition déclenchées au scroll (IntersectionObserver).
- Fiche produit et formulaire de commande redessinés dans le même langage.
- Responsive mobile et prise en charge de prefers-reduced-motion.

FICHIERS
--------
- index.html : accueil et catalogue.
- product.html : fiche produit et commande directe.
- css/style.css : nouveau système visuel complet de la boutique.
- css/product.css : nouveau système visuel de la fiche produit.
- js/app.js : interactions existantes + mouvement/scroll et reveals.
- js/product-page.js : logique de commande existante + reveals.
- assets/ : logos HIGHEND TECH fournis dans le projet.

IMPORTANT — CE QUI N'EST PAS ENCORE RÉALISÉ
------------------------------------------
- Le hero utilise une composition CSS/Canvas 2D, pas un modèle 3D WebGL/Three.js.
- Les produits, prix et visuels restent des données de démonstration.
- Le WhatsApp 212600000000 est un numéro de démonstration à remplacer.
- Le site reste un frontend statique : pas de Supabase, pas de dashboard admin,
  pas de base de données ni de stockage serveur des commandes.
- L'assistant WhatsApp IA est une section de présentation, pas un agent connecté.

AVANT PUBLICATION
-----------------
1. Remplacer le numéro WhatsApp de démonstration par le numéro Business réel.
2. Remplacer les produits, prix, descriptions et photos par le catalogue validé.
3. Vérifier les liens, les images et le formulaire sur mobile et desktop.
4. Configurer ensuite le backend, l'administration et le stockage des commandes.

LANCEMENT LOCAL
---------------
Ouvrir index.html dans un navigateur, ou lancer :
python -m http.server 8000
Puis visiter http://localhost:8000


V12 VISUAL UPDATE
- Light theme aligned to the approved HIGHEND TECH logo: white/off-white surfaces, deep navy, restrained royal blue, and gold accents.
- Removed the V11 acid-lime/dark visual palette.
- Added one consistent IntersectionObserver scroll-reveal system for homepage sections, product cards, offers, FAQ, footer and product-page content.
- Added reduced-motion support and retained responsive layouts.
- This remains a static HTML/CSS/JS storefront; product data, WhatsApp destination and backend/admin integrations still require real production values.

V15 MOTION FIX: Scroll reveal and parallax now run with native browser APIs. No GSAP CDN or external animation library is required. Keep js/lovable-motion.js and the V15 motion CSS overrides in place.

HIGHEND TECH — V17 SIGNATURE PRODUCT FRAME
-----------------------------------------
- Ajout du cadre vertical Gold + Royal Blue dans les cartes Best Sellers et New Arrivals.
- Le même cadre est utilisé sur la galerie de la fiche produit et les produits associés.
- Le cadre est un PNG avec transparence au centre : les images produits restent séparées
  et peuvent être remplacées sans créer une nouvelle composition pour chaque produit.
- Asset : assets/ht-tech-gold-blue-frame.png.


V18 — HERO FRAME + TYPOGRAPHY
- Replaced the PNG overlay treatment with a real CSS-built Gold/Royal Blue frame.
- Applied the signature frame around the featured hero product; removed decorative hero background elements.
- Product image remains a separate image element, blended into the light stage to reduce its white photo background.
- Increased typography sizes and contrast across homepage and product detail pages, including mobile breakpoints.
- Removed the frame PNG overlay from the product detail page; the frame is now CSS.
- The hero still uses the current demo product image; use a transparent-background product cutout for the cleanest result when replacing demo data.


ADMIN DASHBOARD — V1
--------------------
- URL : /admin/ (GitHub Pages: /HIGHEND-TECH/admin/)
- Connexion Supabase Auth obligatoire ; l'accès est limité au profil dont role = admin.
- Catalogue : ajout, modification, archivage, suppression, images multiples via le bucket product-images, variantes, coût d'achat et stock.
- Commandes : liste, recherche, statuts, détail, impression et notifications Realtime.
- Clients : fiche et historique consolidé par numéro de téléphone.
- Inventaire : ajustements atomiques avec journal de mouvements.
- Analyses : ventes livrées, coûts produits, charges saisies et résultat estimé.
- Accueil : produit Hero, sections activables et ordre modifiable ; Best Sellers calculés depuis les commandes livrées, New Arrivals manuels.
- Réglages : coordonnées, livraison par ville et registre des dépenses.
- Promotions : gestion des offres de base.
- La migration admin se trouve dans supabase/migrations/20261205_admin_operations.sql.

IMPORTANT
---------
- Les données réelles de la boutique sont encore à saisir ; aucun faux produit ou fausse commande n'a été ajouté.
- Les commandes provenant d'une fiche produit publiée avec un product_id sont enregistrées par submit_cod_order et le stock est décrémenté côté serveur.
- Le résultat financier est une estimation qui dépend de la saisie des coûts d'achat et des charges réelles de livraison/activité.
- Le site reste publié par GitHub Pages uniquement si Settings > Pages pointe vers main / root. La publication distante doit être vérifiée après le déploiement.
