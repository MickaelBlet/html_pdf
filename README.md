# html_pdf

Page web locale pour modifier un PDF : rotation, fusion avec d'autres PDF ou des images, conversion d'images en PDF.

## Utilisation

Ouvrir `index.html` dans un navigateur récent (double-clic). Ce fichier contient tout (styles, scripts, bibliothèques) et peut être copié seul. Il n'y a ni installation, ni serveur, ni connexion : les fichiers restent sur l'ordinateur.

### Sur téléphone

- Android : copier `index.html` sur le téléphone et l'ouvrir avec Chrome ou Firefox.
- iPhone : l'aperçu de l'app Fichiers n'exécute pas la page. L'ouvrir dans Safari par une adresse web : `python3 -m http.server 8000` dans ce dossier sur un ordinateur du même Wi-Fi, puis `http://<adresse IP de l'ordinateur>:8000`. GitHub Pages convient aussi.

Dans tous les cas, les documents sont traités sur le téléphone et rien n'est envoyé.

### Fonctions

- **Ajouter** : bouton ou glisser-déposer, plusieurs fichiers à la fois. Déposer entre deux pages insère à cet endroit.
- **Pivoter** : par page, pour la sélection, ou pour tout le document sans sélection.
- **Réordonner** : glisser les pages, ou boutons ← →.
- **Redresser / recadrer** : angle au dixième de degré (±45°) pour une image ou une page PDF, avec grille de repère. « Remplir la page » supprime les coins blancs, « Ajuster à la page » garde tout le contenu.
- **Placer / redresser** (images) : portrait ou paysage, format (A4, A3, A5, Letter), marge, taille et position à la souris ou en millimètres.
- **Texte / signature / image** : pose des éléments sur n'importe quelle page. Texte (police, taille, couleur, gras), signature dessinée à la souris ou au doigt, image avec option « fond blanc transparent ». Chaque élément se déplace, se redimensionne et se tourne.
- **Annuler** : bouton ou Ctrl+Z.

## Limites

- Les PDF protégés (mot de passe ou restrictions) sont refusés.
- Les signets et les champs de formulaire modifiables ne sont pas conservés à l'export.
- La signature est une image posée sur la page, pas une signature électronique certifiée.
- Le texte déjà présent dans le PDF ne peut pas être modifié.

## Développement

Les sources sont dans `src/`. Après modification, lancer `python3 build.py` pour régénérer `index.html`.

## Bibliothèques incluses (`src/vendor/`)

- [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (MIT) : écriture du PDF
- [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache 2.0) : aperçu des pages
