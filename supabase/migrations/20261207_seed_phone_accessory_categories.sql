-- HIGHEND TECH — editable starter categories for the phone-accessory catalogue
-- All entries remain fully editable/removable from the Admin Categories page.
insert into public.categories
  (name, slug, description, icon_name, sort_order, is_active, is_nav_visible, nav_sort_order, is_featured, featured_sort_order)
values
  ('Coques & Étuis', 'coques-et-etuis', 'Des coques et étuis pour protéger votre smartphone avec style.', 'smartphone', 10, true, true, 10, true, 10),
  ('Protection écran & caméra', 'protection-ecran-camera', 'Verres trempés et protections pour préserver votre écran et vos objectifs.', 'shield', 20, true, true, 20, true, 20),
  ('Chargeurs & Câbles', 'chargeurs-et-cables', 'Charge rapide, adaptateurs et câbles pour rester connecté.', 'bolt', 30, true, true, 30, true, 30),
  ('Écouteurs & Audio', 'ecouteurs-et-audio', 'Écouteurs sans fil, casques et accessoires audio.', 'headphones', 40, true, true, 40, true, 40),
  ('Batteries externes', 'batteries-externes', 'Des réserves d’énergie pratiques pour vos déplacements.', 'battery_charging_full', 50, true, true, 50, false, 0),
  ('Supports & Accessoires voiture', 'supports-accessoires-voiture', 'Supports voiture et accessoires pour un usage confortable au quotidien.', 'phone_in_talk', 60, true, true, 60, false, 0),
  ('Montres connectées & Bracelets', 'montres-connectees-bracelets', 'Montres connectées, bracelets et accessoires compatibles.', 'watch', 70, true, true, 70, false, 0)
on conflict (slug) do nothing;
