# Trésorerie du Comté de Bruma

Site de gestion privé des officiers du comté : trésorerie, sujétion, tonneaux, loyers, patentes, salaires, Compagnie orientale et fiscalité impériale.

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
     - la même chose pour les autres comptes, avec les préfixes `COMTESSE_`, `CHAMBELLAN_`, `INTENDANT_` et `SENECHAL_`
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
- **Mot de passe oublié** : remettez `ARGENTIER_IDENTIFIANT` et `ARGENTIER_MDP` (ou le préfixe du compte concerné) dans les propriétés du script, puis relancez `initialiser()`. Les données ne sont pas touchées.
- **Mot de passe divulgué** : changez-le, puis exécutez `deconnecterTout()` dans l'éditeur, qui ferme immédiatement toutes les sessions ouvertes.

## Comptes et droits

| Compte | Préfixe des propriétés | Accès |
|---|---|---|
| Comtesse | `COMTESSE_` | Tout, y compris ajuster la trésorerie |
| Grand Argentier | `ARGENTIER_` | Tout, y compris ajuster la trésorerie |
| Chambellan | `CHAMBELLAN_` | Tout, y compris ajuster la trésorerie |
| Intendant | `INTENDANT_` | Sujétion, tonneaux, loyers, patentes (fiches, encaissements, annulations) |
| Sénéchal | `SENECHAL_` | Salaires de la garde et de la cour (fiches, paiements, annulations) |

« Tout » comprend le tableau de bord, le bilan, le registre des écritures, la Compagnie orientale, les réglages et le journal.
L'Intendant et le Sénéchal ne voient que leurs pages et les écritures de leur domaine : le serveur ne leur envoie rien d'autre.
Chacun change son propre mot de passe dans **Réglages & sécurité**.

Pour créer un compte (ou réinitialiser un mot de passe oublié) : ajoutez `<PREFIXE>IDENTIFIANT` et `<PREFIXE>MDP` dans les propriétés du script, puis relancez `initialiser()`. Les données et les autres comptes ne sont pas touchés.

Les rôles sont définis en haut de `Code.gs` (`ROLES`).

## Ajuster la trésorerie
Dans **Bilan de la semaine**, le panneau **Ajuster la trésorerie** permet d'ajouter ou de retirer une somme du trésor, avec un **motif obligatoire**.
L'ajustement change la trésorerie sans compter dans les recettes, les dépenses, le bénéfice ni la taxe impériale. Il apparaît au registre des écritures (catégorie « Ajout au trésor » ou « Retrait du trésor ») avec son motif et son auteur, et au journal. Il s'annule comme une écriture.
C'est la seule façon de modifier la trésorerie à la main : la trésorerie initiale d'une semaine n'est plus modifiable directement.

## Employés des commerces
Dans **Patentes**, le bouton **Employés** d'un commerce permet de cocher les sujets du registre qui y travaillent (ou, depuis la fiche d'un sujet, de choisir son **Employeur**).
Quand la patente est encaissée, le cens de chaque employé inscrit est **pointé automatiquement** dans la Sujétion : inutile de le cocher une seconde fois. Les employés exemptés ou déjà à jour cette semaine ne sont pas comptés.
Le champ « Nombre total d'employés » du commerce sert pour ceux qui ne sont pas au registre : la sujétion de (total − inscrits) est ajoutée à la patente, comme avant.
Annuler la patente annule aussi les cens pointés avec elle et remet leurs anciennes dates.

## Revenir sur un paiement
Chaque paiement ou encaissement a un bouton **Annuler** (salaires, loyers, patentes, pointages, contrats, registre). L'écriture disparaît du bilan, la date de pointage précédente est remise, et l'annulation est notée au journal.

## Fonctionnement au quotidien
- **Pointer** un sujet ou un tonneau, **Encaisser** un loyer ou une patente, **Payer** un salaire : chaque geste crée une écriture datée dans le registre.
- Le **Bilan de la semaine** s'en déduit tout seul : recettes, dépenses, assiette imposable, taxe impériale (5 %), prime, bénéfice net, trésorerie.
- La trésorerie initiale d'une semaine est reportée de la précédente ; pour la corriger, on passe par un ajustement avec motif.
- Les semaines S1 à S4 des classeurs Excel ont été reprises (totaux par catégorie pour S1–S3, détail des salaires et de l'équipement pour S4).
