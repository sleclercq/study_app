# Révisions

Petite application de révision pour les jumeaux (4e) et leur sœur (1re) : un joueur
par enfant, un score enregistré à chaque série de 20 questions, l'historique pour voir
la progression.

**Le site : https://sleclercq.github.io/study_app/** (fait pour le téléphone, marche
aussi sur ordinateur et tablette).

## Sur le téléphone

Ouvrir l'adresse ci-dessus, puis l'ajouter à l'écran d'accueil **avant de créer son
prénom** : elle s'ouvre alors comme une appli, et marche même sans réseau.

- iPhone (Safari) : bouton Partager, puis « Sur l'écran d'accueil ».
- Android (Chrome) : menu ⋮, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».

Les scores et la progression restent **sur l'appareil** : ils ne sont envoyés nulle
part, pas de compte. Pour changer de téléphone ou garder une copie : premier écran,
« Sauvegarde de la progression », Exporter puis Importer sur l'autre appareil.

## Publier une modification

`git push` sur `main`, rien d'autre. La GitHub Action [Site](.github/workflows/site.yml)
lance les tests, exécute le Python des QCM pour vérifier leurs réponses, vérifie les
fichiers d'exercices, construit le site et le publie
(environ une minute). Si quelque chose casse, rien n'est publié : la version en ligne
reste la précédente et GitHub envoie un mail.

Essayer avant de pousser :

```bash
python3 tools/build_site.py --serve
```

puis ouvrir http://localhost:8000. Les tests seuls :

```bash
npm ci
node --test tests/*.test.mjs
python3 tools/check_qcm.py
```

## Exercices

| Niveau | Exercice | Ce qu'on travaille |
|---|---|---|
| 4e | Allemand - Vocabulaire du carnet | le vocabulaire du cours, dans les deux sens, article obligatoire |
| 4e | Allemand - Rattrapage 6e et 5e | les 980 mots du manuel, en mode progressif (boîtes de Leitner) |
| 4e | Anglais - Verbes irréguliers de 4e | les verbes surlignés de la fiche |
| 4e | Histoire - Le cours | flashcards du cahier : la question, la réponse, « tu avais la bonne réponse ? » ; les cartes ratées reviennent à la série suivante |
| 4e | Histoire - Le cours : QCM | 78 questions à 5 réponses sur le chapitre 1, par partie : monarchies, puissances rivales, empires coloniaux, échanges mondiaux, traite et commerce triangulaire |
| 4e | Latin - Vocabulaire chthonien | l'encadré de la séquence 3 (Catabase), 20 mots dans les deux sens ; le nominatif suffit, l'énoncé complet est montré à la correction |
| 4e | Physique-chimie - L'intensité : flashcards | 30 cartes sur la séquence 1 : définitions, lois d'unicité et d'additivité, méthode de mesure, surintensité |
| 4e | Physique-chimie - L'intensité : QCM | 97 questions à 5 réponses par partie de la fiche d'auto-évaluation : mesure et conversions, série, dérivation, surintensité ; 29 sur un circuit dessiné (ampèremètre bien ou mal branché, nœuds, valeurs à trouver, fusible) |
| 4e | Physique-chimie - L'intensité : le circuit | un circuit en dérivation à légender : dipôles, nœud, branches, bornes A et COM |
| 4e | SVT - Les séismes : le schéma | le schéma de l'activité 3 sans ses légendes, des numéros à la place : l'enfant écrit les 9 légendes, 3 essais avec indices |
| 4e | SVT - Les séismes : QCM | 49 questions à 5 réponses sur la correction de l'activité 3 et le bilan : sismographe, sismogrammes, épicentre, foyer, schéma |
| 1re | NSI - Introduction à Python | QCM à 5 réponses, 309 questions par chapitre : cours, « que donne ce code », « quel code donne ce résultat » |
| 1re | Géographie - La métropolisation : définitions | 31 flashcards : le mot, on cherche la définition dans sa tête, puis la réponse du cahier |
| 1re | Géographie - La métropolisation : QCM | 183 questions à 5 réponses sur tout le chapitre : chiffres, classements, carte des mégapoles, exemples |
| 1re | SVT - La cellule vivante : flashcards | 45 cartes : la question, on cherche dans sa tête, puis la réponse du cours ; seulement les parties marquées au crayon |
| 1re | SVT - La cellule vivante : QCM | 146 questions à 5 réponses sur les mêmes parties : Hooke, Leeuwenhoek, Pasteur, microscopes, organites, membrane |
| 5e | Verbes latins | infinitif et présent de l'indicatif |
| 5e | Verbes anglais irréguliers | base verbale, prétérit, participe passé |
| 5e | Anglais - Phrases à trous | le verbe irrégulier dans la phrase |
| 5e | Français - Accord du participe passé | repérer le COD, accorder |
| 5e | Français - Conjugaison | dire, pouvoir, voir aux quatre modes |

