/* Espace admin Selestic — demandes + stock (Supabase, accès réservé aux comptes authentifiés) */
(function () {
  var app = document.getElementById("app"), S = window.SUPA, tab = "demandes", filter = "tous";
  var KIND = { devis: "Devis", rdv: "Rendez-vous", simulateur: "Simulateur" };
  var ST = { nouveau: "Nouveau", en_cours: "En cours", traite: "Traité", archive: "Archivé" };
  var CATS = ["Volants", "Cuirs", "Alcantara", "Tissus", "Ceintures", "Couvre-volants", "Autre"];
  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(d) { return new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }); }
  function safeUrl(u) { return /^https:\/\//.test(u) ? u : ""; }

  function loginView(msg) {
    app.innerHTML = '<form class="form login" id="lf"><h1 style="font-family:var(--serif);margin-bottom:18px">Espace admin</h1>' +
      '<div class="field"><label>E-mail</label><input name="e" type="email" autocomplete="username" required></div>' +
      '<div class="field"><label>Mot de passe</label><input name="p" type="password" autocomplete="current-password" required></div>' +
      '<button class="btn btn-primary" type="submit">Se connecter</button><p class="err">' + esc(msg || "") + "</p></form>";
    document.getElementById("lf").onsubmit = function (ev) {
      ev.preventDefault(); var f = ev.target;
      S.login(f.e.value.trim(), f.p.value).then(main).catch(function (x) {
        var m = ""; try { m = JSON.parse(x.message).error_code || ""; } catch (e) { m = String(x && x.message || x); }
        var t = { invalid_credentials: "E-mail ou mot de passe incorrect.", email_not_confirmed: "Compte non confirmé : recréez-le avec « Auto Confirm User ».", over_request_rate_limit: "Trop d’essais, patientez quelques minutes." };
        loginView(t[m] || "Connexion impossible (" + m.slice(0, 80) + ").");
      });
    };
  }
  function shell(inner) {
    var s = S.session();
    app.innerHTML = '<div class="ad-top"><h1>Selestic · Admin</h1><div><span class="meta" style="color:var(--mut);font-size:.85rem;margin-right:10px">' + esc(window.ADMIN_OPEN ? "MODE OUVERT (sans connexion)" : s && s.email) +
      '</span><button class="sm" id="out">Déconnexion</button></div></div>' +
      '<div class="ad-tabs"><button data-t="demandes" class="' + (tab === "demandes" ? "on" : "") + '">Demandes</button><button data-t="stock" class="' + (tab === "stock" ? "on" : "") + '">Stock</button><button data-t="real" class="' + (tab === "real" ? "on" : "") + '">Réalisations</button><button data-t="planning" class="' + (tab === "planning" ? "on" : "") + '">Planning</button></div><div id="pane">' + inner + "</div>";
    document.getElementById("out").onclick = function () { S.logout(); if (window.ADMIN_OPEN) return location.reload(); loginView(); };
    [].forEach.call(app.querySelectorAll(".ad-tabs button"), function (b) { b.onclick = function () { tab = b.dataset.t; main(); }; });
  }
  function fail(e) {
    if (e && (e.status === 401 || /no session|JWT/i.test(e.message))) { S.logout(); return loginView("Session expirée, reconnectez-vous."); }
    document.getElementById("pane").innerHTML = '<p class="err">Erreur : ' + esc(e && e.message) + "</p>";
  }

  /* ---------- Demandes ---------- */
  function demandes() {
    shell('<p class="empty">Chargement…</p>');
    S.a("/rest/v1/requests?select=*&order=created_at.desc&limit=300").then(function (rows) {
      var counts = { nouveau: 0 }; rows.forEach(function (r) { if (r.status === "nouveau") counts.nouveau++; });
      var list = rows.filter(function (r) { return filter === "tous" ? r.status !== "archive" : r.status === filter; });
      var fl = ["tous", "nouveau", "en_cours", "traite", "archive"].map(function (f) {
        return '<button class="sm ' + (f === filter ? "on" : "") + '" data-f="' + f + '" style="' + (f === filter ? "background:var(--green);border-color:var(--green-b)" : "") + '">' + (f === "tous" ? "Actives" : ST[f]) + (f === "nouveau" ? " (" + counts.nouveau + ")" : "") + "</button>";
      }).join(" ");
      document.getElementById("pane").innerHTML = '<div class="req-a" style="margin-bottom:16px">' + fl + "</div>" +
        (list.length ? list.map(card).join("") : '<p class="empty">Aucune demande.</p>');
      [].forEach.call(document.querySelectorAll("[data-f]"), function (b) { b.onclick = function () { filter = b.dataset.f; demandes(); }; });
      [].forEach.call(document.querySelectorAll("select[data-id]"), function (s) {
        s.onchange = function () { S.a("/rest/v1/requests?id=eq." + s.dataset.id, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ status: s.value }) }).then(demandes).catch(fail); };
      });
      [].forEach.call(document.querySelectorAll("[data-del]"), function (b) {
        b.onclick = function () { if (confirm("Supprimer définitivement cette demande ?")) S.a("/rest/v1/requests?id=eq." + b.dataset.del, { method: "DELETE" }).then(demandes).catch(fail); };
      });
    }).catch(fail);
  }
  function card(r) {
    var ph = (r.photos || []).map(safeUrl).filter(Boolean).map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Photo client" loading="lazy"></a>'; }).join("");
    var wa = String(r.tel || "").replace(/[^\d+]/g, "").replace(/^0/, "33").replace(/^\+/, "");
    return '<article class="req st-' + esc(r.status) + '"><div class="req-h"><div><span class="kind">' + esc(KIND[r.kind] || r.kind) + "</span><b>" + esc(r.nom) + '</b></div><span class="meta">' + fmt(r.created_at) + "</span></div>" +
      '<p class="meta" style="margin-top:6px"><a href="tel:' + esc(r.tel) + '">' + esc(r.tel) + '</a> · <a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a> · <a href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a></p>' +
      "<pre>" + esc(r.summary) + "</pre>" + (ph ? '<div class="ph-l">' + ph + "</div>" : "") +
      '<div class="req-a"><select data-id="' + esc(r.id) + '" aria-label="Statut">' + Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + (k === r.status ? " selected" : "") + ">" + ST[k] + "</option>"; }).join("") +
      '</select><button class="sm danger" data-del="' + esc(r.id) + '">Supprimer</button></div></article>';
  }

  /* ---------- Stock ---------- */
  var editing = null;
  function stock() {
    shell('<p class="empty">Chargement…</p>');
    S.a("/rest/v1/stock?select=*&order=sort.asc,id.desc").then(function (rows) { drawStock(rows); }).catch(fail);
  }
  function drawStock(rows) {
    var e = editing || {};
    var form = '<form class="form" id="sf" style="margin-bottom:22px"><h3 style="margin-bottom:14px">' + (e.id ? "Modifier l’article" : "Ajouter un article") + '</h3><div class="grid2">' +
      '<div class="field"><label>Catégorie</label><select name="cat">' + CATS.map(function (c) { return "<option" + (c === (e.cat || "Volants") ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label>Nom *</label><input name="nom" required maxlength="120" value="' + esc(e.nom) + '"></div>' +
      '<div class="field"><label>Matière</label><input name="matiere" value="' + esc(e.matiere) + '"></div>' +
      '<div class="field"><label>Couleur</label><input name="couleur" value="' + esc(e.couleur) + '"></div>' +
      '<div class="field"><label>Prix (€, vide = sur demande)</label><input name="prix" inputmode="decimal" value="' + esc(e.prix == null ? "" : e.prix) + '"></div>' +
      '<div class="field"><label>Photo</label><input name="img" type="file" accept="image/*"></div></div>' +
      '<div class="field"><label>Description</label><textarea name="description">' + esc(e.description) + "</textarea></div>" +
      '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" name="published"' + (e.id ? (e.published ? " checked" : "") : " checked") + "> Visible sur le site</label>" +
      '<button class="btn btn-primary" type="submit">' + (e.id ? "Enregistrer" : "Ajouter") + "</button>" + (e.id ? ' <button class="sm" type="button" id="cx">Annuler</button>' : "") + '<p class="err" id="sferr"></p></form>';
    document.getElementById("pane").innerHTML = form + (rows.length ? rows.map(function (r) {
      return '<div class="stk"><img src="' + esc(safeUrl(r.image_url)) + '" alt=""><div class="' + (r.published ? "" : "off") + '"><b>' + esc(r.nom) + '</b><div class="meta" style="color:var(--mut);font-size:.85rem">' +
        esc([r.cat, r.matiere, r.couleur, r.prix ? r.prix + " €" : "Prix sur demande"].filter(Boolean).join(" · ")) + (r.published ? "" : " · masqué") + '</div></div><div class="req-a"><button class="sm" data-e="' + r.id + '">Modifier</button><button class="sm danger" data-d="' + r.id + '">Supprimer</button></div></div>';
    }).join("") : '<p class="empty">Aucun article pour le moment. Ajoutez vos produits ci-dessus : ils apparaîtront sur la page Stock.</p>');
    var byId = {}; rows.forEach(function (r) { byId[r.id] = r; });
    [].forEach.call(document.querySelectorAll("[data-e]"), function (b) { b.onclick = function () { editing = byId[b.dataset.e]; drawStock(rows); window.scrollTo(0, 0); }; });
    [].forEach.call(document.querySelectorAll("[data-d]"), function (b) { b.onclick = function () { if (confirm("Supprimer cet article ?")) S.a("/rest/v1/stock?id=eq." + b.dataset.d, { method: "DELETE" }).then(stock).catch(fail); }; });
    var cx = document.getElementById("cx"); if (cx) cx.onclick = function () { editing = null; drawStock(rows); };
    document.getElementById("sf").onsubmit = function (ev) {
      ev.preventDefault(); var f = ev.target, err = document.getElementById("sferr"), btn = f.querySelector("button[type=submit]"); err.textContent = ""; btn.disabled = true;
      var prix = f.prix.value.replace(",", ".").trim(); if (prix && isNaN(Number(prix))) { err.textContent = "Prix invalide."; btn.disabled = false; return; }
      var file = f.img.files[0];
      (file ? S.uploadStock(file) : Promise.resolve(e.image_url || "")).then(function (url) {
        var row = { cat: f.cat.value, nom: f.nom.value.trim(), matiere: f.matiere.value.trim(), couleur: f.couleur.value.trim(), prix: prix ? Number(prix) : null, description: f.description.value.trim(), image_url: url, published: f.published.checked };
        return e.id ? S.a("/rest/v1/stock?id=eq." + e.id, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) })
                    : S.a("/rest/v1/stock", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) });
      }).then(function () { editing = null; stock(); }).catch(function (x) { btn.disabled = false; err.textContent = "Échec de l’enregistrement : " + (x && x.message || x); });
    };
  }

  /* ---------- Réalisations (photos ajoutées par le client) ---------- */
  var RCATS = ["Sièges", "Volants", "Ciels de toit", "Ceintures", "Panneaux de portes", "Sièges chauffants", "Personnalisation"], redit = null;
  function real() {
    shell('<p class="empty">Chargement…</p>');
    S.a("/rest/v1/gallery?select=*&order=sort.asc,id.desc").then(drawReal).catch(fail);
  }
  function drawReal(rows) {
    var e = redit || {};
    var form = '<form class="form" id="rf" style="margin-bottom:22px"><h3 style="margin-bottom:6px">' + (e.id ? "Modifier la réalisation" : "Ajouter une réalisation") + '</h3><p class="meta" style="color:var(--mut);font-size:.85rem;margin-bottom:14px">Elle apparaît en premier sur la page Réalisations et l’accueil.</p><div class="grid2">' +
      '<div class="field"><label>Catégorie</label><select name="cat">' + RCATS.map(function (c) { return "<option" + (c === (e.cat || RCATS[0]) ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label>Titre *</label><input name="titre" required maxlength="120" value="' + esc(e.titre) + '"></div>' +
      '<div class="field"><label>Véhicule</label><input name="vehicule" value="' + esc(e.vehicule) + '"></div>' +
      '<div class="field"><label>Prestation</label><input name="prestation" value="' + esc(e.prestation) + '"></div>' +
      '<div class="field"><label>Matières</label><input name="matieres" value="' + esc(e.matieres) + '"></div>' +
      '<div class="field"><label>Couleurs</label><input name="couleurs" value="' + esc(e.couleurs) + '"></div>' +
      '<div class="field"><label>Temps de réalisation</label><input name="temps" value="' + esc(e.temps) + '"></div>' +
      '<div class="field"><label>Photo ' + (e.id ? "(vide = garder l’actuelle)" : "*") + '</label><input name="img" type="file" accept="image/*"' + (e.id ? "" : " required") + "></div></div>" +
      '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" name="published"' + (e.id ? (e.published ? " checked" : "") : " checked") + "> Visible sur le site</label>" +
      '<button class="btn btn-primary" type="submit">' + (e.id ? "Enregistrer" : "Ajouter") + "</button>" + (e.id ? ' <button class="sm" type="button" id="rcx">Annuler</button>' : "") + '<p class="err" id="rferr"></p></form>';
    document.getElementById("pane").innerHTML = form + (rows.length ? rows.map(function (r) {
      return '<div class="stk"><img src="' + esc(safeUrl(r.image_url)) + '" alt=""><div class="' + (r.published ? "" : "off") + '"><b>' + esc(r.titre) + '</b><div class="meta" style="color:var(--mut);font-size:.85rem">' + esc([r.cat, r.vehicule, r.matieres].filter(Boolean).join(" · ")) + (r.published ? "" : " · masquée") + '</div></div><div class="req-a"><button class="sm" data-re="' + r.id + '">Modifier</button><button class="sm danger" data-rd="' + r.id + '">Supprimer</button></div></div>';
    }).join("") : '<p class="empty">Aucune photo ajoutée pour l’instant. Les réalisations d’origine du site restent affichées.</p>');
    var byId = {}; rows.forEach(function (r) { byId[r.id] = r; });
    [].forEach.call(document.querySelectorAll("[data-re]"), function (b) { b.onclick = function () { redit = byId[b.dataset.re]; drawReal(rows); window.scrollTo(0, 0); }; });
    [].forEach.call(document.querySelectorAll("[data-rd]"), function (b) { b.onclick = function () { if (confirm("Supprimer cette réalisation ?")) S.a("/rest/v1/gallery?id=eq." + b.dataset.rd, { method: "DELETE" }).then(real).catch(fail); }; });
    var cx = document.getElementById("rcx"); if (cx) cx.onclick = function () { redit = null; drawReal(rows); };
    document.getElementById("rf").onsubmit = function (ev) {
      ev.preventDefault(); var f = ev.target, err = document.getElementById("rferr"), btn = f.querySelector("button[type=submit]"); err.textContent = ""; btn.disabled = true;
      var file = f.img.files[0];
      (file ? S.uploadImage("gallery", file) : Promise.resolve(e.image_url || "")).then(function (url) {
        var row = { cat: f.cat.value, titre: f.titre.value.trim(), vehicule: f.vehicule.value.trim(), prestation: f.prestation.value.trim(), matieres: f.matieres.value.trim(), couleurs: f.couleurs.value.trim(), temps: f.temps.value.trim(), image_url: url, published: f.published.checked };
        var h = { "Content-Type": "application/json", Prefer: "return=minimal" };
        return e.id ? S.a("/rest/v1/gallery?id=eq." + e.id, { method: "PATCH", headers: h, body: JSON.stringify(row) }) : S.a("/rest/v1/gallery", { method: "POST", headers: h, body: JSON.stringify(row) });
      }).then(function () { redit = null; real(); }).catch(function (x) { btn.disabled = false; err.textContent = "Échec de l’enregistrement : " + (x && x.message || x); });
    };
  }

  /* ---------- Planning : jours fermés ---------- */
  function planning() {
    shell('<p class="empty">Chargement…</p>');
    S.a("/rest/v1/closed_days?select=*&order=day.asc").then(function (rows) {
      var today = new Date().toISOString().slice(0, 10);
      document.getElementById("pane").innerHTML = '<form class="form" id="pf" style="margin-bottom:22px;max-width:520px"><h3 style="margin-bottom:6px">Fermer un jour</h3><p class="meta" style="color:var(--mut);font-size:.85rem;margin-bottom:14px">Les jours fermés ne sont plus proposés aux clients dans le calendrier de rendez-vous (les dimanches sont déjà fermés).</p>' +
        '<div class="grid2"><div class="field"><label>Jour</label><input type="date" name="day" min="' + today + '" required></div><div class="field"><label>Motif (facultatif)</label><input name="reason" maxlength="80" placeholder="Congés, complet…"></div></div>' +
        '<button class="btn btn-primary" type="submit">Fermer ce jour</button><p class="err" id="pferr"></p></form>' +
        (rows.length ? rows.map(function (r) { return '<div class="stk" style="grid-template-columns:1fr auto"><div><b>' + new Date(r.day + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + '</b><div class="meta" style="color:var(--mut);font-size:.85rem">' + esc(r.reason) + '</div></div><button class="sm danger" data-pd="' + esc(r.day) + '">Rouvrir</button></div>'; }).join("") : '<p class="empty">Aucun jour fermé.</p>');
      [].forEach.call(document.querySelectorAll("[data-pd]"), function (b) { b.onclick = function () { S.a("/rest/v1/closed_days?day=eq." + b.dataset.pd, { method: "DELETE" }).then(planning).catch(fail); }; });
      document.getElementById("pf").onsubmit = function (ev) {
        ev.preventDefault(); var f = ev.target;
        S.a("/rest/v1/closed_days", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ day: f.day.value, reason: f.reason.value.trim() }) })
          .then(planning).catch(function (x) { document.getElementById("pferr").textContent = "Échec : " + (x && x.message || x); });
      };
    }).catch(fail);
  }

  function main() { if (!window.ADMIN_OPEN && !S.session()) return loginView(); ({ stock: stock, real: real, planning: planning }[tab] || demandes)(); }
  main();
})();
