// Edge Function : envoie un e-mail (Resend) à chaque nouvelle demande.
// Secrets requis : RESEND_API_KEY, WEBHOOK_SECRET, NOTIFY_TO, NOTIFY_FROM
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const KIND: Record<string, string> = { devis: "Demande de devis", rdv: "Demande de rendez-vous", simulateur: "Projet du simulateur" };

Deno.serve(async (req) => {
  if (req.headers.get("x-webhook-secret") !== Deno.env.get("WEBHOOK_SECRET")) {
    return new Response("unauthorized", { status: 401 });
  }
  const { record: r } = await req.json();
  if (!r) return new Response("no record", { status: 400 });

  const label = KIND[r.kind] ?? "Nouvelle demande";
  const photos: string[] = r.photos ?? [];
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:620px">
      <h2 style="color:#0f5c3f">${esc(label)} — Selestic Auto</h2>
      <p><b>${esc(r.nom)}</b><br>
         Tél : <a href="tel:${esc(r.tel)}">${esc(r.tel)}</a><br>
         E-mail : <a href="mailto:${esc(r.email)}">${esc(r.email)}</a></p>
      <pre style="white-space:pre-wrap;background:#f4f4f2;padding:14px;border-radius:8px;font-family:inherit">${esc(r.summary)}</pre>
      ${photos.length ? `<p><b>Photos :</b><br>${photos.map((u, i) => `<a href="${esc(u)}">Photo ${i + 1}</a>`).join(" · ")}</p>` : ""}
      <p style="color:#777;font-size:12px">Voir et traiter la demande dans l'espace admin du site (admin.html).</p>
    </div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("NOTIFY_FROM") ?? "Selestic Auto <onboarding@resend.dev>",
      to: (Deno.env.get("NOTIFY_TO") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      reply_to: r.email,
      subject: `${label} — ${r.nom}`,
      html,
    }),
  });
  return new Response(await res.text(), { status: res.ok ? 200 : 502 });
});
