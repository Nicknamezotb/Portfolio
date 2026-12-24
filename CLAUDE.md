# Portfolio Quentin Girard — notes de travail

Portfolio photo/vidéo de Quentin Girard (remplace quentingirard.myportfolio.com, Adobe Portfolio).
Quentin parle français, familier ; pas développeur : expliquer simplement, sans jargon.

## Où est quoi

| Élément | Emplacement |
|---|---|
| Code source | `C:\Users\qgir2\Desktop\Portfolio` (Windows 11) |
| Repo GitHub | https://github.com/Nicknamezotb/portfolio (public, branche `main`) |
| Site en ligne | https://quentingirard.fr/ (GitHub Pages) |
| Back-office | https://quentingirard.fr/admin |
| Contenu (textes, listes, réglages) | `src/data/content.json` (fichier unique) |
| Photos publiées | `public/media/<id>.webp` + `<id>-sm.webp` (vignette), dans repo |
| Vidéos | YouTube (chaîne @qg.production), seulement ID dans content.json. Reels Instagram aussi (`instagram` = code du reel, `cover` = couverture ajoutée dans l’admin, Instagram n’en fournit pas ; lecteur officiel dans la fenêtre de `lib/film.ts`) : Prestations et Projets perso seulement. Reel bloqué par Instagram : champ `file` = MP4 H.264 envoyé depuis l’admin dans `public/media` (50 Mo max), lu sur le site |
| Formulaire de contact | Formspree (`settings.formspreeId` = xaeqgewr, compte Quentin), repli mailto si vide. Adresse jamais en clair dans HTML : boutons « Copier mon e-mail » (`data-copy-email`, encodage dans `src/lib/email.ts`) |
| Logo | diaphragme 6 lames, tracé dans `src/lib/logo.ts` (LOGO_PATH) ; fichiers `public/logo.svg` (noir), `logo-blanc.svg`, `favicon.svg` (s'éclaircit en mode sombre). Raccourci téléphone : `icon-*.png` et `apple-touch-icon.png`, toujours noir sur blanc, déclarés dans `site.webmanifest` et `admin.webmanifest`. Généré par calcul, pas décalqué. **Logo complet (2026-12-08)** = diaphragme + « Quentin / Girard » sur 2 lignes (nom à 52/64), le rond fait pile la hauteur des 2 lignes (du haut des capitales au pied de la 2e ligne) : composant `Logo.astro` (menu, pied de page ; taille = font-size du parent ; repose sur la hauteur de capitale d'Inter 0,7275 em). Fichiers `public/logo-nom.svg` / `logo-nom-blanc.svg` (texte vectorisé, Inter 640) ; pistes de design sur le canevas Claude « Logo Quentin Girard — Q diaphragme » |
| Polices | auto-hébergées via @fontsource : **Archivo** (titres élargis + textes), **Inter 640** resserrée uniquement pour le nom et le logo (il n'aime pas son nom en serif). `settings.titleFont` : `sans` (défaut), `serif` (Instrument Serif) ou `bebas`, choisi dans Base.astro |

Domaine perso **quentingirard.fr** (OVH, payé jusqu'en oct. 2029) : DNS OVH = 4 A vers 185.199.108-111.153 + CNAME www → nicknamezotb.github.io. ; `public/CNAME` ; `site`/`base: '/'` dans astro.config.mjs. Ancienne adresse github.io redirige.

## Stack

- **Astro 7** (100 % statique), `base: '/'` → **tous liens internes passent par `url()`** de `src/lib/media.ts`.
- **Preact** (`@astrojs/preact`) uniquement pour back-office (`client:only`).
- Node 26 / npm 11 en local. npm 11 bloque scripts d'installation : après `npm i`, si esbuild ou sharp posent problème → `npm install-scripts approve esbuild sharp`.
- CI : `.github/workflows/deploy.yml` (**`node-version: 24` obligatoire**, Astro 7 refuse Node 20 ; actions figées par empreinte, `npm ci` : committer `package-lock.json` avec `package.json`).

## Commandes

```bash
npm run dev      # http://localhost:4321  (config preview : .claude/launch.json, nom "portfolio")
npm run build    # vérifier avant de pousser
```

- Admin en local **sans GitHub** : http://localhost:4321/admin?local (mode `LOCAL` dans `src/admin/github.ts`, dev seulement ; charge content.json local, ne peut pas publier).
- Déployer : `git push` sur `main` → GitHub Actions publie en ~1 min.
- Suivre déploiement : `"/c/Program Files/GitHub CLI/gh.exe" run list -R Nicknamezotb/portfolio -L 3` puis `gh run watch <id> --exit-status`.
- Committer avec `git -c user.name="Quentin Girard" -c user.email="qg.girard@gmail.com" commit ...` (pas d'identité git globale), avec ligne Co-Authored-By.

## Architecture du site (refonte du 2026-12-23)

Retour à l'ancien site : commit `a865531`. Maquette d'origine : https://claude.ai/artifact/Pe4SQrh8daf54tM3twu7z3 (privée).

```
src/
  data/content.json      tout le contenu
  lib/types.ts           type Content (partagé site + admin) — À METTRE À JOUR à chaque nouveau champ
  lib/media.ts           lecture du contenu : content, url(), typo(), rich(), ratio(), altOf(), services, trips(), personalFilms(), isPro()…
  lib/texts.ts           petites phrases des pages (défauts ; content.texts les remplace)
  lib/rows.ts            rangées des bandes : calculées à la construction, écrites en règles CSS par largeur d'écran (rien ne saute)
  lib/grid-layout.ts     tailles et rangées des galeries (5 sur ordinateur, 4 sur téléphone) ; fonction recopiée telle quelle dans la page (Grid.astro) → ne rien utiliser d'extérieur
  lib/grid.ts            zoom des galeries, modèle IsepLife (doigts, pavé tactile, Ctrl + molette ; aucun bouton) : pendant le geste, un seul canvas dessine l'écran
  lib/grid-morph.ts      calcul du passage entre deux tailles               lib/grid-bitmaps.ts + grid-worker.ts  photos décodées d'avance, hors de la page
  lib/viewer.ts   visionneuse (ressorts, gestes, clavier, molette)
  lib/opening.ts         ouverture de l'accueil (fondu des 4 séries, pause)     lib/opening-images.ts + pages/i/  ses photos en plusieurs largeurs
  lib/film.ts            vidéo YouTube en fenêtre sur le site                   lib/site.ts    menu, apparitions, bandes vivantes, chiffres
  lib/swipe-back.ts      téléphone : glisser vers la droite = page d’avant (sinon page parente), ferme aussi menu et vidéo ; pas sur l’accueil. Rangées qui défilent, champs et visionneuse gardent leur geste, 24 px du bord laissés au téléphone (styles/swipe-back.css)
  lib/page-under.ts      la page d’avant, visible dessous pendant ce geste : copie figée sans script gardée en quittant chaque page (sessionStorage, 8 au plus), posée dans un cadre isolé avec les seules photos de l’écran ; arrivée directe = page parente demandée au site. Appareils tactiles seulement. À l’arrivée, classes `vu` (rien ne rejoue), `net` et `wait` (la copie reste devant tant que la vraie page n’est pas prête), posées dès Base.astro. **Retour à l’endroit exact laissé** (`spot()`, le même calcul pour la copie et la vraie page) : la copie est décalée et non défilée (un cadre caché peut ignorer son défilement), la vraie page est tenue en place jusqu’au premier toucher, et une page rechargée retrouve sa taille de galerie et ses parties dépliées (`reshape()`)
                         Pièges : `@view-transition` reste dans Base.astro (lu trop tard dans site.css, la transition était parfois annulée) ; pas de fondu entre la copie et la page (éclair blanc). En test tactile simulé, un zoom à deux doigts fait perdre les gestes suivants : le tester en dernier
  lib/tone.ts            teinte moyenne d'une photo, logos blancs (sharp, à la construction)   lib/color.ts  texte noir/blanc selon le fond
  lib/share.ts + pages/og/  images de partage    pages/sitemap.xml.ts    public/robots.txt
  components/            Band (bande de couleur), Strip (rangée de photos qui s'ouvrent), Works (travaux d'une prestation), Links (vignettes vers des pages),
                         Pic (une photo entière), Grid (galerie), Film, Portrait, Numbers, Nav, Footer, Logo
  pages/                 index, perso, a-propos, contact (devis + étapes + FAQ), photo/[slug], projets/[slug], creations/[slug], mentions-legales, 404, admin
  styles/                site.css (variables, bandes, menu, pied), grid.css, viewer.css
```

- **Organisation** : prestations et travaux clients = la même chose. Accueil = ouverture plein écran → qui je suis + chiffres → logos clients → une bande de couleur par prestation avec ses travaux → projets perso. Avis clients : petite citation dans la bande de leur prestation (`reviews[].service` = id), sans prestation sous « qui je suis » ; jamais de bloc à part (2026-12-24). Une bande montre 2 rangées au plus (6 travaux, au moins une vidéo parmi eux), le reste se déplie avec « Tout voir (n) » (`Works.astro`). `/perso` = une bande par voyage, films, campagnes étudiantes. Pages Photo, Vidéo, Services, Créations supprimées (redirigées dans `astro.config.mjs`).
- **Qui va où** : `service` (id de la prestation) sur galerie, vidéo ou projet = montré dans cette bande de l'accueil ; `pro: false` = sur /perso. `services.items[].id` ne change jamais (adresse `/#interviews`).
- **Couleurs** : `--pap`, `--ink`, `--blue` viennent de `settings.theme` ; chaque bande a sa couleur (`--c`) et son texte noir ou blanc calculé (`--i`). Le menu prend la couleur de la bande survolée (`data-nav`). Bleu = devis uniquement.
- **Règles de Quentin, à ne pas casser** : photos jamais coupées (sauf ouverture de l'accueil), titre et images visibles sur le même écran, toute la largeur de l'ordinateur avec de petits éléments, pas de boutons de taille, pas de photos éparpillées, pas de carrousel vertical, pas de flou ni voile blanc, survol = mini zoom de la photo dans son cadre fixe, sans voile sur les autres (2026-12-24), pas de diaphragme à chaque page, texte court sur téléphone.
- **Animations** : légères, coupées si `prefers-reduced-motion`. Arrivées au défilement rangée par rangée (`initArrivals` dans site.ts, courbe `--soft`) ; ne pas animer `clip-path` vers `none`, le navigateur saute l’étape. Sans JavaScript, tout reste visible (classe `.js` posée dans Base.astro).
- **Poids** : sur téléphone, bandes et galeries prennent la vignette (720 px) ; la grande photo se charge à l'ouverture (`Pic.astro`).
- **Ton** : le site vouvoie le visiteur ; l'admin tutoie Quentin. Prestation sans exemple = bande seule, jamais de photo sans rapport.
- **Clients** : `clients[] = {name, url, logo, mono}` ; logos en couleurs, `mono` = affiché en noir pour un logo blanc (Badaboum).
- **Téléphone** : tester à 390 px (et 320) ; champs à 16 px (sinon zoom iPhone), grilles en `minmax(0,1fr)`.
- **Zoom des galeries (2026-12-24)** : chaque case suit les doigts jusqu'à sa place dans la taille voisine, la rangée du haut de l'écran y reste, le titre et le menu ne bougent jamais. Ne pas revenir à un « scale » de toute la grille ni aux View Transitions (elles rechargeaient toute la page, rejeté par Quentin). Guide complet : `Desktop\\IsepLife V2\\PORTFOLIO_ZOOM.md`.
- **Texte enrichi** : `rich()` transforme `**mot**` en gras (HTML échappé).
- 2e `astro dev` refusé si une autre session en fait tourner un : config `portfolio-build` (astro preview de `dist`, port 4330).

## Référencement (2026-12-24)

- **Règle de Quentin** : le référencement ne change rien à l'écran, et pas de nouvelles pages (pages par prestation refusées).
- `src/lib/seo.ts` : fiches schema.org (Quentin, entreprise, site sur toutes les pages ; galeries, vidéos, FAQ, fil d'Ariane selon la page), `clip()` pour les descriptions. Seulement des faits du site, jamais d'avis inventé, de texte caché ni de consigne aux IA.
- `url()` ajoute « / » à la fin des pages : c'est la vraie adresse sur GitHub Pages. Canonique et plan du site identiques, sinon Google passe par une redirection.
- Base.astro : `seo` = titre complet pour Google. `llms.txt` et `sitemap.xml` (avec photos) produits depuis content.json.
- `src/data/videos.json` : date et durée de chaque vidéo YouTube, à compléter pour une nouvelle vidéo (sinon elle n'est pas déclarée à Google, sans erreur).
- IndexNow (Bing et compatibles) prévenu à la fin de `deploy.yml` ; clé dans `public/<clé>.txt`, à ne pas supprimer. Google n'utilise pas IndexNow : Search Console.
- `public/googledf905016e17de52d.html` : preuve de propriété pour Google Search Console (compte de Quentin), à ne jamais supprimer.

## Sécurité (2026-12-24)

- `src/lib/csp.mjs` pose à la construction une barrière (CSP) sur chaque page : seules les adresses listées se chargent. **Nouveau service extérieur (lecteur, images, envoi) = l'ajouter là**, sinon il est bloqué en ligne alors qu'il marche avec `npm run dev`. Pas de `onclick="…"` dans le HTML : bloqué aussi.
- Site et admin partagent la même adresse, donc la connexion : la barrière doit rester sur toutes les pages.
- Dépôt public : aucun secret, aucune donnée privée dans les fichiers.

## Back-office (`src/admin/`)

Pas de serveur : admin lit/écrit repo via API GitHub, depuis navigateur.

- **Auth** : « Se connecter avec GitHub » (`auth.ts` : app GitHub, PKCE, jeton 8 h renouvelé) par le relais Cloudflare `worker/github-auth.js`, qui garde le secret et n'accepte que le compte propriétaire ; code du relais à recopier à la main dans Cloudflare. Une connexion GitHub réussie efface l'ancien jeton collé. En secours : jeton GitHub *fine-grained* de Quentin (repo `portfolio`, Contents RW + Actions R). `verify()` exige `login === Nicknamezotb` et `permissions.push`. Jeton en localStorage/sessionStorage (`qg-admin-token`). Ne jamais saisir de jeton réel à sa place : lui le crée et le colle.
- **Publication** (`publish()` dans github.ts) : **un seul commit** via API Git Data (blobs → tree → commit → PATCH ref) avec content.json + photos ajoutées + suppressions. Refus si sha de content.json changé depuis chargement (conflit).
- **Photos** : `images.ts` compresse dans navigateur (OffscreenCanvas → WebP, 2000 px q0.82 + vignette 720 px q0.75, métadonnées/GPS supprimées). Fichiers en attente dans `store.pending` jusqu'à publication. Suppressions/ajouts **calculés à la publication** en comparant `photoPaths(original)` et `photoPaths(contenu)` : rien à gérer à chaque action.
- **Bibliothèque** : chaque champ photo a « Choisir parmi les photos du site » (`PhotoPicker` dans photos.tsx, `photoLibrary()` dans model.ts).
- **Recadrage** non destructif (`Cropper` dans photos.tsx) : seulement pour l'ouverture de l'accueil (`photo.crop = { x, y, zoom }`).
- Aperçu photos déjà publiées dans admin : raw.githubusercontent.com (pas site déployé, qui peut être en retard).
- **Vignettes admin** : photos entières, comme sur le site.
- **Envoi** : photos 4 à la fois, nouvel essai auto (5xx, réseau), photos déjà envoyées gardées en mémoire (`sent` dans github.ts). On peut modifier pendant l'envoi : « Publier ensuite » enchaîne un 2e envoi. La publication attend les compressions en cours (`whenIdle` dans store.ts). Panneau de suivi : `dock.tsx`. En mode `?local`, l'envoi est simulé.
- Photos ajoutées arrivent une à une (3 compressions en parallèle), avec emplacements animés ; pastille « Non publiée » tant qu'elles ne sont pas sur GitHub.
- Après publication : interroger `actions/runs?head_sha=` toutes les 5 s pour afficher « En ligne ✓ ».
- **Fichiers** : `Admin.tsx` (session, menu, recherche Ctrl+K, annuler Ctrl+Z, liste des modifications, publication), `desk.tsx` (bureau), `panels.tsx` (Prestations, Projets perso, Accueil, Clients, À propos, Devis, Réglages, Descriptions), `editors.tsx` (page d'une galerie, d'un projet, d'une campagne ; fiche vidéo), `photos.tsx` (grille à glisser, sélection, bande, bibliothèque, cadrage), `model.ts` (logique pure : normalize, validate, changes, issues…), `ui.tsx` (champs), `store.ts` (contexte, photos en attente), `admin.css`.
- **Adresses** : `/admin#prestations`, `#galerie/<n>`, `#projet/<n>`, `#campagne/<n>`…

### Ajouter un champ configurable (procédure)
1. Ajouter champ dans `src/lib/types.ts`.
2. L'ajouter dans `src/data/content.json` avec valeur par défaut.
3. Ajouter **défaut de secours** dans `normalize()` (`src/admin/model.ts`), et avec `??` côté pages.
4. L'éditer dans bonne rubrique (`panels.tsx` ou `editors.tsx`) ; si une photo est dedans, l'ajouter à `eachPhoto()` (model.ts), sinon elle serait supprimée à la publication.
5. Le nommer dans `changes()` (model.ts) pour qu'il apparaisse dans la liste des modifications.
6. L'utiliser dans pages. Puis `npm run build`, tester `/admin?local`, pousser.

⚠️ Quentin peut publier depuis admin à tout moment : **faire `git pull` avant de modifier content.json en local**, sinon conflit.

## Pièges de l'environnement

- **Plusieurs sessions Claude (forks) peuvent travailler en même temps sur ce dossier** : toujours `git pull --rebase --autostash` avant de modifier, committer seulement ses fichiers (`git add <fichiers>`), prévenir Quentin si modifications inconnues.
- Déploiements GitHub Pages parfois en échec côté GitHub (502, timeout, « cancelled » si deux pushs se suivent) : relancer avec `gh workflow run deploy.yml`.
- Panneau navigateur caché met requestAnimationFrame en pause : pour tester animations, remplacer `window.requestAnimationFrame` par setTimeout dans page. Pour la fluidité et les gestes à deux doigts : Chrome en arrière-plan (`--headless=new`) piloté par son port de débogage (`Input.dispatchTouchEvent`), depuis Node.

- Bash = Git Bash sous Windows. **Python pas installé** (utiliser `node -e` pour scripts).
- Heredocs bash avec beaucoup de backticks/apostrophes ont cassé une fois → préférer outil Write pour fichiers.
- `gh` pas dans PATH : `"/c/Program Files/GitHub CLI/gh.exe"`. Plusieurs comptes connectés : le compte actif peut être QuentinGIRARD, sans droit d'écriture ici (push refusé, 403). Pousser avec le compte du site, sans changer le compte actif : `GH_TOKEN="$("/c/Program Files/GitHub CLI/gh.exe" auth token --user Nicknamezotb)" git push origin main`.
- Outil `run_in_terminal` échoue (intégration terminal desktop cassée) → demander à Quentin de lancer lui-même commandes interactives.
- Avertissements « LF will be replaced by CRLF » au commit : sans conséquence.
- Relancer serveur de dev après modification de `astro.config.mjs`.

## Contenu et décisions

- Galeries pro : Conférence Marco Landi, Festival Viva Learn, Concert IsepBand, Soirées Afterworks, AcidLactic, Les p'tits Rêveurs, DJ Julo ; perso : Pérou, Thaïlande, Italie, Paris. 3 campagnes étudiantes (BAIANA, NEVERA, EXALTE). 1 projet (Machu Picchu).
- 2026-11-26, virage « pro » (Quentin auto-entrepreneur, voulait moins « vlogueur ») : vouvoiement, devis, services, clients, mentions légales. Offres : séminaires et événements d'entreprise, reportage photo, interviews, captation, aftermovies, plans commerciaux ; **pas de graphisme** ; **mariage retiré le 2026-12-08** (à remettre via l’admin quand il aura un mariage dans son portfolio). Tarifs « sur devis », déplacements compris, partout en France. Clients : ISEP, Lenovo, Cercle InterL, Maria Schools, SeeHaptic, CityMood (ancien logo bleu, bulle + immeubles, récupéré sur web.archive.org), Badaboum. Interviews IsepLive = pro. Pas encore d'avis clients (il en demandera).
- Photos importées de l'ancien site Adobe le 2026-10-20 (≈520, IDs `a-<uuid>` dans public/media, ~189 Mo). Photo d'accueil = photo du Pérou par défaut.
- BAIANA : année « 2025-2026 » (confirmé par Quentin).
- Quentin ne veut **pas** de collaborateur (Martin) : projet perso, repo réservé à lui.
- Préférences Quentin : pas de grands vides, pas de traits/séparateurs « archaïques », pas d'éléments décoratifs inutiles, pas de jaune ; rendu moderne, « carré », sobre et pro ; il adore les bandes de couleur ; thème clair ; tout modifiable depuis admin ; seul administrateur.
- Bouton Publier de l'admin testé et fonctionnel par Quentin (2026-10).