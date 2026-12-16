# Physique-chimie 4e, séquence 1 : intensité du courant électrique

Photos du cahier, prises le 16/12/2026 (contrôle le 17/12), dans
`data/_sources/physiquechimie/4e/` (ignorées par git) :

| Photo | Contenu |
|---|---|
| IMG_6418 | Cours : définition, I) mesure de l'intensité (grandeur, symbole, unité, tableau des multiples), biographie d'Ampère, branchement de l'ampèremètre, symbole, 4 schémas |
| IMG_6419 | Choix du calibre ; II) loi de l'intensité en série ; TP série, question 1 (I1, I2, I3) |
| IMG_6420 | TP série, questions 2 à 7 et fiche d'auto-évaluation du TP |
| IMG_6421 | III) TP dérivation (nœuds, branches, IG, IL, IM, conclusion) et fiche d'auto-évaluation du TP |
| IMG_6422 | IV) Comment protéger un circuit d'une surintensité ? Activité p. 129, puis la correction (« Cours ») |
| IMG_6423 | Fin de la correction de la surintensité ; **fiche d'auto-évaluation de la séquence** ; QCM p. 133, questions 1 à 8 |
| IMG_6424 | QCM questions 9 à 11 ; exercices 14, 17, 21, 25 (réponses de l'élève en bleu, corrections en vert) |

Exercices tirés de ces photos (le guide : la fiche d'auto-évaluation) :

- `data/physiquechimie/intensite_flashcards.json` : ce qu'il faut savoir réciter ;
- `data/physiquechimie/intensite_qcm.json` : QCM à 5 réponses, dont des questions avec un circuit ;
- `data/physiquechimie/intensite_schema.json` : un circuit à légender.

Les circuits sont dessinés par `circuits.py` (dans ce dossier) dans
`data/physiquechimie/circuits/` : jamais de photo du cahier sur le site.

## La fiche d'auto-évaluation de la séquence (IMG_6423)

Les quatre parties sont les thèmes des trois fichiers. A : notion acquise, B : à
retravailler, C : pas comprise (ce qu'a coché l'élève).

| Partie | Savoirs et savoir-faire | Coché |
|---|---|---|
| 1- Intensité du courant électrique | Définir l'intensité électrique | A |
| | Savoir la méthode de mesure d'une intensité à l'aide d'un multimètre | A |
| | Mesurer une intensité | A |
| 2- Circuit électrique en série | Connaître la définition d'un circuit en série | **B** |
| | Réaliser un circuit en série | A |
| | Établir la loi de l'intensité dans un circuit en série | A |
| 3- Circuit électrique en dérivation | Connaître la définition d'un circuit en dérivation | **B** |
| | Réaliser un circuit en dérivation | A |
| | Établir la loi de l'intensité dans un circuit en dérivation | **B** |
| 4- Surintensité | Définir une surintensité | **C** |
| | Relier les lois de l'électricité aux règles de sécurité électrique | **C** |
| | Connaître le rôle d'un coupe-circuit | A |

Décision : les parties 2, 3 et 4 ont plus de questions que la partie 1.

## Ce que dit le cahier (corrections seulement)

Ce qui est en rouge ou en vert est la correction. Le bleu est la réponse de l'élève,
parfois fausse : ne s'en servir que quand la correction la confirme.

### 1. Intensité du courant électrique (IMG_6418, IMG_6419)

- « L'intensité correspond à la quantité et la vitesse du courant électrique qui
  circule en un point donné du circuit en une seconde. »
- Grandeur physique : intensité. Symbole de la grandeur : I. Unité et symbole de
  l'unité : ampère (A).
- Tableau : multiples kA, hA, daA ; A ; sous-multiples dA, cA, mA.
- Biographie : André-Marie Ampère (1775-1836), savant et physicien français, père de
  l'électromagnétisme. Professeur de physique et de maths au Collège de France et à
  l'École polytechnique. En 1820 il découvre que 2 fils conducteurs traversés par un
  courant s'attirent ou se repoussent, créant la théorie de l'électrodynamique. Il
  invente le galvanomètre et son nom a été donné à une unité (fin de ligne coupée :
  « à une unité » est la lecture retenue).
- Appareil de mesure et branchement (fiche méthode p. 203) : « Pour mesurer
  l'intensité du courant dans un circuit on branche en série un multimètre en mode
  ampèremètre. Sa borne A doit être reliée à la borne positive du générateur et sa
  borne COM à la borne négative du générateur. »
- Symbole normalisé : un cercle avec A, borne A côté (+) du générateur, borne COM côté
  (−) du générateur.
- Choix du calibre : « Après avoir branché l'ampèremètre, on doit tout d'abord
  sélectionner le calibre le plus grand pour avoir une approximation de l'intensité.
  Puis en se basant sur la valeur affichée on choisit le calibre directement
  supérieur afin d'obtenir la valeur la plus précise. »

### 2. Circuit en série (IMG_6419, IMG_6420)

- Situation : une guirlande de Noël, lampes identiques. « Soit un circuit électrique
  comprenant un générateur, une lampe et un interrupteur formant une seule boucle. »
- Mesures : I1 = 0,17 A (entre la lampe et l'interrupteur), I2 = 0,16 A (entre la
  lampe et le générateur), I3 = 0,17 A (entre l'interrupteur et le générateur). En
  dessous, au crayon, une autre série : 0,16 A, 0,15 A, 0,14 A (non utilisée).
- Q2 : l'appareil s'appelle l'ampèremètre ; borne COM vers la borne négative, borne A
  vers la borne positive ; en série.
- Q4 : « Il faut le brancher sur le calibre 200 » (200 mA, pour 0,17 A).
- Q5 (correction en vert) : le calibre le plus élevé d'abord « pour avoir une
  approximation de l'intensité » (l'élève : sinon l'appareil ne pourra pas afficher
  de chiffre si l'intensité est plus haute).
- Q6 (vert) : « On peut considérer ces valeurs comme égales : I1 = I2 = I3. »
  (L'élève avait écrit « I2 est plus bas que les autres » : faux.)
- Q7, conclusion (rouge) : « Dans un circuit en série, l'intensité est la même en
  tout point. C'est la loi d'unicité des intensités dans un circuit en série. »
  (L'élève avait écrit « plus élevée quand il est directement attaché au générateur » :
  faux, c'est une erreur à proposer comme mauvaise réponse.)

### 3. Circuit en dérivation (IMG_6421)

- Situation : une multiprise branche plusieurs appareils en dérivation.
- Circuit du TP : une pile, une lampe dans une branche, un moteur dans l'autre.
- « La branche principale d'un circuit en dérivation comporte le générateur. Les
  autres branches du circuit sont appelées branches dérivées. Les points de jonctions
  entre ces différentes branches sont appelés nœuds. »
- Mesures : IG = 0,39 A, IL = 0,16 A, IM = 0,22 A (élève) ; en dessous 0,32 A,
  0,16 A, 0,17 A. Relation : IG = IL + IM.
- Conclusion (rouge) : « L'intensité du courant issue de la branche principale est
  égale à la somme des intensités parcourant les branches dérivées : c'est la loi
  d'additivité des intensités dans un circuit en dérivation. »

### 4. Surintensité (IMG_6422, IMG_6423)

- Activité p. 129 (réponses de l'élève, cohérentes avec la correction) : un fusible
  laisse passer le courant quand l'intensité est bonne ; si elle devient trop
  importante, il fond et ouvre le circuit. Un fusible de 1 A traversé par 2 A fond. La
  carte mère supporte au maximum 1 A. Un fusible de 2,5 A ne la protège pas.
- Correction (« Cours », rouge) : « Lorsque l'intensité devient trop importante on
  parle d'une surintensité. Pour protéger le circuit, on branche un coupe-circuit
  (fusible, disjoncteur). Le fusible fond et ouvre ainsi le circuit. » Symbole
  normalisé : un rectangle traversé par le fil, avec son calibre écrit au-dessus.
- Vert : « La valeur de l'intensité que peut résister le fusible de Saskia est de
  1 A. » Schéma : générateur, fusible 2,5 A, carte mère 1 A en série.
- Vert (IMG_6423) : « Un fusible de 2,5 A laissera passer le courant d'intensité
  inférieure ou égale à 2,5 A. Or la carte mère ne doit pas être traversée par une
  intensité supérieure ou égale à 1 A → un courant d'intensité comprise entre 1 et
  2,5 A ne va pas être arrêté par le fusible et va détériorer la carte mère. »

### QCM p. 133 (IMG_6423, IMG_6424)

1. Je mesure l'intensité d'un courant avec : un ampèremètre.
2. L'unité de l'intensité du courant est : l'ampère.
3. Le symbole de l'unité de l'intensité du courant est : A.
4. Un disjoncteur de 16 A ouvre le circuit à partir de : 16 000 mA.
5. Pour mesurer une intensité, on utilise les bornes : A et COM.
6. Dans un circuit en série, l'intensité du courant : est la même dans tout le circuit.
7. Dans un circuit en dérivation, l'intensité du courant : est plus grande dans la
   branche principale.
8. Pour mesurer l'intensité du courant qui traverse la lampe, la façon correcte de
   brancher l'ampèremètre est : → lampe → borne A → Ⓐ → borne COM (en série, le
   courant entre par A).
9. Si l'ampèremètre affiche une valeur négative, c'est parce que les bornes A et COM
   sont inversées.
10. Pile, L1 et L2 en dérivation, 0,5 A dans L1 : I pile > 0,5 A.
11. Si je choisis un calibre trop grand : la mesure du courant sera imprécise.

### Exercices (IMG_6424)

- Ex. 14 : 55,1 mA = 0,0551 A ; 18,82 mA = 0,01882 A.
  **Erreur du cahier** : « 55,1 mA = 0,0511 A ». La bonne valeur, 0,0551 A, est celle
  des exercices ; 0,0511 A est proposée comme mauvaise réponse.
- Ex. 17 : 1 A = 1000 mA ; 0,8 A = 800 mA ; 0,063 A = 63 mA ; 5000 mA = 5 A ;
  324 mA = 0,324 A ; 12 mA = 0,012 A.
- Ex. 21 (vert) : « D'après la loi d'unicité de l'intensité dans un circuit en
  série : IG = IL = IM = 437 mA » (l'élève : 0,437 A).
- Ex. 25 (vert) : « D'après la loi d'additivité des intensités dans un circuit en
  dérivation : IG = IL + IM = 110 mA + 0,32 A = 110 mA + 320 mA = 430 mA ou 0,43 A. »

## Hors cahier (formulations standard de 4e, signalées comme telles)

La fiche demande ces notions mais le cahier ne les écrit pas mot pour mot :

- Définition d'un circuit en série : « les dipôles sont branchés les uns à la suite
  des autres et forment une seule boucle » (le cahier dit seulement « formant une
  seule boucle »).
- Définition d'un circuit en dérivation : « il comporte plusieurs boucles ; les
  branches sont reliées entre elles par des nœuds » (le cahier ne définit que nœud,
  branche principale, branches dérivées).
- Sens conventionnel du courant : il sort par la borne + du générateur et revient par
  la borne − (le TP demande de l'indiquer sur les schémas).
- Relier les lois aux règles de sécurité : dans une multiprise, les appareils sont en
  dérivation ; par la loi d'additivité, l'intensité dans le fil de la multiprise est
  la somme des intensités des appareils ; trop d'appareils = surintensité, le fil
  chauffe (risque d'incendie) ; d'où : ne pas brancher trop d'appareils sur une
  multiprise, et protéger chaque circuit par un fusible ou un disjoncteur de calibre
  adapté. Un fusible doit avoir un calibre inférieur ou égal à l'intensité maximale
  que supporte l'appareil protégé (et supérieur à l'intensité normale de
  fonctionnement, sinon il fond tout de suite).

Les questions qui s'appuient sur ces points le disent dans leur explication
(« hors cahier »).
