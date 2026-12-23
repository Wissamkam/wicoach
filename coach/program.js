// Programme d'exemple : split Push / Pull / Legs / Upper / Lower et course le dimanche.
window.PROGRAM = (() => {
  // Ordre JS : 0 = dimanche
  const week = ['rest7', 'push', 'pull', 'legs', 'rest4', 'upper', 'lower'];
  const ex = (id, name, sets, reps, tip) => ({ id, name, sets, reps, tip: tip || '' });
  const sessions = {
    push: { name: 'Push', sub: 'Pectoraux, épaules, triceps', ex: [
      ex('diamond', 'Pompes diamant (échauffement)', 1, '12', 'Léger, jamais à l’échec.'),
      ex('pompes-larges', 'Pompes larges (échauffement)', 1, '12', 'Activation pectoraux et épaules.'),
      ex('dips', 'Dips', 2, '10, 8', 'Buste penché 20-30°. Commence à la machine assistée pour protéger tes épaules.'),
      ex('incline', 'Développé incliné', 4, '15, 15, 12, 12', 'Banc 30-45°. Léger les 2 premières semaines.'),
      ex('butterfly', 'Triceps à la poulie, barre droite', 4, '20, 15, 15, 12', 'Coudes collés au corps.'),
      ex('shoulder', 'Shoulder press', 3, '20, 15, 12', 'Omoplates serrées.'),
      ex('cable', 'Triceps à la poulie, un bras à la fois', 3, '15', 'Les répétitions sont par bras.'),
      ex('lat-raise', 'Élévations latérales', 4, '20, 15, 15, 12', 'Léger et lent. C’est ce qui élargit le V.'),
      ex('flys', 'Écartés à la machine, assis', 3, '12-15', 'Dos collé au dossier.') ] },
    pull: { name: 'Pull', sub: 'Dos, biceps, trapèzes', ex: [
      ex('pullup-wide', 'Tractions prise large (échauffement)', 2, '6, 5', 'Machine assistée si besoin.'),
      ex('pullup-close', 'Tractions supination (échauffement)', 2, '5, 4'),
      ex('lat-pull', 'Tirage vertical', 4, '20, 15, 15, 10', 'Prise large, vers la clavicule.'),
      ex('hammer', 'Curl marteau', 3, '20, 15, 12', 'Coudes fixes.'),
      ex('triangle', 'Rowing assis à la poulie, triangle', 3, '15', 'Buste droit, coudes près du corps.'),
      ex('ez', 'Curl assis au pupitre, barre EZ', 3, '15, 15, 12', 'Bras posés devant toi, ne décolle pas les coudes.'),
      ex('row-cable', 'Rowing machine assis, un bras à la fois', 3, '20, 15, 12', 'Poitrine contre l’appui. Les répétitions sont par bras.'),
      ex('kelso', 'Kelso shrugs', 3, '15', 'Rétraction des omoplates uniquement.'),
      ex('rear-delt', 'Oiseau (deltoïde postérieur)', 3, '20, 15, 12'),
      ex('pullover', 'Extensions lombaires au banc', 3, '20, 15, 12', 'Pieds bloqués. Monte jusqu’à l’alignement, pas plus haut.') ] },
    legs: { name: 'Legs', sub: 'Quadriceps, ischios, mollets, abdos', warn: 'En cas de douleur : arrête l’exercice et consulte un kiné.', ex: [
      ex('velo', 'Vélo (activation)', 1, '3 min'),
      ex('leg-ext', 'Leg extension', 4, '15, 12, 12, 10', 'Contraction en haut.'),
      ex('leg-curl', 'Leg curl assis (ischios)', 3, '20, 20, 15', ''),
      ex('squat', 'Squat barre ou goblet', 4, '15, 12, 12, 10', 'Stop si ça tire.'),
      ex('abs', 'Crunch machine', 3, '20, 15, 12', 'Lent et contrôlé.'),
      ex('calves', 'Mollets debout', 3, '20, 15, 15', 'Amplitude totale.'),
      ex('abduction', 'Abduction : écarter les jambes', 2, '25, 20', ''),
      ex('adduction', 'Adduction : resserrer les jambes', 2, '25, 20'),
      ex('planche', 'Planche', 2, '1 min, 45 s', 'Corps aligné, abdos et fessiers serrés.') ] },
    upper: { name: 'Upper', sub: 'Haut du corps complet', ex: [
      ex('upper-pompes', 'Pompes larges (échauffement)', 1, '15'),
      ex('upper-tractions', 'Tractions (échauffement)', 1, '7', 'Machine assistée si besoin.'),
      ex('incline-db', 'Développé incliné haltères', 4, '20, 15, 15, 10'),
      ex('pull-or-lat', 'Tractions ou tirage vertical', 4, '20, 15, 15, 10'),
      ex('shoulder-db', 'Shoulder press haltères', 3, '20, 15, 12'),
      ex('row-db', 'Rowing haltère unilatéral', 3, '20, 15, 12', 'Par côté.'),
      ex('lat-raise-u', 'Élévations latérales', 3, '20, 15, 12'),
      ex('curl', 'Curl barre ou EZ', 3, '20, 15, 12'),
      ex('upper-butterfly', 'Triceps à la poulie, barre droite', 3, '20, 15, 12', 'Coudes collés au corps.') ] },
    lower: { name: 'Lower', sub: 'Bas du corps', warn: 'En cas de gêne sur la presse ou les fentes : leg extension et leg curl à la place.', ex: [
      ex('velo-l', 'Vélo (activation)', 1, '3 min'),
      ex('press', 'Leg press pieds hauts', 4, '10-12', 'Charge légère au début.'),
      ex('leg-curl-s', 'Leg curl assis', 4, '12'),
      ex('fentes', 'Fentes haltères', 3, '10', 'Par jambe. Stop si douleur.'),
      ex('leg-ext-s', 'Leg extension tempo lent', 3, '15'),
      ex('abduction-l', 'Abduction de hanche', 3, '15'),
      ex('calves-s', 'Mollets assis', 4, '15-20'),
      ex('planche', 'Planche + roue abdos', 3, '30 s + 12') ] }
  };
  const MINE = {}; // noms personnalisés des exercices, par identifiant
  Object.values(sessions).forEach(x => x.ex.forEach(e => { e.mine = MINE[e.id] || ''; }));
  const types = {
    push: { label: 'Push', color: 'push', train: true, pompes: false },
    pull: { label: 'Pull', color: 'pull', train: true, pompes: true },
    legs: { label: 'Legs', color: 'legs', train: true, pompes: true },
    rest4: { label: 'Repos', color: 'rest', train: false, pompes: true },
    upper: { label: 'Upper', color: 'upper', train: true, pompes: false },
    lower: { label: 'Lower', color: 'lower', train: true, pompes: true },
    rest7: { label: 'Course', color: 'legs', train: false, pompes: true, run: true }
  };
  // Planning d'exemple, modifiable dans l'application.
  const lines = s => s.trim().split('\n').map(l => l.trim()).join('\n');
  const morning = pompes => lines(`
    07:00 | Réveil | Verre d’eau
    07:15 | ${pompes ? '50 pompes puis douche' : 'Douche'} |
    07:45 | Petit-déj + créatine 3 g | Omelette ou avoine + skyr
    09:00 | Travail | Bouteille d’eau sur le bureau
    10:45 | Collation | Amandes ou 1 fruit`);
  const day = lines(`
    12:30 | Déjeuner | Protéine + féculent + légumes
    13:00 | Marche 20 min |
    16:30 | Snack | Skyr ou fromage blanc
    18:00 | Shaker pré-séance | Whey + banane`);
  const night = s => lines(`
    19:00 | Séance ${s} |
    20:30 | Douche + dîner | Protéine + légumes
    23:00 | Sommeil | 7 h minimum`);
  const train = (s, p) => [morning(p), day, night(s)].join('\n');
  const rest = (matin, extra) => lines(`
    08:00 | Réveil + 50 pompes | Sans aller à l’échec
    08:30 | Petit-déj + créatine 3 g |
    ${matin}
    12:30 | Déjeuner | Repas complet
    16:30 | Snack | Skyr + fruit
    ${extra}
    20:00 | Dîner | Protéine + légumes
    23:00 | Sommeil |`);
  const schedule = {
    push: train('Push', false), pull: train('Pull', true), legs: train('Legs', true),
    upper: train('Upper', false), lower: train('Lower', true),
    rest4: rest('10:45 | Collation |', '17:30 | Étirements + marche 30-45 min | Psoas, planche, dead bug'),
    rest7: rest('10:30 | Course à pied | Allure facile : tu dois pouvoir parler', '17:30 | Étirements | Psoas, mollets')
  };
  const food = (label, kcal, p, c, f) => ({ label, kcal, p, c, f });
  // Valeurs approximatives, huile comprise quand il y en a.
  const quick = [
    food('Omelette 3 œufs + épinards + 2 pain complet + skyr 100 g', 520, 38, 34, 24),
    food('Avoine 50 g + kéfir + skyr + noix/amandes + chia', 510, 27, 47, 22),
    food('Collation : 10 g amandes + 1 fruit', 150, 3, 20, 6),
    food('Poulet 200 g + patate douce/pomme de terre 250 g + légumes + huile', 640, 68, 48, 18),
    food('Sardines 150 g + riz 75 g cru + maïs + tomates', 700, 46, 72, 24),
    food('Skyr 200 g + 1 fruit', 220, 22, 30, 0),
    food('Shaker whey 23 g + kéfir 300 ml + banane', 370, 33, 42, 7),
    food('Dîner : poulet/thon 180 g + haricots verts + mozza 100 g + huile', 610, 67, 12, 32),
    food('Skyr 300 g + cannelle (avant dodo)', 190, 32, 12, 0)
  ];
  const week7 = [
    ['Lundi (Push)', 'Poulet 200 g + patate douce + poivrons'],
    ['Mardi (Pull)', 'Sardines 150 g + riz + maïs + tomates'],
    ['Mercredi (Legs)', 'Cuisses de poulet + pommes de terre + épinards'],
    ['Jeudi (repos)', 'Maquereau 150 g + pommes de terre + légumes'],
    ['Vendredi (Upper)', 'Thon 150 g + riz + salade'],
    ['Samedi (Lower)', 'Poulet 200 g + pommes de terre + poivrons'],
    ['Dimanche (repos)', 'Sardines ou maquereau + patate douce + légumes']
  ];
  const alternatives = [
    ['Petit-déj', 'Omelette 3 œufs + épinards + pain complet + skyr', 'Avoine 50 g + kéfir + noix + chia + skyr', 'Fromage blanc + banane + chia + pain complet'],
    ['Collation', '10 g amandes + fruit', 'Skyr 100 g + cannelle', 'Noix + clémentine'],
    ['Déjeuner', 'Poulet + pommes de terre + haricots verts', 'Sardines ou maquereau + riz + maïs', 'Cuisses + patate douce + épinards'],
    ['Snack', 'Skyr + fruit', 'Fromage blanc + amandes', '1 œuf dur + fruit'],
    ['Shaker', 'Whey + lait + banane', 'Whey + kéfir + banane', 'Whey + eau + banane'],
    ['Dîner', 'Thon + haricots verts + mozza', 'Poulet + grosse salade', 'Sardines + légumes rôtis'],
    ['Avant dodo', 'Skyr 300 g + cannelle', 'Fromage blanc 250 g', 'Skyr 200 g + 10 g amandes']
  ];
  // Liste économique d'une semaine : [rayon, produit, prix estimé en magasin discount]
  const shopping = [
    ['Protéines', 'Cuisses de poulet 2 kg', 8], ['Protéines', 'Fromage blanc ou skyr 3 kg (grands pots)', 7],
    ['Protéines', 'Lait demi-écrémé 4 L', 4], ['Protéines', 'Thon 3 boîtes', 4], ['Protéines', 'Sardines 4 boîtes', 4], ['Protéines', 'Œufs x12', 3],
    ['Féculents', 'Pommes de terre 2,5 kg', 3], ['Féculents', 'Pain complet 2 paquets', 2.5], ['Féculents', 'Riz 1 kg', 1.8], ['Féculents', 'Flocons d’avoine 1 kg', 1.5], ['Féculents', 'Lentilles 500 g', 1.2],
    ['Légumes et fruits', 'Haricots verts surgelés 2 kg', 4], ['Légumes et fruits', 'Bananes 1,2 kg', 2.2], ['Légumes et fruits', 'Tomates en boîte x3', 2], ['Légumes et fruits', 'Épinards surgelés 1 kg', 1.8], ['Légumes et fruits', 'Oignons', 1],
    ['Fond de placard', 'Huile d’olive, moutarde, cannelle (part de la semaine)', 3]
  ];
  // Course du dimanche : [séance, durée totale approximative]. On avance d'un cran par sortie réalisée.
  const runs = [
    ['20 min de course sans arrêt', 30], ['22 min de course sans arrêt', 32], ['25 min de course sans arrêt', 35], ['28 min de course sans arrêt', 38], ['30 min de course sans arrêt', 40], ['32 min de course sans arrêt', 42], ['35 min de course sans arrêt', 45], ['38 min de course sans arrêt', 48], ['40 min de course sans arrêt', 50], ['45 min de course sans arrêt', 55], ['5 km sans t’arrêter, sans chercher le chrono', 45]
  ];
  // Idées par repas, y compris la vraie vie (boulangerie, snack). Valeurs approximatives.
  const list = rows => rows.map(r => food(...r));
  const ideas = {
    pdj: list([['Omelette 3 œufs + 2 pain complet', 420, 27, 28, 22], ['Skyr 200 g + 50 g avoine + banane', 420, 29, 66, 4], ['Shaker whey + lait + banane (pressé)', 320, 32, 40, 4], ['Croissant + café + skyr 150 g', 370, 20, 36, 15]]),
    collation: list([['Skyr 150 g', 100, 16, 6, 0], ['1 fruit + 10 g amandes', 150, 3, 20, 6], ['2 œufs durs', 150, 13, 1, 10], ['Barre protéinée', 220, 20, 20, 7]]),
    dej: list([['Poulet 200 g + riz + légumes', 650, 55, 70, 14], ['Salade Sodebo poulet + skyr 150 g', 560, 40, 48, 22], ['Sandwich thon ou poulet + skyr', 580, 42, 65, 15], ['Assiette kebab poulet, salade, peu de sauce', 800, 50, 60, 38], ['Tacos ou burger (les jours sans)', 1000, 40, 90, 50]]),
    snack: list([['Skyr 200 g + 1 fruit', 220, 22, 30, 0], ['Fromage blanc 200 g + amandes', 220, 18, 12, 11], ['Boîte de thon + 1 tranche de pain', 200, 28, 14, 3], ['Yaourt à boire protéiné', 180, 25, 15, 2]]),
    shaker: list([['Whey + kéfir + banane', 370, 33, 42, 7], ['Whey + eau + banane', 210, 25, 28, 1], ['Skyr 200 g + banane', 220, 22, 30, 0]]),
    diner: list([['Poulet 180 g + haricots verts + mozza', 560, 65, 12, 27], ['2 boîtes de thon + salade + huile', 420, 55, 8, 18], ['Omelette 3 œufs + épinards + mozza', 480, 36, 6, 34], ['Steak haché 5 % x2 + légumes', 400, 50, 10, 16], ['Repas en famille : une assiette normale', 750, 35, 80, 30]]),
    nuit: list([['Skyr 300 g + cannelle', 190, 32, 12, 0], ['Fromage blanc 250 g', 190, 20, 11, 8], ['Skyr 150 g + 10 g amandes', 160, 18, 8, 6]])
  };
  return { week, sessions, types, schedule, quick, ideas, runs, week7, alternatives, shopping };
})();
