# FreeBuff Night Funkin'

Un jeu de rythme open source, jouable dans le navigateur, sans dépendance au runtime.
Tape les flèches en rythme contre Ruby (et son gros baffle) sur trois chansons originales.

Inspiré de l'esprit des jeux de rythme type *Friday Night Funkin'*. Projet fan original, non affilié à The Funkin' Crew.

Menu style FNF : fond rose avec croquis, logo graffiti « FREEBUFF FUNKIN' », liste verticale JOUER / CHANSONS / OPTIONS / CRÉDITS, icônes de personnages et pied de page version.

## Jouer

- En ligne : https://night-funkin-2qcmmh.freebuff.site
- En local :

```bash
npm install
npm run build
npm run dev
# puis ouvrir http://127.0.0.1:4173
```

## Commandes

| Action | Touches |
| --- | --- |
| Couloirs | Flèches ou `A` `S` `W` `D` (`Z` `Q` `S` `D` sur AZERTY) |
| Pause / reprendre | `Échap` |
| Mobile | Boutons tactiles en bas de l'écran |

## Langues

- Site en **anglais par défaut**.
- **Français** disponible dans **Options → Language** (boutons EN / FR), choix mémorisé.
- **Touches personnalisables** dans **Options → Controls** : clique une touche (Gauche, Bas, Haut, Droite) puis appuie sur la nouvelle touche (ex. D F J K). Défaut : flèches + A S W D. Bouton RESET pour revenir au défaut, choix mémorisé.

## Multijoueur (Community)

- Menu **COMMUNITY** : créer un salon (code à 4 caractères) ou rejoindre un salon avec un code.
- Salon en direct via **Freebuff Sites realtime** : liste des joueurs (présence), choix de la chanson par l'hôte, bouton **START VS**.
- Tous les joueurs du salon lancent la même chanson en même temps et voient le score des autres en direct (panneau **VS ROOM** en haut à droite), puis le classement **VS RESULTS** à la fin.
- Salons publics et anonymes (pas de compte), jusqu'à 32 joueurs par salon.
- Le ticket temps réel est délivré par le Worker (`POST /api/realtime/ticket`) uniquement pour la même origine, avec un code de salon validé et sans donnée sensible.

## Contenu

- **3 chansons** : Warm Up (112 BPM), Neon Rush (140 BPM), FreeBuff Frenzy (168 BPM)
- **Multijoueur VS** en salons avec de vrais joueurs (Community)
- **Anglais / Français** dans les Options
- Aperçu Discord soigné (balises Open Graph + image `og.jpg` 1200x630)
- Notes adverses automatiques, barre de vie, score, combo, précision, notes Sick / Good / Bad / Miss
- Rangs S, A, B, C, D (et F en cas de défaite)
- Meilleurs scores et pseudo sauvegardés en `localStorage`
- Vitesse des notes réglable (0.8x à 1.6x)
- Musique, voix et bruitages synthétisés en direct avec la Web Audio API (aucun fichier audio)
- Scène et personnages dessinés au canvas (aucune image externe)
- Contrôles tactiles sur mobile

## Sécurité (anti-XSS)

Le jeu est un site statique sans serveur d'application, sans cookie et sans requête externe.
Les protections appliquées :

- **Content-Security-Policy stricte** envoyée par le Worker : `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`.
  Aucun script ou style en ligne, aucune ressource tierce, aucune connexion réseau depuis le navigateur.
- **Aucun `innerHTML`, `eval`, `new Function`, `document.write` ni `javascript:`** dans le code client.
  Toutes les données affichées (pseudo, score, textes) passent par `textContent`.
- **Pseudo nettoyé** : suppression des caractères `<>"'`&\/` et des caractères de contrôle, longueur limitée à 16 caractères.
  Le pseudo n'est jamais interprété comme du HTML.
- **Worker à liste blanche** : seuls les fichiers du jeu sont servis (`/`, `index.html`, `style.css`, `game.js`, `favicon.svg`, `menu-bg.svg`, `og.jpg`, `manifest.webmanifest`).
  Le seul autre point d'entrée est `POST /api/realtime/ticket` : même origine obligatoire, JSON uniquement, corps limité à 1024 octets, code de salon `[A-Z0-9]{4}` validé, identifiant invité aléatoire, aucune donnée personnelle stockée.
- **Noms des autres joueurs traités comme non fiables** : nettoyés puis affichés uniquement via `textContent`/`createElement` (jamais de HTML).
  Les chemins avec `..`, `\`, octets nuls ou `//` sont refusés (403). Les pages d'erreur sont en texte brut sans donnée utilisateur.
- **En-têtes de durcissement** : `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy` (caméra, micro, géolocalisation, paiement, USB désactivés), `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Strict-Transport-Security`.
- **Build minifié** : sources dans `src/`, sortie minifiée dans `public/`, aucun source map publié.

Ces protections empêchent l'injection de code dans le site. Elles ne protègent pas le code lui-même contre la copie :
le projet est open source (licence MIT), donc toute personne peut le lire, le réutiliser ou le redistribuer. La licence MIT oblige à conserver le nom de l'auteur dans le code redistribué.

## Structure

```
freebuff-night-funkin/
├── src/                 sources lisibles
│   ├── index.html
│   ├── style.css
│   ├── game.js          moteur, rendu canvas, audio Web Audio
│   ├── game.js          moteur, rendu canvas, audio, i18n, multijoueur
│   ├── realtime.js      client temps réel (salons VS)
│   ├── favicon.svg
│   ├── menu-bg.svg      fond du menu (croquis rose)
│   ├── og.jpg           image d'aperçu Discord (1200x630)
│   └── manifest.webmanifest
├── freebuff-realtime/   fichiers temps réel générés par Freebuff Sites (référence locale)
├── public/              build minifié déployé (index.html, style.css, game.js, ...)
├── worker.js            Worker Cloudflare : fichiers autorisés + en-têtes de sécurité
├── freebuff-site.json   manifeste de déploiement Freebuff Sites
├── scripts/build.mjs    minification (esbuild pour JS, filtres pour CSS/HTML/SVG)
├── scripts/serve.mjs    serveur local avec les mêmes en-têtes
├── package.json
└── LICENSE              MIT
```

## Développement

```bash
npm run build   # minifie src/ vers public/
npm run dev     # serveur local sur 127.0.0.1:4173
```

Le Worker `worker.js` sert `public/` via le binding `ASSETS` et ajoute les en-têtes de sécurité.
Le manifeste `freebuff-site.json` décrit ce déploiement pour Freebuff Sites.

## Licence

MIT — voir [LICENSE](LICENSE). © 2026 CypherDev121.
