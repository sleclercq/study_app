# Sources des exercices

Photos des cours, carnets de vocabulaire et pages de manuel dont sont tirés les
fichiers d'exercices de `data/`. Rien ici n'est lu par l'application : c'est la
matière première, gardée pour vérifier ou compléter une liste plus tard.

**Les images et PDF sont ignorés par git** (volume, pages de cahier des enfants,
pages de manuel sous droits). Ils n'existent que sur ce Mac : pensez-y avant de
changer d'ordinateur.

```
allemand/
    carnets_4e/2026-09-20/
        jumeau1/  IMG_5787..5790           chapitre sport, carnet du 1er jumeau
        jumeau2/  IMG_5791..5794           chapitre sport, carnet du 2e jumeau
    4e/IMG_6170..6171                   ajout du 14/11/2026 (un carnet) : fin des événements sportifs,
                                       thème « Im Wettkampf » = allemand/carnet_4e.json
    manuel_fantastisch_neu/
        1re_annee_6e/lexique_1..3.pdf      lexique allemand-français de 6e
        2e_annee_5e/lexique_1..3.pdf       lexique allemand-français de 5e
anglais/4e/fiche_verbes_irreguliers.png    fiche des jumeaux, surlignée : rose ou bleu = verbes_irreguliers_4e.json
anglais/5e/IMG_4443_verbes_irreguliers.HEIC
francais/5e/IMG_4445_cours_accord_participe_passe.HEIC
francais/5e/IMG_4446_exercice_accord_participe_passe.HEIC
latin/5e/IMG_4441_present_indicatif.HEIC
latin/4e/IMG_6142.heic                 fiche « Vocabulaire chthonien », séquence 3 (Catabase), séance 3 : l'encadré
                                       = latin/vocabulaire_chthonien_4e.json
nsi/1re/IMG_5980..5991                 polycopié « Introduction à Python », pages 3 à 14 = NSI/introduction_python.json
histoire/4e/IMG_5992                   cahier d'histoire, chapitre 1 (L'Europe et le monde au XVIIIe), la leçon = histoire/cours_4e.json
histoire/4e/IMG_5994                   cahier d'histoire, chapitre 1, les exercices 1 à 5
histoire/4e/IMG_6339, IMG_6340,        ajout du 09/12/2026 : II. B (contrôle des échanges), III (esclavage et
    « IMG_6340 2 »                     traite), paragraphe sur le commerce triangulaire, abolition de 1848
                                       = histoire/cours_4e.json et cours_4e_qcm.json
histoire/specs_chapitre1.md            II. B et III transcrits, les doutes du cahier et les décisions prises
geographie/1re/IMG_6079..6093          cahier de géographie, chapitre 2 (la métropolisation), sans IMG_6091
                                       = geographie/metropolisation.json et metropolisation_qcm.json
geographie/specs_metropolisation.md    la leçon transcrite, les doutes du cahier et les décisions prises
svt/1re/IMG_2532..2538                 cours de SVT, chapitre 3 (la cellule vivante), annoté au crayon
                                       = svt/cellule_vivante.json et cellule_vivante_qcm.json
svt/specs_cellule_vivante.md           le relevé des marques au crayon, page par page, et les décisions prises
svt/4e/IMG_6165..6168                  SVT 4e, activité 3 « Les séismes » : l'énoncé, le cahier (réponses de
                                       l'élève puis la correction), le schéma légendé
                                       = svt/seismes_qcm.json et seismes_schema.json (+ seismes_schema.jpg)
svt/specs_seismes.md                   la correction transcrite, les décisions, comment refaire le schéma vierge
svt/effacer_legendes_seismes.py        efface les légendes de IMG_6168 -> svt/seismes_schema.jpg
physiquechimie/4e/IMG_6418..6424     physique-chimie 4e, séquence 1 « Intensité du courant électrique » : cours,
                                       TP série et dérivation, surintensité, fiche d'auto-évaluation, QCM p. 133, exercices
                                       = physiquechimie/intensite_*.json
physiquechimie/specs_intensite.md      les corrections transcrites, l'erreur du cahier (ex. 14), le « hors cahier »
physiquechimie/circuits.py             dessine les circuits en SVG -> physiquechimie/circuits/ et intensite_schema.svg
```

Convention : un dossier par matière ; pour les carnets, un dossier daté par
transcription et un sous-dossier par carnet quand les deux sont photographiés.

## Ajouter une leçon d'allemand à partir du carnet

1. Photographier les pages, déposer les images dans un nouveau dossier daté sous
   `allemand/carnets_4e/`.
2. Demander à Claude Code : « transcris les photos de `data/_sources/allemand/carnets_4e/<dossier>`
   et ajoute-les à `data/allemand/carnet_4e.json` ». Claude convertit le HEIC lui-même,
   relit l'écriture, complète les articles der/die/das manquants, signale ce qu'il
   n'a pas su lire plutôt que d'inventer, et ce qui n'est que dans un des deux carnets.
3. Relancer l'appli : les mots nouveaux apparaissent, l'historique et les cases
   cochées sont conservés.

## Lexique du manuel (rattrapage)

Les PDF du manuel se transforment en exercice avec `tools/import_lexique_fantastisch.py`
(commande complète dans `CLAUDE.md`). Pour le lexique de 4e ou de 3e, même outil,
une option `--annee` de plus.
