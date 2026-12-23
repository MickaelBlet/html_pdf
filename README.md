# html_pdf

Page web locale pour modifier un PDF : rotation, fusion avec d'autres PDF ou des images, conversion d'images en PDF.

## Utilisation

Ouvrir `index.html` dans un navigateur récent (double-clic). Il n'y a ni installation, ni serveur, ni connexion : les fichiers restent sur l'ordinateur.

- **Ajouter** : bouton ou glisser-déposer, plusieurs fichiers à la fois. Déposer entre deux pages insère à cet endroit.
- **Pivoter** : par page, pour la sélection, ou pour tout le document sans sélection.
- **Réordonner** : glisser les pages, ou boutons ← →.
- **Placer l'image** : portrait ou paysage, format (A4, A3, A5, Letter), marge, taille et position à la souris ou en millimètres.
- **Annuler** : bouton ou Ctrl+Z.

## Limites

- Les PDF protégés (mot de passe ou restrictions) sont refusés.
- Les signets et les champs de formulaire modifiables ne sont pas conservés à l'export.

## Bibliothèques incluses (`vendor/`)

- [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (MIT) : écriture du PDF
- [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache 2.0) : aperçu des pages
