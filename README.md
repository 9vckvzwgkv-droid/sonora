# Sonora — Studio musical

Application web musicale installable, conçue pour jouer, composer et conserver les projets sur l’appareil.

## Identité de l’interface

- **Studio :** base anthracite `#0F1115`, panneaux `#14171D`, accent cuivre `#F39A62`. Les contrôles et les surfaces de création gardent une hiérarchie sobre, avec des retours lumineux discrets.
- **Salon arcade :** base `#0D0E14`, violet `#BD91FF`, cyan `#69E5E0` et rose `#FF83B7`. Le décor, les pochettes, les filtres et la zone de jeu partagent les mêmes lueurs et mouvements; le réglage de réduction des animations du système reste respecté.
- **Navigation :** les onglets Studio et Salon arcade restent accessibles depuis la barre supérieure. En arcade, les commandes d’export et de sauvegarde du studio se masquent pour laisser place au jeu. Le bouton **Mode concentré** remplit l’écran de la partie et la touche **Échap** permet d’en sortir.

## Démarrer sur Mac

Ne double-clique pas directement sur `index.html` : Safari bloque alors le chargement du moteur JavaScript du studio. Double-clique sur **Ouvrir Sonora.command**. Le lanceur démarre un serveur local privé à cet appareil, puis ouvre Sonora dans Safari. Garde la fenêtre Terminal ouverte pendant la session; ferme-la avec `Ctrl+C` pour arrêter le serveur.

Le lanceur utilise Python 3, déjà disponible sur beaucoup de Mac. Il ouvre Sonora à l’adresse stable `http://127.0.0.1:8765/` afin que son installation et ses données restent au même endroit. Si macOS indique qu'il ne peut pas ouvrir le fichier, fais un clic droit sur **Ouvrir Sonora.command**, puis choisis **Ouvrir**. Aucun compte n'est nécessaire. Safari demande un premier clic sur **Activer le studio** avant d'autoriser l'audio.

## Installer Sonora comme une app

Sonora fournit un manifeste, une icône d’application et un service hors ligne. Sur Mac, lance **Ouvrir Sonora.command** puis, dans Safari sous macOS Sonoma 14 ou ultérieur, choisis **Partager → Ajouter au Dock**. Dans Chrome ou Edge, utilise **Installer Sonora** dans le menu du navigateur. Le menu Sonora donne aussi les étapes adaptées à l’appareil. Sur Mac, l’app web Safari dispose de son propre stockage; les projets présents dans Safari classique ne sont pas transférés automatiquement, donc installe Sonora avant de commencer une nouvelle bibliothèque ou exporte tes projets à conserver.

Sur iPhone ou iPad, une installation web complète exige une adresse **HTTPS** : ouvre Sonora dans Safari, touche **Partager → Sur l’écran d’accueil**, active **Ouvrir comme app web** si l’option apparaît, puis touche **Ajouter**. Le serveur local du Mac est pratique pour essayer Sonora sur le même Wi‑Fi, mais son adresse HTTP ne fournit pas le mode hors ligne installable sur iPhone/iPad. Pour distribuer Sonora sur tous les appareils comme un produit commercial, il faudra ensuite un hébergement HTTPS stable, une page de confidentialité et une vérification finale des licences des contenus.

Après la première ouverture, les écrans et le code de l’application sont gardés sur l’appareil. Chaque banque audio est conservée à son premier chargement. Les projets et les records restent locaux; ils ne se synchronisent pas automatiquement entre appareils.

Sur un autre système, démarre un serveur web local dans ce dossier (par exemple `python3 -m http.server 8000`) puis ouvre `http://localhost:8000` dans ton navigateur. Tu peux aussi publier le dossier sur un hébergement statique.

## Salon entre amis sur le réseau local

Pour une partie à deux sans publier Sonora, double-clique sur **Ouvrir Sonora Wi-Fi.command**. Ce lanceur ouvre le studio et un relais limité à deux appareils sur le Wi‑Fi local. Dans le **Salon arcade**, crée un salon, copie l’invitation, puis envoie-la à ton ami. Il doit être sur le même Wi‑Fi, ouvrir l’invitation, activer le son puis rejoindre. Le départ de la même chanson, du même mode et de la même difficulté est programmé chez les deux joueurs; les résultats sont échangés à la fin. Le Wi‑Fi peut ajouter un léger décalage entre les appareils.

