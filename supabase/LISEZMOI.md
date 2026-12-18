# Mise en route Supabase — Selestic Auto

1. **SQL** : Supabase > SQL Editor > coller `schema.sql` (sans l'étape 4 pour l'instant) > Run.
2. **Compte admin** : Authentication > Users > Add user (e-mail + mot de passe, cocher "Auto confirm").
   Puis Authentication > Sign In / Providers > désactiver "Allow new users to sign up".
3. **E-mails (Resend)** : créer une clé API sur resend.com, puis, avec la CLI Supabase :
   ```
   supabase link --project-ref yvaenjhaxnpfdprscsyq
   supabase secrets set RESEND_API_KEY=re_xxx WEBHOOK_SECRET=<un-mot-de-passe-long> NOTIFY_TO=leonbouquet1112@gmail.com NOTIFY_FROM="Selestic Auto <onboarding@resend.dev>"
   supabase functions deploy notify-request --no-verify-jwt
   ```
   Puis exécuter l'étape 4 de `schema.sql` en remplaçant `<MOT_DE_PASSE_WEBHOOK>` par la même valeur.
   Note : l'expéditeur `onboarding@resend.dev` n'envoie qu'à l'adresse du compte Resend. Pour une adresse
   `contact@selesticauto.fr`, vérifier le domaine dans Resend puis changer NOTIFY_FROM.
4. Site : l'URL et la clé publique sont dans `js/supa.js`. Admin : `/admin.html`.
