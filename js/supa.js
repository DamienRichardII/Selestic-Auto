/* Selestic Auto — client Supabase minimal (REST, sans dépendance). La clé "publishable" est publique par conception ;
   la sécurité repose sur les règles RLS de supabase/schema.sql. */
(function () {
  var URL = "https://yvaenjhaxnpfdprscsyq.supabase.co";
  var KEY = "sb_publishable_CU7kAzVKjTxN0bLdvVVrDA_rWJy0u8n";
  var SKEY = "selestic-admin-session";

  function hdr(token, extra) {
    var h = { apikey: KEY };
    if (token) h.Authorization = "Bearer " + token;
    for (var k in extra || {}) h[k] = extra[k];
    return h;
  }
  function req(path, opt, token) {
    opt = opt || {}; opt.headers = hdr(token, opt.headers);
    return fetch(URL + path, opt).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { var e = new Error(t || r.status); e.status = r.status; throw e; });
      return r.status === 204 ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  }
  // Réduit une photo (max 1600 px, JPEG) pour rester sous la limite de 5 Mo ; renvoie un Blob.
  function shrink(file) {
    return new Promise(function (res) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return res(null);
      var img = new Image(), u = window.URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        window.URL.revokeObjectURL(u);
        c.toBlob(function (b) { res(b || (file.size <= 5e6 ? file : null)); }, "image/jpeg", .85);
      };
      img.onerror = function () { window.URL.revokeObjectURL(u); res(file.size <= 5e6 ? file : null); };
      img.src = u;
    });
  }
  function upload(bucket, blob, token) {
    var ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg", name = uid() + "." + ext;
    return fetch(URL + "/storage/v1/object/" + bucket + "/" + name, {
      method: "POST", headers: hdr(token, { "Content-Type": blob.type, "x-upsert": "false" }), body: blob
    }).then(function (r) {
      if (!r.ok) throw new Error("upload " + r.status);
      return URL + "/storage/v1/object/public/" + bucket + "/" + name;
    });
  }

  var S = {
    url: URL,
    /* ---- public ---- */
    insertRequest: function (row) {
      return req("/rest/v1/requests", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) });
    },
    uploadPhotos: function (files) {
      var list = Array.prototype.slice.call(files).slice(0, 6);
      return Promise.all(list.map(function (f) { return shrink(f).then(function (b) { return b ? upload("request-photos", b) : null; }); }))
        .then(function (u) { return u.filter(Boolean); });
    },
    getClosedDays: function () { return req("/rest/v1/closed_days?select=day&day=gte." + new Date().toISOString().slice(0, 10)); },
    getGallery: function () { return req("/rest/v1/gallery?select=*&order=sort.asc,id.desc"); },
    getStock: function () { return req("/rest/v1/stock?select=*&order=sort.asc,id.desc"); },

    /* ---- admin ---- */
    session: function () { try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch (e) { return null; } },
    _save: function (s) { try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) {} return s; },
    login: function (email, password) {
      return req("/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email, password: password }) })
        .then(function (d) { return S._save({ access: d.access_token, refresh: d.refresh_token, exp: Date.now() + d.expires_in * 1000 - 30000, email: email }); });
    },
    logout: function () { S._save(null); },
    token: function () {
      if (window.ADMIN_OPEN) return Promise.resolve(null); // mode temporaire sans connexion (voir supabase/temp-admin-ouvert.sql)
      var s = S.session(); if (!s) return Promise.reject(new Error("no session"));
      if (Date.now() < s.exp) return Promise.resolve(s.access);
      return req("/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh }) })
        .then(function (d) { return S._save({ access: d.access_token, refresh: d.refresh_token, exp: Date.now() + d.expires_in * 1000 - 30000, email: s.email }).access; })
        .catch(function (e) { S._save(null); throw e; });
    },
    a: function (path, opt) { return S.token().then(function (t) { return req(path, opt, t); }); },
    uploadImage: function (bucket, file) { return S.token().then(function (t) { return shrink(file).then(function (b) { if (!b) throw new Error("image invalide"); return upload(bucket, b, t); }); }); },
    uploadStock: function (file) { return S.uploadImage("stock", file); }
  };
  window.SUPA = S;
})();
