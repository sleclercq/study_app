# SVT 4e : activité 3, « Les séismes »

Thème 1, chapitre 1. Photos du 14/11/2026, dans `4e/` (ignorées par git) :

| Photo | Contenu | Utilisé |
|---|---|---|
| IMG_6165 | l'énoncé : consigne, questions 1 à 6, matériel du TP, encadré « Vocabulaire » | contexte seulement |
| IMG_6166 | le cahier : en haut, **les réponses de l'élève** (fin du 1, puis 2, 3, 4, 6) ; en bas, « Correction de l'activité 3 », questions 1 et 2 | la correction seulement |
| IMG_6167 | suite de la correction : 3 (tableau), 4, 5, puis le BILAN | tout |
| IMG_6168 | le schéma « origine d'un séisme », légendé au stylo | `svt/seismes_schema.jpg`, légendes effacées |

Exercices : `svt/seismes_qcm.json` (49 questions) et `svt/seismes_schema.json`
(le schéma, 9 légendes à écrire).

## La correction, transcrite

**1)** Un séisme est un tremblement de sol provoqué par des ondes sismiques. Ces
ondes sont produites suite à la rupture de roches en profondeur.

**2)** Le sismographe permet d'enregistrer un séisme. La rotation du cylindre et son
mouvement avec le sol par rapport au stylo qui est fixe permet d'enregistrer les
mouvements du sol.

**3)**

| points communs | différences |
|---|---|
| séisme en 2 parties | temps d'arrivée des 2 séismes différents |
| même durée | amplitudes sont différentes |

**4)** Doc 1 : on voit que Roxanne habite plus près de l'épicentre que Hannah.
Doc 3 : on voit que l'amplitude du séisme est ⊕ forte chez Roxanne. On en déduit
que les ondes sont ⊖ fortes lorsqu'elles s'éloignent de l'épicentre.

**5)** La modélisation permet de confirmer l'hypothèse précédente : les ondes
sismiques s'atténuent lorsqu'elles s'éloignent de l'épicentre.

**BILAN.** Un séisme désigne un mouvement de terrain en surface provoqué par la
propagation d'ondes sismiques. La formation de ces ondes a lieu en profondeur au
niveau du foyer sismique. Elle est liée à la fracture brutale de roches sous
l'action de contraintes (extensives ou compressives). L'épicentre est le point en
surface le plus proche du foyer.

**Le schéma** (titre « Schéma de l'origine d'un séisme ») : bloc de roche A, faille,
bloc de roche B, épicentre, contraintes extensives, sens de déplacement des roches,
ondes sismiques, foyer.

## Décisions

- ⊕ et ⊖ lus « plus » et « moins ».
- « Roxane » comme dans l'énoncé (la correction écrit « Roxanne »).
- « stylo » gardé (on dit aussi stylet) : la réponse est celle du cahier.
- Pas de question 6 (bonus, la colline) : seul l'élève y a répondu, pas la correction.
- « Sismogramme » (l'enregistrement) vient de l'énoncé, question 3 : une seule
  question, pour ne pas le confondre avec le sismographe (l'appareil).
- L'encadré « Vocabulaire » de l'énoncé n'est pas interrogé.
- Schéma : les flèches rouges, le point rouge du foyer et les ondes bleues sont des
  coloriages de l'élève, gardés (ils font partie du dessin) ; seules les légendes
  sont effacées. « Faille » est écrit en gris, les autres au stylo bleu.

## Refaire le schéma vierge

`effacer_legendes_seismes.py` (dans ce dossier) efface l'encre bleue dans des
rectangles placés à la main autour de chaque légende, et « Faille » dans un
polygone le long de la faille, en gardant les points gris imprimés. Il demande
numpy et opencv (`pip install numpy opencv-python-headless` dans un venv) :

```bash
sips -s format png 4e/IMG_6168.heic --out /tmp/schema.png
python3 effacer_legendes_seismes.py /tmp/schema.png ../../svt/seismes_schema.jpg
```

Les positions des numéros (`x`, `y` dans `seismes_schema.json`) sont mesurées sur
l'image produite : à refaire si le recadrage change.