Ajouter un exercice = déposer un fichier JSON dans `data/<matière>/` et pousser.
Un schéma à légender (`kind: "schema"`) a aussi son image à côté du JSON : voir
`data/svt/seismes_schema.json`. Une question de QCM peut avoir une image (`"image"`,
chemin relatif au JSON) montrée au-dessus des choix : voir les circuits de
`data/physiquechimie/intensite_qcm.json`.
Voir `CLAUDE.md`.

## Les quiz créés par les enfants

Sur https://e.lairning.com seulement (pas sur GitHub Pages), le menu propose « Nouveau
quiz à partir de photos » : jusqu'à 8 photos du cours, la classe (4e ou 1re), la matière,
le type (QCM, flashcards, vocabulaire), le chapitre et la partie. Claude écrit les
questions ; l'enfant ne vérifie que celles où Claude a un doute, puis publie. Le quiz
apparaît sur tous les appareils, peut recevoir d'autres parties et être supprimé.

- **Les photos ne sont pas gardées** : réduites sur l'appareil (sans date ni lieu),
  envoyées à l'API de Claude pour cette seule demande, jamais écrites par l'appli.
  Anthropic applique à ces demandes ses propres règles de conservation.
- Les questions sont dans une base Cloudflare D1, pas dans ce dépôt, qui est public.
- 10 créations par jour au plus (`DAILY_LIMIT` dans `worker/index.js`), en plus du
  plafond de dépense à régler dans la console Claude.

Le code : `worker/` (l'API), `web/create.js` (les écrans), `web/quizzes.js` (les règles
communes : matières, classes, limites).

Mise en place, une seule fois :

```bash
npm ci
npx wrangler login
npx wrangler d1 create revisions              # recopier database_id dans wrangler.jsonc
npx wrangler secret put ANTHROPIC_API_KEY     # après le premier déploiement
```

Le jeton `CLOUDFLARE_API_TOKEN` de GitHub doit aussi avoir le droit « D1 : Edit ».

Un appareil qui ne peut pas recevoir de certificat (téléphone d'entreprise) peut passer
par l'adresse IP de la maison. Tous les appareils du Wi-Fi ont alors accès, et il faut
recommencer si le fournisseur change l'adresse. Elle se met à deux endroits, jamais dans
ce dépôt :

- dans la règle WAF de la zone : `and not ip.src in {192.0.2.1 2001:db8:0:1::/64}` ;
- dans le secret `HOME_IPS` du Worker, au format `192.0.2.1, 2001:db8:0:1::/64` :
  `npx wrangler secret put HOME_IPS`.

Retrouver un quiz supprimé par erreur :

```bash
npx wrangler d1 execute DB --remote --command "SELECT slug, chapter, deleted_at FROM quizzes"
npx wrangler d1 execute DB --remote --command "UPDATE quizzes SET deleted_at = NULL WHERE slug = '...'"
```

Essayer en local, sans clé et sans payer, avec un faux Claude. Mettre dans `.dev.vars`
(ignoré par git) :

```
LOCAL_DEV=1
ANTHROPIC_API_KEY=faux
ANTHROPIC_BASE_URL=http://127.0.0.1:8788
```

puis, dans deux terminaux, et ouvrir http://localhost:8787 :

```bash
node tools/fake_claude.mjs
python3 tools/build_site.py && npx wrangler d1 migrations apply DB --local && npx wrangler dev
```

## L'appli Mac d'origine

La version Python + Tkinter + SQLite tourne toujours en local (`./run.sh`), avec son
propre historique (`study.db`), séparé de celui du site. Elle lit les mêmes fichiers
d'exercices.
