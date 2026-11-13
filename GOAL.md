# Objectif : Resume builder — éditeur web local avec aperçu en direct et export PDF

## Contexte
Rédiger et mettre en page un CV est fastidieux dans un traitement de texte. On veut une application
web locale, sans compte ni serveur distant : l'utilisateur saisit le contenu de son CV par sections,
voit le rendu final pendant qu'il tape, et télécharge un PDF prêt à envoyer.

## Ce qu'il faut construire
- **Éditeur de sections** : formulaires pour
  - informations personnelles (nom, titre, email, téléphone, ville, liens) ;
  - résumé / accroche ;
  - expériences (poste, entreprise, lieu, dates début/fin ou « en cours », description à puces) ;
  - formations (diplôme, établissement, dates, mention) ;
  - compétences (liste de compétences, regroupables par catégorie) ;
  - langues (langue, niveau) ;
  - projets (nom, lien, description).
  Chaque entrée d'une section répétable peut être ajoutée, modifiée, supprimée et réordonnée.
- **Aperçu en direct** : le CV est rendu à côté de l'éditeur dans une mise en page A4 sobre et
  professionnelle, et se met à jour à chaque saisie sans rechargement. Une section vide n'apparaît pas.
- **Export PDF** : un bouton produit un PDF A4 fidèle à l'aperçu (même contenu, même mise en page,
  texte sélectionnable, pagination correcte si le CV dépasse une page).
- Le contenu saisi n'est pas perdu au rechargement de la page (persistance locale dans le navigateur).

## Contraintes
- Application web lancée en local (une commande documentée dans le README) ; aucun compte, aucune
  donnée envoyée à un service tiers.
- Stack libre : la phase architecture la choisit et la justifie.
- Les capteurs du projet sont exposés par un `Makefile` :
  - `make check` : lint, typage, tests unitaires et couverture, règles d'imports ;
  - `make check-final` : `make check` + tests de bout en bout (navigateur) couvrant les critères
    d'acceptation ci-dessous, dont la génération réelle d'un PDF.
- Interface en français, accessible au clavier, utilisable sur un écran de portable.

## Critères d'acceptation
- [ ] `make check` et `make check-final` passent sur la branche d'intégration.
- [ ] Le README indique comment installer et lancer l'application en local.
- [ ] On peut remplir toutes les sections listées, ajouter / supprimer / réordonner les entrées
      répétables, et chaque modification apparaît dans l'aperçu sans rechargement.
- [ ] Une section vide n'est pas affichée dans l'aperçu ni dans le PDF.
- [ ] Après rechargement de la page, le contenu saisi est intact.
- [ ] Le bouton d'export télécharge un PDF A4 dont le texte est sélectionnable et contient le
      contenu saisi (vérifié par un test e2e qui extrait le texte du PDF).
- [ ] Un CV de plus d'une page est paginé sans couper une ligne en deux.

## Hors périmètre
- Comptes utilisateurs, backend de stockage, synchronisation entre appareils.
- Plusieurs templates / thèmes au choix (un seul template soigné suffit).
- Import/export JSON, import d'un CV existant (PDF, LinkedIn…).
- Multilingue du contenu ou de l'interface.
- Suggestions de contenu par IA.
