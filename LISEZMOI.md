# Trésorerie du Comté de Bruma

Site de gestion privé du Grand Argentier et du Chambellan : trésorerie, sujétion, tonneaux, loyers, patentes, salaires, Compagnie orientale et fiscalité impériale.

## Comment c'est construit

| Partie | Où | Contenu |
|---|---|---|
| Le site (`index.html`, `style.css`, `app.js`, `config.js`) | GitHub Pages | L'interface seule. **Aucune donnée.** |
| Le serveur (`serveur/Code.gs`, `serveur/DonneesInitiales.gs`) | Google Apps Script | Vérifie les comptes et lit/écrit les données. |
| Les données | Une feuille Google **privée**, créée automatiquement | Sujets, parcelles, écritures, comptes… |

Le dossier `serveur/` ne doit **jamais** être publié sur GitHub : il contient le recensement (`DonneesInitiales.gs`). Le fichier `.gitignore` l'exclut déjà.

## Mise en route (une seule fois)

### 1. Créer le serveur
1. Allez sur https://script.google.com → **Nouveau projet**. Nommez-le « Trésorerie de Bruma ».
2. Remplacez le contenu de `Code.gs` par celui de `serveur/Code.gs`.
3. **+ (Ajouter un fichier) → Script**, nommez-le `DonneesInitiales`, collez-y le contenu de `serveur/DonneesInitiales.gs`.
4. **Paramètres du projet** (roue dentée) :
   - Fuseau horaire : `(GMT+01:00) Paris`.
   - **Propriétés du script → Ajouter** :
     - `ARGENTIER_IDENTIFIANT` = l'identifiant du Grand Argentier (ex. `argentier`)
     - `ARGENTIER_MDP` = un mot de passe provisoire (10 caractères min., lettres + chiffres)
     - `CHAMBELLAN_IDENTIFIANT` et `CHAMBELLAN_MDP` = la même chose pour le compte du Chambellan
5. Revenez dans l'éditeur, choisissez la fonction **`initialiser`** et cliquez **Exécuter**. Acceptez les autorisations Google.
   Le journal d'exécution affiche l'adresse de la feuille privée créée. Les deux propriétés provisoires sont **supprimées automatiquement** : le mot de passe n'est stocké que sous forme d'empreinte.

### 2. Déployer le serveur
1. **Déployer → Nouveau déploiement → Type : Application Web**.
2. *Exécuter en tant que* : **Moi**. *Qui a accès* : **Tout le monde**.
   (Indispensable pour que le site puisse lui parler. Sans jeton de session valide, il ne renvoie rien.)
3. Copiez l'**URL de l'application Web** (se termine par `/exec`).

### 3. Relier le site
Dans `config.js` :
```js
const SERVEUR_URL = 'https://script.google.com/macros/s/……/exec';
```

### 4. Publier le site
```bash
cd "D:\developmentProject\Trésorerie Bruma"
git init
git add index.html style.css app.js config.js robots.txt .gitignore LISEZMOI.md images
git commit -m "Trésorerie de Bruma"
git branch -M main
git remote add origin https://github.com/<compte>/Tresorerie-Bruma.git
git push -u origin main
```
Puis sur GitHub : **Settings → Pages → Branch : main / (root)**.

> À chaque modification de `Code.gs` : **Déployer → Gérer les déploiements → crayon → Version : Nouvelle version → Déployer** (l'URL ne change pas).

## Sécurité

- Le site public ne contient ni chiffre ni nom : tout passe par le serveur, après connexion.
- Mots de passe : jamais stockés en clair (sel unique + 2 000 tours de HMAC-SHA256 avec un secret serveur).
- Connexion bloquée 15 min après 5 essais ratés ; message d'erreur identique que l'identifiant existe ou non.
- Session : jeton aléatoire de 256 bits, gardé dans l'onglet seulement (fermé = déconnecté), expire après 2 h d'inactivité et au plus 12 h.
- Chaque action est contrôlée côté serveur selon le rôle du compte ; toutes les saisies sont vérifiées et nettoyées (pas de formule injectable dans la feuille).
- Journal de toutes les connexions et écritures (onglet **Réglages & sécurité**).
- Politique de sécurité du contenu stricte (pas de script extérieur), `noindex` et `robots.txt` pour rester hors des moteurs de recherche.
- **Ne partagez jamais** la feuille Google ni le projet Apps Script.

### En cas de problème
- **Mot de passe oublié** : remettez `ARGENTIER_IDENTIFIANT` et `ARGENTIER_MDP` (ou `CHAMBELLAN_…`) dans les propriétés du script, puis relancez `initialiser()`. Les données ne sont pas touchées.
- **Mot de passe divulgué** : changez-le, puis exécutez `deconnecterTout()` dans l'éditeur, qui ferme immédiatement toutes les sessions ouvertes.

## Comptes
Deux comptes existent : **Grand Argentier** et **Chambellan**, avec les mêmes droits (`lecture`, `ecriture`, `admin`). Chacun change son propre mot de passe dans **Réglages & sécurité**.

Pour ajouter un compte après coup (ou réinitialiser un mot de passe oublié) : ajoutez `CHAMBELLAN_IDENTIFIANT` / `CHAMBELLAN_MDP` (ou `ARGENTIER_…`) dans les propriétés du script et relancez `initialiser()`. Les données ne sont pas touchées.

Les rôles sont définis en haut de `Code.gs` (`ROLES`) ; un futur rôle (Comtesse en lecture seule, intendant…) se déclare au même endroit.

## Revenir sur un paiement
Chaque paiement ou encaissement a un bouton **Annuler** (salaires, loyers, patentes, pointages, contrats, registre). L'écriture disparaît du bilan, la date de pointage précédente est remise, et l'annulation est notée au journal.

## Fonctionnement au quotidien
- **Pointer** un sujet ou un tonneau, **Encaisser** un loyer ou une patente, **Payer** un salaire : chaque geste crée une écriture datée dans le registre.
- Le **Bilan de la semaine** s'en déduit tout seul : recettes, dépenses, assiette imposable, taxe impériale (5 %), prime, bénéfice net, trésorerie.
- La trésorerie initiale d'une semaine est reportée de la précédente ; on peut la corriger à la main.
- Les semaines S1 à S4 des classeurs Excel ont été reprises (totaux par catégorie pour S1–S3, détail des salaires et de l'équipement pour S4).
