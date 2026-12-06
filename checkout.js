(() => {
  const KEY = "atelierTechCartV1";
  const WHATSAPP_NUMBER = "212600000000"; // Numéro de démonstration : à remplacer avant publication.
  const money = n => `${Number(n || 0).toLocaleString("fr-FR")} DH`;
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[c]));
  const readCart = () => { try { const c = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(c) ? c.filter(i => i && typeof i.name === "string" && Number.isFinite(Number(i.price)) && Number(i.price) >= 0 && Number.isInteger(Number(i.qty)) && Number(i.qty) > 0) : []; } catch { return []; } };
  let cart = readCart();
  const itemsEl = document.getElementById("checkoutItems");
  const total = cart.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
  function render() {
    const count = cart.reduce((s, i) => s + i.qty, 0);
    document.getElementById("summaryCount").textContent = `${count} article${count > 1 ? "s" : ""}`;
    document.getElementById("checkoutSubtotal").textContent = money(total);
    document.getElementById("checkoutTotal").textContent = money(total);
    if (!cart.length) {
      itemsEl.innerHTML = '<div class="checkoutEmpty"><span class="checkout-empty-mark" aria-hidden="true"></span><b>Votre panier est vide</b><p>Ajoutez des articles avant de passer commande.</p><a href="index.html#catalogue">Découvrir les produits</a></div>';
      document.querySelector("#checkoutForm button[type=submit]").disabled = true;
      return;
    }
    itemsEl.innerHTML = cart.map(i => `<div class="checkoutItem"><img src="${safe(i.image || "")}" alt="" loading="lazy"><div><b>${safe(i.name)}</b><small>Quantité : ${i.qty}</small></div><strong>${money(i.price * i.qty)}</strong></div>`).join("");
  }
  render();
  const form = document.getElementById("checkoutForm");
  const notice = document.getElementById("formNotice");
  function setError(field, message) { const el = field.closest(".field"); el.classList.toggle("invalid", !!message); el.querySelector(".fieldError").textContent = message || ""; }
  form.querySelectorAll("input,textarea").forEach(field => field.addEventListener("input", () => setError(field, "")));
  form.addEventListener("submit", event => {
    event.preventDefault(); notice.textContent = "";
    if (!cart.length) { notice.textContent = "Votre panier est vide. Retournez à la boutique pour choisir vos articles."; return; }
    const data = new FormData(form);
    const fullName = String(data.get("fullName") || "").trim();
    const phoneRaw = String(data.get("phone") || "").trim();
    const digits = phoneRaw.replace(/\D/g, "");
    const phoneValid = /^(0[67]\d{8}|[67]\d{8}|212[67]\d{8})$/.test(digits);
    const city = String(data.get("city") || "").trim();
    const address = String(data.get("address") || "").trim();
    let valid = true;
    const fields = [...form.querySelectorAll(".field")];
    fields.forEach(w => { const f = w.querySelector("input,textarea"); if (f.name === "note") return; let msg = "";
      if (!String(f.value || "").trim()) msg = "Ce champ est obligatoire.";
      else if (f.name === "fullName" && fullName.length < 3) msg = "Veuillez saisir votre nom complet.";
      else if (f.name === "phone" && !phoneValid) msg = "Entrez un numéro marocain valide (06/07…).";
      else if (f.name === "address" && address.length < 8) msg = "Ajoutez une adresse plus précise.";
      setError(f, msg); if (msg) valid = false;
    });
    if (!valid) { notice.textContent = "Vérifiez les champs signalés avant de continuer."; form.querySelector(".field.invalid input, .field.invalid textarea")?.focus(); return; }
    const phone = digits.startsWith("0") ? "+212 " + digits.slice(1) : digits.startsWith("212") ? "+" + digits : "+212 " + digits;
    const lines = cart.map(i => `• ${i.name} × ${i.qty} — ${money(i.price * i.qty)}`).join("\n");
    const message = ["Salam, je souhaite confirmer cette demande de commande Atelier Tech :", "", lines, "", `Sous-total produits : ${money(total)}`, "Livraison : à confirmer avec votre équipe", "", `Nom : ${fullName}`, `Téléphone : ${phone}`, `Ville : ${city}`, `Adresse : ${address}`, data.get("note") ? `Note : ${String(data.get("note")).trim()}` : "", "", "Merci de me confirmer la disponibilité, les frais et le délai de livraison avant validation finale."].filter(Boolean).join("\n");
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (!win) window.location.href = url;
  });
})();
