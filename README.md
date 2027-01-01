# Mes résolutions

Application web installable pour suivre les résolutions, les habitudes et les objectifs. Elle fonctionne sans compte et sans serveur : les données restent sur l'appareil, dans le navigateur.

Exporte une copie JSON dans **Réglages** avant de changer de téléphone, et de temps en temps. Safari peut effacer le stockage d'un site qui n'est pas ajouté à l'écran d'accueil.

## Mettre l'app sur GitHub Pages

Le dépôt est `https://github.com/LeGrandJacky/2027`. L'app publiée est à `https://legrandjacky.github.io/2027/`.

1. Pousse ces fichiers sur la branche `main` du dépôt `LeGrandJacky/2027`.
2. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
3. Le workflow **Déployer sur GitHub Pages** publie le site à chaque envoi sur `main`. Tu peux aussi le lancer à la main dans l'onglet **Actions**.
4. Ouvre `https://legrandjacky.github.io/2027/`.

Autre possibilité : **Settings → Pages → Deploy from a branch**, branche `main`, dossier `/ (root)`. Dans ce cas, le workflow n'est pas nécessaire.

Les chemins sont relatifs, donc l'app fonctionne dans le sous-dossier `https://legrandjacky.github.io/2027/`.

## Ajouter l'app à l'écran d'accueil de l'iPhone

1. Ouvre `https://legrandjacky.github.io/2027/` dans **Safari**.
2. Touche **Partager**.
3. Choisis **Sur l'écran d'accueil**, puis **Ajouter**.

Ouvre ensuite l'app depuis cette icône. Les données de Safari et celles de l'icône sont les mêmes tant que tu restes sur la même adresse.

## Sauvegarde

Dans **Réglages** :

- **Exporter une copie** télécharge un fichier JSON.
- **Importer une copie** remplace les données de cet appareil par ce fichier.

## Ouvrir l'app en local

Depuis ce dossier :

```bash
python3 -m http.server 4173
```

Puis ouvre `http://127.0.0.1:4173/`.