Garde la fenêtre Terminal ouverte pendant la partie et ferme-la avec `Ctrl+C` pour arrêter le relais. macOS peut demander si Python peut accepter des connexions entrantes : c’est nécessaire pour que l’autre appareil atteigne le Mac. Le lanceur réseau est prévu pour un Wi‑Fi de confiance; il ne sert que les fichiers nécessaires à l’application et refuse les appels API dont l’adresse de destination n’est ni locale ni celle du Mac sur le réseau. Le jeu à deux n’utilise ni Internet ni serveur public.

## Jouer

- Le piano acoustique s'ouvre par défaut sur deux octaves (C4 à C6); le bouton **88 touches** déploie toute l'étendue A0–C8 dans une fenêtre défilante. Sur téléphone, le mode paysage réserve une grande zone au clavier; les touches à l'écran restent jouables au toucher.
- Les instruments jouables sont le piano acoustique, la guitare nylon, la basse électrique à quatre cordes, le ukulélé ténor à quatre cordes, l'accordéon à boutons, le synthétiseur et la batterie à neuf pads. Chaque instrument a sa surface tactile, son timbre et sa piste de mixage.
- Les accords sont propres à l'instrument : triades au piano, synthé et accordéon; voicings à six cordes pour la guitare et à quatre cordes pour l'ukulélé. La basse et la batterie n'affichent pas de boutons d'accords. Les accords disponibles se jouent par toucher, clic ou touches `1` à `7`; pendant **REC**, leurs notes sont inscrites dans la boucle.
- Les sons du piano, de la guitare nylon, de la basse, du ukulélé, de l'accordéon et des neuf pads de batterie proviennent de banques locales libres (CC0). Chaque banque est regroupée en un fichier WAV par instrument et chargée à la demande; les banques ne sont jamais téléchargées d'un service externe. Si une banque est indisponible, la voix synthétique de secours reste jouable. Les sources et licences figurent dans `assets/samples/README.md`.
- Le séquenceur permet d'activer ou de retirer les 16 pas des sons de batterie et d'ajouter des notes sur la piste instrumentale sélectionnée.
- Le mixeur propose une tranche par instrument avec volume, panoramique, mute et solo, ainsi qu’un master et les effets filtre, delay et reverb. Le temps du delay peut suivre le tempo (noire, croche, croche pointée, double croche) ou être réglé en millisecondes.
- La timeline assemble jusqu'à 16 mesures indépendantes. Choisir le numéro d'une mesure charge son propre motif dans le séquenceur; chaque clip active ou coupe la piste pour cette mesure.
- **REC** lance la boucle et enregistre les notes/pads joués. Tempo, métronome, volume, panoramique, filtre, delay et reverb sont réglables.
- Le panneau **Création avancée** propose quantification (1/16 à 1/2), swing, gamme et tonalité, avec une option pour corriger les nouvelles notes enregistrées vers la gamme. Ces paramètres sont sauvegardés avec le projet.
- **Espace** lit ou met en pause la boucle; la reprise conserve la mesure en cours. Un double-clic sur un curseur restaure sa valeur initiale.

## Projets et audio

- La sauvegarde automatique et le bouton **Enregistrer** gardent le projet dans le navigateur (IndexedDB, avec un repli localStorage).
- **Partager** copie un lien autonome qui contient les données de la session dans son fragment d'URL; le lien ne requiert pas de compte.
- **Exporter WAV** produit un rendu stéréo 44,1 kHz de l'arrangement, avec une courte traîne pour les effets.
- **Exporter MP3** encode le même rendu stéréo à 192 kb/s dans un Worker local; l'encodeur lamejs est inclus dans `vendor/` et aucune donnée musicale n'est envoyée à un service externe.

## Mini-jeux

