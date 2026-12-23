# Wicoach

Application locale de suivi sportif et de nutrition, avec un coach IA.

- Programme de musculation et de course, avec démonstrations animées des exercices
- Journal des repas : calories et macronutriments, estimés à partir d'un texte ou d'une photo
- Lecture des tickets de caisse pour suivre le budget et le « placard »
- Suivi du poids, photos de progression et bilan du jour

![Écran « Aujourd'hui » de Wicoach](docs/aujourdhui.png)

![Écran « Séance » avec la démonstration d'un exercice](docs/seance.png)

*Captures avec des données d'exemple.*

## Technique

- Interface en JavaScript, HTML et CSS, sans framework
- Serveur local en Python (bibliothèque standard uniquement), données stockées en JSON sur la machine
- Analyses IA par la commande [`claude`](https://claude.com/claude-code)
- Développée avec l'aide de l'IA générative

## Lancer

```bash
cd coach
python3 serveur.py
```

Puis ouvrir http://127.0.0.1:8770. Les fonctions IA demandent Claude Code installé.
Photos d'exercices (facultatif, [free-exercise-db](https://github.com/yuhonas/free-exercise-db), domaine public) : `python3 outils/photos.py`.

Les valeurs de profil et le programme livrés ici sont des exemples.