- Le **Salon arcade** possède sa propre identité visuelle, jusque dans le catalogue, les filtres par instrument, les pochettes et l’écran de partie. Il propose trois morceaux originaux pour chacun des cinq instruments de la bibliothèque de jeu : piano, guitare, batterie, ukulélé et accordéon. Chaque mode a sa pochette illustrée; touche-la pour la retourner et découvrir les règles et les différences de difficulté. Un second toucher sur le verso la remet à l’endroit. Les cartes de morceau retournent aussi sur toute leur surface. Sept modes sont disponibles : **Rythme**, **Mémoire musicale**, **Chute & duel**, **Notes piégées**, **Accords express**, **Mélodie à trous** et **Groove miroir**. Détente, standard et expert changent le tempo, les fenêtres de précision et la longueur de la séquence. Les accords express sont réservés aux instruments qui savent jouer des accords.
- Dans **Chute & duel**, les notes descendent vers la surface de jeu. Le bot joue à côté du joueur; une erreur fait pivoter son pistolet à eau vers le fautif, et les réussites des deux côtés accélèrent le morceau. Dans un salon local avec un ami connecté, le bot cède sa place à l'autre joueur et les frappes sont relayées en direct.
- Dans **Notes piégées**, une version sûre du morceau est jouée avant la partie, puis des notes silencieuses apparaissent en rouge. Le joueur dispose de cinq vies. Toucher une note rouge retire une vie; terminer le morceau sans les toucher donne la victoire. Ce mode peut se jouer seul ou dans un salon à deux.
- **Accords express** demande les bons accords aux pulsations; **Mélodie à trous** laisse volontairement certaines notes silencieuses à compléter; **Groove miroir** joue une phrase, puis demande de la rejouer dans le temps. La mémoire musicale conserve son défi sans contrainte de tempo.
- Les notes et les frappes apparaissent sur la surface propre à l'instrument. Le compte à rebours, l'accompagnement et les fenêtres de précision suivent l'horloge audio. Le bouton **Plein écran** agrandit la partie pour jouer sans distractions; retouche-le ou appuie sur **Échap** pour revenir. Une réponse est notée **Parfait** (±75 ms), **Bien** (±160 ms), **Trop tôt / Trop tard** (jusqu'à ±270 ms) ou **Raté**.
- Une bonne note rejoint la mélodie en direct; une fausse note joue un son étouffé et interrompt le combo sans couper l'accompagnement. Le bilan affiche le rang, la précision, le meilleur combo et les fautes. Les records sont gardés localement, avec des actions pour rejouer, s'entraîner à 80 % ou passer au morceau suivant.
- Une partie sans faute vaut trois étoiles. La progression et les records sont conservés localement; **Mes badges** suit les morceaux, les difficultés et les modes accessibles pour chaque instrument. Le jeu fonctionne au clavier, à la souris et au toucher.
- À la fin d’une partie, la note apparaît dans une carte compacte centrée, qui tourne avant de révéler le rang coloré, les performances et les actions pour rejouer. Le menu burger regroupe le studio, la bibliothèque locale, les records, les mini-jeux et les réglages audio. La bibliothèque de sons, le mode Jam et les parcours d’apprentissage sont affichés comme pistes prévues pour de prochaines versions.

## Vérifier le site et capturer les écrans

Le script `tests/capture-site.mjs` parcourt le studio, les surfaces instrumentales, les accords, le chargement des sons locaux, les exports WAV/MP3, le menu, la bibliothèque, les réglages avancés, les difficultés, les badges, les mini-jeux et les formats portrait/paysage. Il enregistre des éléments de contrôle visuel et un rapport dans `artifacts/site-review/`; ces éléments servent à la vérification et ne font pas partie de l’application livrée. Il utilise Google Chrome installé sur le Mac, car les navigateurs Chromium Playwright récents ne sont pas distribués pour macOS 13. `tests/test-rhythm-game.mjs` simule les sept modes, les fenêtres de précision et les notes pièges sur les quinze morceaux. `tests/test-local-host.py` vérifie le relais de salon, la présence à deux et le partage d’un départ de jeu.

Depuis un terminal, dans le dossier du studio :

```sh
npm install
npm test
```

`npm test` vérifie les banques WAV, les accords, la logique de jeu, l’origine des requêtes du relais, le salon local à deux joueurs et l’application dans Google Chrome. Pour relancer seulement le parcours de l’interface, utilise `npm run test:capture`. Le script utilise un profil de navigateur temporaire pour garder les sauvegardes de test séparées des données du navigateur habituel. Les éléments d’essai restent dans `artifacts/site-review/` et sont exclus de l’archive de l’application.

Les instruments échantillonnés passent par la Web Audio API avec des enveloppes douces; les mêmes banques servent au jeu et au rendu WAV/MP3. Le piano et l'accordéon utilisent les boucles de sustain des enregistrements; la guitare, la basse et le ukulélé laissent résonner leurs notes pincées. Le bus principal possède un compresseur léger, également utilisé à l’export. Sonora reste un studio personnel de loisir plutôt qu'un DAW complet : l'import/export MIDI, l'enregistrement d'une entrée audio, l'automatisation des effets et l'édition détaillée des clips restent des pistes d'évolution. L'encodeur lamejs 1.2.1 est distribué séparément sous LGPL-3.0; voir `vendor/THIRD-PARTY-NOTICES.md`.
