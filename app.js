'use strict';
/* Trésorerie du Comté de Bruma — interface des officiers du comté (droits selon le rôle).
 * Aucune donnée n'est stockée dans ce fichier : tout vient du serveur après connexion. */

const E = { charge: false, semaineSel: null, filtres: {} };
const CLE_JETON = 'bruma_jeton';
let jeton = sessionStorage.getItem(CLE_JETON);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ============================ Outils ============================ */
function esc(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const S = (n) => nf.format(Math.round((Number(n) || 0) * 100) / 100) + ' S';
const Sc = (n) => { const a = Math.abs(n); return a >= 1e6 ? nf.format(Math.round(n / 1e5) / 10) + ' M' : a >= 1e4 ? nf.format(Math.round(n / 100) / 10) + ' k' : nf.format(Math.round(n)); };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
function lundi(s) { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); }
function plusJours(s, n) { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function fDate(s) { if (!s) return ''; const [a, m, j] = s.split('-'); return `${j}/${m}/${a}`; }
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function fCourt(s) { const [, m, j] = s.split('-'); return `${+j} ${MOIS[+m - 1]}`; }
function fSemaine(l) { return `${fCourt(l)} → ${fCourt(plusJours(l, 6))}`; }
const badge = (classe, txt) => `<span class="badge ${classe}">${classe === 'bon' ? '✓' : classe === 'grave' ? '!' : classe === 'alerte' ? '◷' : '–'} ${esc(txt)}</span>`;

function toast(msg, erreur) {
  const t = document.createElement('div');
  t.className = 'toast' + (erreur ? ' erreur-t' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), erreur ? 6000 : 3500);
}

/* ============================ Serveur ============================ */
let enCours = 0;
async function api(action, params = {}) {
  if (!SERVEUR_URL) throw new Error('Le site n\'est pas encore relié au serveur (config.js).');
  enCours++; $('#chargement').hidden = false;
  try {
    const r = await fetch(SERVEUR_URL, {
      method: 'POST', redirect: 'follow', cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, jeton }, params))
    });
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Réponse illisible du serveur.'); }
    if (!j.ok) {
      if (j.session) { fermerSession(j.erreur); }
      throw new Error(j.erreur || 'Erreur inconnue.');
    }
    return j;
  } finally {
    if (--enCours === 0) $('#chargement').hidden = true;
  }
}

async function agir(action, params, message) {
  try {
    const r = await api(action, params);
    if (message) toast(typeof message === 'function' ? message(r) : message);
    return r;
  } catch (e) { toast(e.message, true); return null; }
}

/* ============================ Session ============================ */
function fermerSession(msg) {
  jeton = null; sessionStorage.removeItem(CLE_JETON);
  Object.keys(E).forEach(k => { if (!['semaineSel', 'filtres'].includes(k)) delete E[k]; });
  $('#app').hidden = true; $('#ecran-connexion').hidden = false;
  $('#vue').innerHTML = '';
  if (msg) { const p = $('#c-erreur'); p.textContent = msg; p.hidden = false; }
}

$('#form-connexion').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const err = $('#c-erreur'); err.hidden = true;
  const btn = ev.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Vérification…';
  try {
    jeton = null;
    const r = await api('connexion', { identifiant: $('#c-ident').value, mdp: $('#c-mdp').value });
    jeton = r.jeton; sessionStorage.setItem(CLE_JETON, jeton);
    $('#c-mdp').value = '';
    await demarrer();
  } catch (e) { err.textContent = e.message; err.hidden = false; }
  finally { btn.disabled = false; btn.textContent = 'Ouvrir le registre'; }
});

$('#b-deconnexion').addEventListener('click', async () => {
  try { await api('deconnexion'); } catch (e) { /* déjà expirée */ }
  fermerSession();
});

async function charger() {
  const d = await api('etat');
  Object.assign(E, d);
  ['sujets', 'tonneaux', 'parcelles', 'commerces', 'personnel', 'contrats', 'semaines', 'mouvements'].forEach(k => { if (!Array.isArray(E[k])) E[k] = []; });
  E.charge = true;
}

async function demarrer() {
  await charger();
  $('#ecran-connexion').hidden = true; $('#app').hidden = false;
  $('#qui-titre').textContent = E.compte.titre;
  $('#qui-date').textContent = 'Aujourd\'hui : ' + fDate(E.aujourdhui);
  if (!E.semaineSel) E.semaineSel = lundi(E.aujourdhui);
  afficher();
}

$('#b-actualiser').addEventListener('click', async () => { try { await charger(); afficher(); toast('Données rechargées.'); } catch (e) { toast(e.message, true); } });
$('#semaine').addEventListener('change', (e) => { E.semaineSel = e.target.value; afficher(); });
$('#b-menu').addEventListener('click', () => $('.barre').classList.toggle('ouverte'));
window.addEventListener('hashchange', () => { $('.barre').classList.remove('ouverte'); if (E.charge) afficher(); });

/* ============================ Calculs ============================ */
const cats = () => {
  const r = {};
  E.categories.recettes.forEach(c => r[c.nom] = { sens: 'recette', fiscalite: c.fiscalite });
  E.categories.depenses.forEach(c => r[c.nom] = { sens: 'depense', sous: c.sous });
  (E.categories.ajustements || []).forEach(c => r[c.nom] = { sens: 'ajustement', signe: c.signe });
  return r;
};

function semaines() {
  const C = cats();
  const set = new Set(E.semaines.map(s => s.lundi));
  E.mouvements.forEach(m => set.add(lundi(m.date)));
  set.add(lundi(E.aujourdhui));
  const liste = Array.from(set).sort();
  const res = []; let prec = null;
  liste.forEach(l => {
    const s = E.semaines.find(x => x.lundi === l) || {};
    const mv = E.mouvements.filter(m => lundi(m.date) === l);
    const rec = {}, dep = {};
    let R = 0, D = 0, A = 0, assiette = 0, exo = 0;
    const ajust = [];
    mv.forEach(m => {
      const c = C[m.categorie]; if (!c) return;
      if (c.sens === 'ajustement') { A += c.signe * m.montant; ajust.push(m); }
      else if (c.sens === 'recette') {
        rec[m.categorie] = (rec[m.categorie] || 0) + m.montant; R += m.montant;
        if (c.fiscalite === 'Imposable') assiette += m.montant; else exo += m.montant;
      } else { dep[m.categorie] = (dep[m.categorie] || 0) + m.montant; D += m.montant; }
    });
    const taxeBrute = assiette * E.reglages.tauxImperial;
    const prime = num(s.prime);
    const taxe = Math.max(0, taxeBrute - prime);
    const manuel = s.tresorerieInitiale !== '' && s.tresorerieInitiale !== undefined && s.tresorerieInitiale !== null;
    const init = manuel ? num(s.tresorerieInitiale) : (prec ? prec.fin : 0);
    const o = { lundi: l, s, mv, rec, dep, R, D, A, ajust, assiette, exo, taxeBrute, prime, taxe, init, manuel,
      avantTaxe: init + R - D + A, fin: init + R - D - taxe + A, net: R - D - taxe, taxeVersee: !!s.taxeVersee };
    res.push(o); prec = o;
  });
  return res;
}
const semaineCourante = () => semaines().find(s => s.lundi === E.semaineSel) || semaines().slice(-1)[0];
const payeCetteSemaine = (id, l = E.semaineSel) => E.mouvements.filter(m => m.source === id && lundi(m.date) === l);

function exonere(s) { return s.statut !== 'Actif' || s.noble || s.pretre || s.garde || s.chateau || s.cour; }
function etatEcheance(dernier, du) {
  if (!du) return { c: 'neutre', t: 'Non dû', retard: false };
  if (!dernier) return { c: 'alerte', t: 'Jamais pointé', retard: true };
  const ech = plusJours(dernier, 7);
  if (E.aujourdhui > ech) return { c: 'grave', t: 'En retard depuis le ' + fDate(ech), retard: true, ech };
  if (E.aujourdhui === ech) return { c: 'alerte', t: 'Échéance aujourd\'hui', retard: false, ech };
  return { c: 'bon', t: 'À jour', retard: false, ech };
}
function loyerSemaine(p) { return num(p.loyerFixe) > 0 ? num(p.loyerFixe) : num(p.taxeJour) * 7; }
const employesAuRegistre = (c) => E.sujets.filter(sj => sj.employeur === c.id);
function calculPatente(c, benefice, date = E.aujourdhui) {
  const r = E.reglages; let taille = 0, bas = 0;
  r.bareme.forEach(([h, t]) => { const haut = h === null ? Infinity : h; taille += Math.max(0, Math.min(benefice, haut) - bas) * t; bas = haut; });
  const agrement = num(r.agrements[c.secteur]);
  const brut = taille + agrement;
  const donation = c.donation ? Math.round(brut * r.reducDonation) : 0;
  const evenement = c.evenement ? Math.round((brut - donation) * r.reducEvenement) : 0;
  const privilege = c.privilege ? Math.round((brut - donation - evenement) * r.reducPrivilege) : 0;
  const net = brut - donation - evenement - privilege;
  // Employés du registre : pointés un par un, sauf exemptés ou déjà à jour cette semaine
  const inscrits = employesAuRegistre(c), l = lundi(date || E.aujourdhui);
  const aPointer = inscrits.filter(sj => !exonere(sj) && !(sj.dernierPointage && sj.dernierPointage >= l));
  const dejaAJour = inscrits.filter(sj => !exonere(sj) && sj.dernierPointage && sj.dernierPointage >= l);
  const exemptes = inscrits.filter(exonere);
  const horsRegistre = Math.max(0, num(c.employes) - inscrits.length);
  const sujetionHors = horsRegistre * num(r.sujetionEmploye);
  const sujetionRegistre = aPointer.length * num(r.censSujet);
  return { taille, agrement, brut, donation, evenement, privilege, net, inscrits, aPointer, dejaAJour, exemptes,
    horsRegistre, sujetionHors, sujetionRegistre, total: net + sujetionHors + sujetionRegistre };
}
const coutContrat = (c) => (c.lignes || []).reduce((s, l) => s + num(l.quantite) * num(l.prixUnitaire), 0) + num(c.depenseSupp);

/* ============================ Navigation ============================ */
const VUES = {
  tableau: ['Tableau de bord', 'La santé des finances du comté en un coup d\'œil', vueTableau],
  bilan: ['Bilan de la semaine', 'Recettes, dépenses et fiscalité impériale', vueBilan],
  registre: ['Registre des écritures', 'Chaque septim entré ou sorti du trésor', vueRegistre],
  sujetion: ['Recensement — Sujétion', 'Le cens hebdomadaire dû par chaque sujet', vueSujetion],
  tonneaux: ['Recensement — Tonneaux', 'Emplacements de marché et leur cens', vueTonneaux],
  loyers: ['Recensement — Loyers', 'Parcelles, maisons et commerces du comté', vueLoyers],
  patentes: ['Patentes des commerçants', 'Calcul et encaissement des patentes hebdomadaires', vuePatentes],
  salaires: ['Salaires', 'Soldes de la garde et gages de la cour', vueSalaires],
  contrats: ['Compagnie orientale', 'Contrats commerciaux, récompenses et achats', vueContrats],
  reglages: ['Réglages & sécurité', 'Taux, montants, mot de passe et journal', vueReglages]
};
// Droit nécessaire pour chaque page (null = tout compte connecté)
const DROIT_VUE = { tableau: 'finances', bilan: 'finances', registre: 'finances', sujetion: 'recensement', tonneaux: 'recensement',
  loyers: 'recensement', patentes: 'recensement', salaires: 'salaires', contrats: 'contrats', reglages: null };
const peut = (p) => !p || (E.compte && E.compte.permissions.includes(p));
const vuePermise = (v) => VUES[v] && peut(DROIT_VUE[v]);

function majNavigation() {
  $$('#nav a').forEach(a => { a.hidden = !vuePermise(a.dataset.vue); });
  // Masque les intertitres dont toutes les pages sont cachées
  let titre = null, visible = false;
  Array.from($('#nav').children).forEach(el => {
    if (el.classList.contains('nav-titre')) { if (titre) titre.hidden = !visible; titre = el; visible = false; }
    else if (!el.hidden) visible = true;
  });
  if (titre) titre.hidden = !visible;
}

function afficher() {
  majNavigation();
  let nom = (location.hash || '').slice(1);
  if (!vuePermise(nom)) nom = Object.keys(VUES).find(vuePermise);
  const [titre, sousDef, fn] = VUES[nom];
  const sous = nom === 'reglages' && !peut('admin') ? 'Mot de passe et sécurité' : sousDef;
  $('#titre-vue').textContent = titre;
  $('#sous-titre-vue').textContent = sous;
  $$('#nav a').forEach(a => a.classList.toggle('actif', a.dataset.vue === nom));
  const sem = semaines();
  if (!sem.find(s => s.lundi === E.semaineSel)) E.semaineSel = sem[sem.length - 1].lundi;
  $('#semaine').innerHTML = sem.slice().reverse().map(s =>
    `<option value="${s.lundi}" ${s.lundi === E.semaineSel ? 'selected' : ''}>${fSemaine(s.lundi)}${s.lundi === lundi(E.aujourdhui) ? ' (en cours)' : ''}</option>`).join('');
  $('#vue').innerHTML = fn();
  $$('[data-largeur]').forEach(e => { e.style.width = Math.max(0, Math.min(100, +e.dataset.largeur)) + '%'; });
  if (APRES[nom]) APRES[nom]();
}
const APRES = {};

/* Délégation des clics : <button data-a="nom" data-id="…"> */
const ACTIONS_UI = {};
$('#vue').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b || b.disabled) return;
  const f = ACTIONS_UI[b.dataset.a];
  if (f) f(b.dataset, b);
});
$('#vue').addEventListener('input', (ev) => {
  const f = ev.target.closest('[data-filtre]');
  if (!f) return;
  E.filtres[f.dataset.filtre] = f.type === 'checkbox' ? f.checked : f.value;
  clearTimeout(E._t); E._t = setTimeout(() => { const pos = f.selectionStart; afficher(); const n = $(`[data-filtre="${f.dataset.filtre}"]`); if (n && n.type === 'search') { n.focus(); n.setSelectionRange(pos, pos); } }, f.type === 'search' ? 180 : 0);
});

/* ============================ Dialogue ============================ */
function dialogue({ titre, corps, valider = 'Enregistrer', classe = 'bouton-or', auMontage, lire }) {
  const d = $('#dialogue'), f = $('#dialogue-form');
  f.innerHTML = `<h3>${esc(titre)}</h3>${corps}<div class="pied"><button type="button" class="bouton" data-annuler>Annuler</button><button type="submit" class="bouton ${classe}">${esc(valider)}</button></div>`;
  return new Promise((ok) => {
    const fin = (v) => { f.onsubmit = null; d.onclose = null; if (d.open) d.close(); ok(v); };
    f.onsubmit = (e) => { e.preventDefault(); fin(lire ? lire(f) : true); };
    $('[data-annuler]', f).onclick = () => fin(null);
    d.onclose = () => ok(null);
    d.showModal();
    if (auMontage) auMontage(f);
    const p = f.querySelector('input:not([type=checkbox]), select'); if (p) p.focus();
  });
}
const confirmer = (titre, texte, valider = 'Confirmer', classe = 'bouton-or') =>
  dialogue({ titre, corps: `<p>${texte}</p>`, valider, classe });

/* Formulaires génériques des registres */
const RACES = ['Impérial', 'Nordique', 'Bréton', 'Rougegarde', 'Altmer', 'Bosmer', 'Dunmer', 'Orque', 'Argonien', 'Khajiit'];
const METIERS = ['Mineur', 'Menuisier', 'Forgeron', 'Alchimiste', 'Chasseur', 'Cuisinier', 'Couturier', 'Enchanteur', 'Guerrier', 'Garde'];
const MAISONS = ['Carvain', 'Carvain / Oriflamme', 'Gardepomme', 'Moorhart', 'Ordre Saint Martin', 'Oriflamme', 'Vertbois', 'Vertbois / Tsaen', 'Tsaen', 'Orynvael'];
const CHAMPS = {
  Sujets: [
    ['nom', 'Nom du sujet', 'texte'], ['race', 'Race', 'liste', RACES], ['maison', 'Épée-lige / maison', 'liste', MAISONS],
    ['metier', 'Métier', 'liste', METIERS], ['statut', 'Statut', 'liste', ['Actif', 'Cour', 'Suspendu', 'Parti']],
    ['dernierPointage', 'Dernier pointage', 'date'], ['employeur', 'Employeur (commerce)', 'commerce'], ['note', 'Note / rang', 'texte', null, 'large'],
    ['noble', 'Noble (exempté)', 'case'], ['pretre', 'Prêtre (exempté)', 'case'], ['garde', 'Garde de Bruma (exempté)', 'case'],
    ['chateau', 'Château (exempté)', 'case'], ['cour', 'Cour (exempté)', 'case'], ['chevalier', 'Chevalier', 'case'], ['conseil', 'Conseil restreint', 'case']
  ],
  Tonneaux: [
    ['code', 'Emplacement', 'texte'], ['zone', 'Secteur', 'texte'], ['lieu', 'Lieu précis', 'texte'], ['occupant', 'Occupant', 'texte'],
    ['race', 'Race', 'liste', RACES], ['cens', 'Cens hebdo (S)', 'nombre'], ['statut', 'Retard toléré (1 sem.)', 'liste', ['Non', 'Oui', 'Parti']],
    ['dernierPointage', 'Dernier pointage', 'date']
  ],
  Parcelles: [
    ['batimentId', 'Identifiant du bâtiment', 'texte'], ['zone', 'Secteur', 'texte'], ['quartier', 'Emplacement', 'texte'],
    ['type', 'Bâtiment', 'texte'], ['usage', 'Type de location', 'liste', ['Habitation', 'Commerce', 'Académie', 'Forteresse', 'Mine', '?']],
    ['occupant', 'Occupant', 'texte', null, 'large'], ['taxeJour', 'Taxe / jour (S)', 'nombre'], ['loyerFixe', 'Loyer fixe / semaine (S)', 'nombre'],
    ['loyerFictifJour', 'Loyer fictif / jour (S)', 'nombre'], ['statut', 'Statut', 'liste', ['Occupé', 'Vacant', 'À vérifier']], ['note', 'Note', 'texte', null, 'large']
  ],
  Commerces: [
    ['nom', 'Commerce / compagnie', 'texte'], ['nature', 'Nature du commerce', 'texte'], ['secteur', 'Secteur', 'liste', ['Terre', 'Récolte', 'Divertissement', 'Artisanat']],
    ['employes', 'Nombre total d\'employés (registre compris)', 'nombre'], ['donation', 'Donation (−15 %)', 'case'], ['evenement', 'Événement (−5 %)', 'case'],
    ['privilege', 'Privilège (−5 %)', 'case'], ['actif', 'En activité', 'case']
  ],
  Personnel: [
    ['corps', 'Corps', 'liste', ['Garde', 'Cour']], ['nom', 'Nom (facultatif pour un grade de garde)', 'texte'], ['fonction', 'Fonction / grade', 'texte'],
    ['nombre', 'Nombre de personnes', 'nombre'], ['solde', 'Solde hebdo par personne (S)', 'nombre'], ['suspendu', 'Salaire suspendu', 'case']
  ]
};

function champsHtml(table, l) {
  return `<div class="formulaire">` + CHAMPS[table].map(([k, lib, type, opts, cls]) => {
    const v = l[k];
    if (type === 'case') return `<label class="case"><input type="checkbox" name="${k}" ${v ? 'checked' : ''}> ${esc(lib)}</label>`;
    if (type === 'commerce') {
      return `<label class="${cls || ''}">${esc(lib)}<select name="${k}"><option value="">— aucun —</option>${E.commerces.map(c => `<option value="${esc(c.id)}" ${c.id === v ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>`;
    }
    if (type === 'liste') {
      const o = opts.slice(); if (v && !o.includes(v)) o.unshift(v);
      return `<label class="${cls || ''}">${esc(lib)}<select name="${k}"><option value=""></option>${o.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
    }
    const t = type === 'nombre' ? 'number" step="any' : type === 'date' ? 'date' : 'text';
    return `<label class="${cls || ''}">${esc(lib)}<input type="${t}" name="${k}" value="${esc(v)}" maxlength="${k === 'note' ? 1000 : 200}"></label>`;
  }).join('') + `</div>`;
}
function lireChamps(table, f, base) {
  const o = Object.assign({}, base);
  CHAMPS[table].forEach(([k, , type]) => {
    const el = f.elements[k];
    o[k] = type === 'case' ? el.checked : type === 'nombre' ? (el.value === '' ? '' : num(el.value)) : el.value.trim();
  });
  return o;
}

async function editer(table, id, defaut = {}) {
  const cle = { Sujets: 'sujets', Tonneaux: 'tonneaux', Parcelles: 'parcelles', Commerces: 'commerces', Personnel: 'personnel', Contrats: 'contrats' }[table];
  const l = id ? E[cle].find(x => x.id === id) : Object.assign({}, defaut);
  const ligne = await dialogue({ titre: id ? 'Modifier la fiche' : 'Nouvelle fiche', corps: champsHtml(table, l), lire: f => lireChamps(table, f, l) });
  if (!ligne) return;
  const r = await agir('enregistrer', { table, ligne }, id ? 'Fiche mise à jour.' : 'Fiche ajoutée.');
  if (!r) return;
  if (id) E[cle] = E[cle].map(x => x.id === id ? r.ligne : x); else E[cle].push(r.ligne);
  afficher();
}
async function supprimer(table, id, nom) {
  if (!await confirmer('Supprimer la fiche', `Supprimer définitivement <b>${esc(nom)}</b> du registre ? Les écritures déjà passées restent dans le registre des écritures.`, 'Supprimer', 'bouton-rouge')) return;
  const cle = { Sujets: 'sujets', Tonneaux: 'tonneaux', Parcelles: 'parcelles', Commerces: 'commerces', Personnel: 'personnel', Contrats: 'contrats' }[table];
  if (await agir('supprimer', { table, id }, 'Fiche supprimée.')) { E[cle] = E[cle].filter(x => x.id !== id); afficher(); }
}
ACTIONS_UI.editer = (d) => editer(d.table, d.id);
ACTIONS_UI.nouveau = (d) => editer(d.table, null, d.defaut ? JSON.parse(d.defaut) : {});
ACTIONS_UI.supprimer = (d) => supprimer(d.table, d.id, d.nom);

/* Bouton « Annuler » d'un paiement (retire les écritures, remet l'ancien pointage) */
function boutonAnnuler(mvs, libelle = 'Annuler') {
  if (!mvs || !mvs.length) return '';
  return `<button class="bouton bouton-petit bouton-discret" data-a="annulerPaiement" data-ids="${esc(mvs.map(m => m.id).join(','))}" title="Revenir sur ce paiement">${esc(libelle)}</button>`;
}
ACTIONS_UI.annulerPaiement = async (d) => {
  const ids = d.ids.split(',').filter(Boolean);
  const mvs = E.mouvements.filter(m => ids.includes(m.id));
  const total = mvs.reduce((a, m) => a + m.montant, 0);
  const detail = mvs.length === 1 ? `<b>${esc(mvs[0].libelle)}</b> du ${fDate(mvs[0].date)}` : `<b>${mvs.length} paiements</b>`;
  if (!await confirmer('Annuler le paiement', `Revenir sur ${detail} (${S(total)}) ? L'écriture est retirée du registre et du bilan ; l'annulation est consignée au journal.`, 'Annuler le paiement', 'bouton-rouge')) return;
  const r = await agir('annulerMouvements', { ids }, (r) => r.nombre > 1 ? `${r.nombre} paiements annulés.` : 'Paiement annulé.');
  if (r) { await charger(); afficher(); }
};
const pointageAnnulable = (x, cat) => x.dernierPointage ? E.mouvements.filter(m => m.source === x.id && m.categorie === cat && m.date === x.dernierPointage) : [];

/* Écriture locale d'un mouvement renvoyé par le serveur */
function ajouterMv(m) { if (m) E.mouvements.push(m); }

/* ============================ Graphiques ============================ */
function infobulle(html, x, y) {
  const b = $('#infobulle'); b.innerHTML = html; b.hidden = false;
  const w = b.offsetWidth, h = b.offsetHeight;
  b.style.left = Math.min(window.innerWidth - w - 10, x + 14) + 'px';
  b.style.top = Math.max(10, y - h - 12) + 'px';
}
const cacherBulle = () => { $('#infobulle').hidden = true; };

function echelle(max) {
  if (max <= 0) return { max: 1, pas: [0, 1] };
  const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p;
  const u = n <= 2 ? 0.5 : n <= 5 ? 1 : 2;
  const top = Math.ceil(max / (u * p)) * u * p;
  const pas = []; for (let v = 0; v <= top + 1e-9; v += u * p) pas.push(v);
  return { max: top, pas };
}

function grapheTresorerie(sem) {
  const W = 640, H = 230, g = 44, d = 14, h = 14, b = 28;
  const vals = sem.map(s => s.fin);
  const ech = echelle(Math.max(...vals, 0) * 1.08);
  const x = i => g + (sem.length === 1 ? (W - g - d) / 2 : i * (W - g - d) / (sem.length - 1));
  const y = v => h + (H - h - b) * (1 - Math.max(0, v) / ech.max);
  const pts = sem.map((s, i) => `${x(i).toFixed(1)},${y(s.fin).toFixed(1)}`);
  const aire = `M${x(0)},${y(0)} L${pts.join(' L')} L${x(sem.length - 1)},${y(0)} Z`;
  return `<div class="graphe" id="g-treso"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution de la trésorerie en fin de semaine">
    <defs><linearGradient id="g-aire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8fc4" stop-opacity=".35"/><stop offset="1" stop-color="#4f8fc4" stop-opacity="0"/></linearGradient></defs>
    <g class="axe">${ech.pas.map(v => `<line class="grille-ligne" x1="${g}" x2="${W - d}" y1="${y(v)}" y2="${y(v)}"/><text x="${g - 8}" y="${y(v) + 4}" text-anchor="end">${Sc(v)}</text>`).join('')}
    ${sem.map((s, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${fCourt(s.lundi)}</text>`).join('')}</g>
    <path d="${aire}" fill="url(#g-aire)"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="#4f8fc4" stroke-width="2" stroke-linejoin="round"/>
    <line class="curseur" x1="0" x2="0" y1="${h}" y2="${H - b}" stroke="#c9a24a" stroke-dasharray="3 3" visibility="hidden"/>
    ${sem.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.fin)}" r="4" fill="#4f8fc4" stroke="#161d25" stroke-width="2"/>`).join('')}
    <rect class="zone-survol" x="${g}" y="0" width="${W - g - d}" height="${H - b}"/>
  </svg></div>`;
}
APRES.tableau = () => {
  const sem = semaines().slice(-8);
  const box = $('#g-treso'); if (!box) return;
  const svg = $('svg', box), z = $('.zone-survol', svg), cur = $('.curseur', svg);
  const W = 640, g = 44, d = 14;
  z.addEventListener('mousemove', (ev) => {
    const r = svg.getBoundingClientRect(); const px = (ev.clientX - r.left) * W / r.width;
    const i = sem.length === 1 ? 0 : Math.max(0, Math.min(sem.length - 1, Math.round((px - g) / ((W - g - d) / (sem.length - 1)))));
    const s = sem[i]; const cx = sem.length === 1 ? (W - g - d) / 2 + g : g + i * (W - g - d) / (sem.length - 1);
    cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.setAttribute('visibility', 'visible');
    infobulle(`<b>Semaine du ${fDate(s.lundi)}</b><div class="l"><span>Trésorerie fin</span><span>${S(s.fin)}</span></div><div class="l"><span>Bénéfice net</span><span>${S(s.net)}</span></div>${s.A ? `<div class="l"><span>Ajustements</span><span>${S(s.A)}</span></div>` : ''}`, ev.clientX, ev.clientY);
  });
  z.addEventListener('mouseleave', () => { cur.setAttribute('visibility', 'hidden'); cacherBulle(); });
  const gb = $('#g-flux');
  if (gb) $$('[data-i]', gb).forEach(el => {
    el.addEventListener('mousemove', (ev) => { const s = sem[+el.dataset.i]; infobulle(`<b>Semaine du ${fDate(s.lundi)}</b><div class="l"><span>Recettes</span><span>${S(s.R)}</span></div><div class="l"><span>Dépenses</span><span>${S(s.D)}</span></div><div class="l"><span>Taxe impériale</span><span>${S(s.taxe)}</span></div>`, ev.clientX, ev.clientY); });
    el.addEventListener('mouseleave', cacherBulle);
  });
};

function grapheFlux(sem) {
  const W = 640, H = 230, g = 44, d = 8, h = 14, b = 28;
  const ech = echelle(Math.max(...sem.map(s => Math.max(s.R, s.D)), 0) * 1.05);
  const pas = (W - g - d) / sem.length, lb = Math.min(26, (pas - 14) / 2);
  const y = v => h + (H - h - b) * (1 - v / ech.max);
  const barre = (x0, v, c) => {
    const yy = y(v), hh = (H - b) - yy; if (hh <= 0) return '';
    const r = Math.min(4, hh);
    return `<path d="M${x0},${H - b} V${yy + r} Q${x0},${yy} ${x0 + r},${yy} H${x0 + lb - r} Q${x0 + lb},${yy} ${x0 + lb},${yy + r} V${H - b} Z" fill="${c}"/>`;
  };
  return `<div class="legende"><span><i style-c="b"></i>Recettes</span><span><i style-c="r"></i>Dépenses</span></div>
  <div class="graphe" id="g-flux"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Recettes et dépenses par semaine">
    <g class="axe">${ech.pas.map(v => `<line class="grille-ligne" x1="${g}" x2="${W - d}" y1="${y(v)}" y2="${y(v)}"/><text x="${g - 8}" y="${y(v) + 4}" text-anchor="end">${Sc(v)}</text>`).join('')}</g>
    ${sem.map((s, i) => { const cx = g + pas * i + pas / 2; return `<g>${barre(cx - lb - 1, s.R, '#4f8fc4')}${barre(cx + 1, s.D, '#c9524a')}
      <text class="axe-t" x="${cx}" y="${H - 8}" text-anchor="middle" fill="#6f7d8b" font-size="11">${fCourt(s.lundi)}</text>
      <rect data-i="${i}" x="${g + pas * i}" y="0" width="${pas}" height="${H - b}" fill="transparent"/></g>`; }).join('')}
  </svg></div>`;
}

function barresH(lignes, rouge) {
  const max = Math.max(...lignes.map(l => l[1]), 1);
  if (!lignes.length) return `<p class="vide">Aucune écriture cette semaine.</p>`;
  return `<div class="barres-h">${lignes.map(([n, v]) => `<div class="barre-h"><span>${esc(n)}</span><div class="piste"><div class="plein ${rouge ? 'rouge' : ''}" data-largeur="${(v / max * 100).toFixed(1)}"></div></div><span class="num">${S(v)}</span></div>`).join('')}</div>`;
}


/* ============================ Vues ============================ */
function vueTableau() {
  const tout = semaines(); const sem = tout.slice(-8);
  const s = semaineCourante();
  const retardsSuj = E.sujets.filter(x => !exonere(x) && etatEcheance(x.dernierPointage, true).retard);
  const retardsTon = E.tonneaux.filter(t => t.occupant && t.statut !== 'Parti' && num(t.cens) > 0 && etatEcheance(t.dernierPointage, true).retard);
  const loyersDus = E.parcelles.filter(p => p.statut === 'Occupé' && loyerSemaine(p) > 0 && !payeCetteSemaine(p.id).length);
  const salairesDus = E.personnel.filter(p => !p.suspendu && num(p.solde) * (p.corps === 'Garde' ? num(p.nombre) : 1) > 0 && !payeCetteSemaine(p.id).length);
  const totalSal = salairesDus.reduce((a, p) => a + num(p.solde) * (p.corps === 'Garde' ? num(p.nombre) : 1), 0);
  const cens = E.sujets.filter(x => !exonere(x)).length * E.reglages.censSujet;
  const rec = Object.entries(s.rec).sort((a, b) => b[1] - a[1]);
  const dep = Object.entries(s.dep).sort((a, b) => b[1] - a[1]);
  return `
  <div class="bandeau" role="img" aria-label="Bruma, cité des monts Jerall">
    <div class="bandeau-texte"><p class="surtitre">Semaine du ${fDate(s.lundi)}</p><h3>Trésor du Comté</h3><p>${esc(E.sujets.length)} sujets recensés · ${esc(E.parcelles.length)} parcelles · ${esc(E.commerces.length)} commerces</p></div>
    <div class="bandeau-chiffres"><div><small>Trésorerie</small><strong>${S(s.fin)}</strong></div><div><small>Bénéfice net</small><strong>${S(s.net)}</strong></div></div>
  </div>
  <div class="grille g4">
    <div class="tuile givre"><small>Trésorerie initiale</small><strong>${S(s.init)}</strong><span>${s.manuel ? 'saisie à la main' : 'reportée de la semaine précédente'}</span></div>
    <div class="tuile bleu"><small>Recettes de la semaine</small><strong>${S(s.R)}</strong><span>dont ${S(s.exo)} exonérées</span></div>
    <div class="tuile rouge"><small>Dépenses de la semaine</small><strong>${S(s.D)}</strong><span>${s.mv.length} écritures</span></div>
    <div class="tuile or"><small>Taxe impériale due</small><strong>${S(s.taxe)}</strong><span>${s.taxeVersee ? '✓ versée' : 'non versée'} · ${(E.reglages.tauxImperial * 100).toLocaleString('fr-FR')} % de ${S(s.assiette)}</span></div>
  </div>
  <div class="grille g2">
    <div class="panneau"><div class="panneau-tete"><h3>Trésorerie en fin de semaine</h3><p class="sous">après provision fiscale, ${sem.length} dernières semaines</p></div>${grapheTresorerie(sem)}</div>
    <div class="panneau"><div class="panneau-tete"><h3>Recettes et dépenses</h3><p class="sous">par semaine</p></div>${grapheFlux(sem)}</div>
  </div>
  <div class="grille g3">
    <div class="panneau"><div class="panneau-tete"><h3>Recettes de la semaine</h3></div>${barresH(rec)}</div>
    <div class="panneau"><div class="panneau-tete"><h3>Dépenses de la semaine</h3></div>${barresH(dep, true)}</div>
    <div class="panneau"><div class="panneau-tete"><h3>À encaisser / à payer</h3></div>
      <ul class="liste">
        <li>${badge(retardsSuj.length ? 'grave' : 'bon', retardsSuj.length + ' sujets')}<span>cens de sujétion en retard</span><a class="num" href="#sujetion">voir</a></li>
        <li>${badge(retardsTon.length ? 'grave' : 'bon', retardsTon.length + ' tonneaux')}<span>cens de tonneau en retard</span><a class="num" href="#tonneaux">voir</a></li>
        <li>${badge(loyersDus.length ? 'alerte' : 'bon', loyersDus.length + ' loyers')}<span>non encaissés cette semaine</span><a class="num" href="#loyers">voir</a></li>
        <li>${badge(salairesDus.length ? 'alerte' : 'bon', salairesDus.length + ' salaires')}<span>restant dus : ${S(totalSal)}</span><a class="num" href="#salaires">voir</a></li>
        <li>${badge('neutre', 'Cens attendu')}<span>sujétion hebdo théorique</span><span class="num">${S(cens)}</span></li>
      </ul>
    </div>
  </div>`;
}

function vueBilan() {
  const s = semaineCourante();
  const ligne = (lib, v, cls = '', note = '') => `<tr class="${cls}"><td>${lib}</td><td class="num">${v === null ? '' : S(v)}</td><td class="muet petit">${note}</td></tr>`;
  const recCats = E.categories.recettes, depCats = E.categories.depenses;
  return `
  <div class="grille g-21">
    <div class="panneau">
      <div class="panneau-tete"><h3>Trésorerie — semaine du ${fDate(s.lundi)}</h3><p class="sous">${fSemaine(s.lundi)}</p></div>
      <div class="tableau-conteneur"><table class="bilan"><tbody>
        ${ligne('Trésorerie initiale', s.init, 'fort', s.manuel ? 'reprise du classeur Excel' : 'report de la semaine précédente')}
        <tr class="sect"><td colspan="3">Recettes</td></tr>
        ${recCats.map(c => ligne(esc(c.nom), s.rec[c.nom] || 0, '', c.fiscalite)).join('')}
        ${ligne('Total des recettes', s.R, 'total')}
        <tr class="sect"><td colspan="3">Dépenses</td></tr>
        ${depCats.map(c => ligne(esc(c.nom), s.dep[c.nom] || 0)).join('')}
        ${ligne('Total des dépenses', s.D, 'total')}
        <tr class="sect"><td colspan="3">Fiscalité impériale</td></tr>
        ${ligne('Assiette imposable', s.assiette, '', 'recettes hors exonérations')}
        <tr><td>Taux impérial</td><td class="num">${(E.reglages.tauxImperial * 100).toLocaleString('fr-FR')} %</td><td></td></tr>
        ${ligne('Taxe impériale due', s.taxeBrute)}
        ${ligne('Prime impériale — dépenses des gardes', s.prime, '', 'déduction fiscale')}
        ${ligne('Taxe impériale due après prime', s.taxe, 'total', s.taxeVersee ? '✓ versée' : 'non versée')}
        <tr class="sect"><td colspan="3">Bilan hebdomadaire</td></tr>
        ${ligne('Bénéfice avant impôt', s.R - s.D, s.R - s.D >= 0 ? 'positif' : 'negatif')}
        ${ligne('Bénéfice net', s.net, 'fort ' + (s.net >= 0 ? 'positif' : 'negatif'))}
        ${ligne('Ajustements de trésorerie', s.A, s.A ? (s.A > 0 ? 'positif' : 'negatif') : '', s.ajust.length ? s.ajust.length + ' correction(s), voir ci-contre' : 'aucun')}
        ${ligne('Trésorerie avant taxe impériale', s.avantTaxe)}
        ${ligne('Trésorerie après provision fiscale', s.fin, 'fort')}
      </tbody></table></div>
    </div>
    <div class="grille">
      <div class="panneau">
        <div class="panneau-tete"><h3>Clôture de la semaine</h3></div>
        <div class="formulaire">
          <label>Prime impériale (S)<input id="b-prime" type="number" step="any" min="0" value="${esc(s.prime || '')}"></label>
          <label class="case large"><input id="b-versee" type="checkbox" ${s.taxeVersee ? 'checked' : ''}> Taxe impériale versée à la Cité impériale</label>
          <label class="large">Note<textarea id="b-note" rows="3" maxlength="500">${esc(s.s.note || '')}</textarea></label>
          <button class="bouton bouton-or large" data-a="majSemaine" data-lundi="${s.lundi}">Enregistrer</button>
        </div>
      </div>
      ${peut('ajustement') ? `<div class="panneau">
        <div class="panneau-tete"><h3>Ajuster la trésorerie</h3><p class="sous">correction directe, avec motif</p></div>
        <div class="formulaire" id="f-ajust">
          <label>Opération<select name="sens"><option value="ajout">Ajouter au trésor</option><option value="retrait">Retirer du trésor</option></select></label>
          <label>Montant (S)<input name="montant" type="number" step="any" min="0"></label>
          <label>Date<input name="date" type="date" value="${dateDansSemaine()}"></label>
          <label class="large">Motif (obligatoire)<input name="motif" maxlength="200" placeholder="ex. Erreur de comptage du coffre constatée par la Comtesse"></label>
          <button class="bouton bouton-or large" data-a="ajuster">Enregistrer l'ajustement</button>
        </div>
        ${s.ajust.length ? `<ul class="liste">${s.ajust.map(m => `<li><span class="etiquette or">${m.categorie === 'Retrait du trésor' ? '−' : '+'} ${S(m.montant)}</span><span>${esc(m.libelle)}<div class="muet petit">${fDate(m.date)} · par ${esc(m.auteur)}</div></span><span class="num">${boutonAnnuler([m])}</span></li>`).join('')}</ul>` : ''}
        <p class="sous petit">L'ajustement change la trésorerie sans compter dans les recettes, les dépenses, le bénéfice ni la taxe impériale. Il apparaît au registre des écritures avec son motif et son auteur.</p>
      </div>` : ''}
      <div class="panneau">
        <div class="panneau-tete"><h3>Comment c'est calculé</h3></div>
        <p class="sous">Chaque encaissement ou paiement fait depuis le site (pointage d'un sujet, loyer, patente, salaire…) crée une écriture datée. Le bilan additionne les écritures de la semaine : vous n'avez rien à recopier.</p>
        <p class="sous">La taxe impériale porte sur les recettes imposables ; la Compagnie orientale, la frappe de monnaie et les dons non imposables en sont exonérés.</p>
      </div>
    </div>
  </div>`;
}
ACTIONS_UI.ajuster = async () => {
  const f = $('#f-ajust'); const v = (n) => $(`[name=${n}]`, f).value;
  const montant = num(v('montant')), motif = v('motif').trim(), sens = v('sens');
  if (!(montant > 0)) return toast('Indiquez un montant.', true);
  if (motif.length < 5) return toast('Le motif est obligatoire (5 caractères minimum).', true);
  if (!await confirmer('Ajuster la trésorerie', `${sens === 'ajout' ? 'Ajouter' : 'Retirer'} <b>${S(montant)}</b> ${sens === 'ajout' ? 'au' : 'du'} trésor ?<br><span class="muet">Motif : ${esc(motif)}</span>`, 'Confirmer')) return;
  const r = await agir('ajusterTresorerie', { sens, montant, motif, date: v('date') }, 'Trésorerie ajustée.');
  if (r) { ajouterMv(r.mouvement); afficher(); }
};
ACTIONS_UI.majSemaine = async (d) => {
  const r = await agir('majSemaine', { lundi: d.lundi, prime: num($('#b-prime').value), taxeVersee: $('#b-versee').checked, note: $('#b-note').value }, 'Semaine enregistrée.');
  if (r) { E.semaines = E.semaines.filter(x => x.lundi !== d.lundi).concat([r.semaine]); afficher(); }
};

function optionsCategories(sens, choisie) {
  const l = sens === 'recette' ? E.categories.recettes : sens === 'ajustement' ? (E.categories.ajustements || []) : E.categories.depenses;
  return l.map(c => `<option ${c.nom === choisie ? 'selected' : ''}>${esc(c.nom)}</option>`).join('');
}
function vueRegistre() {
  const f = E.filtres;
  const s = semaineCourante(); const C = cats();
  const q = (f.rq || '').toLowerCase();
  let mv = (f.rtout ? E.mouvements : s.mv).slice();
  if (f.rcat) mv = mv.filter(m => m.categorie === f.rcat);
  if (q) mv = mv.filter(m => (m.libelle + ' ' + m.tiers + ' ' + m.categorie).toLowerCase().includes(q));
  mv.sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  const totR = mv.filter(m => C[m.categorie]?.sens === 'recette').reduce((a, m) => a + m.montant, 0);
  const totD = mv.filter(m => C[m.categorie]?.sens === 'depense').reduce((a, m) => a + m.montant, 0);
  const totA = mv.filter(m => C[m.categorie]?.sens === 'ajustement').reduce((a, m) => a + C[m.categorie].signe * m.montant, 0);
  const nbA = mv.filter(m => C[m.categorie]?.sens === 'ajustement').length;
  return `
  <div class="grille g2">
    <div class="panneau"><div class="panneau-tete"><h3>Nouvelle recette</h3><p class="sous">amendes, dons, frappe de monnaie…</p></div>${formMouvement('recette')}</div>
    <div class="panneau"><div class="panneau-tete"><h3>Nouvelle dépense</h3><p class="sous">nourriture, équipements, dépenses diverses…</p></div>${formMouvement('depense')}</div>
  </div>
  <div class="panneau">
    <div class="panneau-tete"><h3>Écritures</h3>
      <div class="filtres actions">
        <input type="search" placeholder="Rechercher…" data-filtre="rq" value="${esc(f.rq || '')}">
        <select data-filtre="rcat"><option value="">Toutes catégories</option><optgroup label="Recettes">${optionsCategories('recette', f.rcat)}</optgroup><optgroup label="Dépenses">${optionsCategories('depense', f.rcat)}</optgroup><optgroup label="Ajustements">${optionsCategories('ajustement', f.rcat)}</optgroup></select>
        <label><input type="checkbox" data-filtre="rtout" ${f.rtout ? 'checked' : ''}> Toutes les semaines</label>
      </div>
    </div>
    <div class="tableau-conteneur"><table>
      <thead><tr><th>Date</th><th>Catégorie</th><th>Libellé</th><th>Tiers</th><th class="num">Recette</th><th class="num">Dépense</th><th>Par</th><th></th></tr></thead>
      <tbody>${mv.map(m => { const c = C[m.categorie] || {}; const aj = c.sens === 'ajustement'; const r = c.sens === 'recette' || (aj && c.signe > 0); return `<tr class="${aj ? 'ajustement' : ''}">
        <td>${fDate(m.date)}</td><td><span class="etiquette ${aj ? 'ajust' : r ? '' : 'or'}">${aj ? '⚖ ' : ''}${esc(m.categorie)}</span>${m.sousCategorie ? `<div class="muet petit">${esc(m.sousCategorie)}</div>` : ''}</td>
        <td>${aj ? '<span class="muet petit">Motif : </span>' : ''}${esc(m.libelle)}${m.quantite ? `<div class="muet petit">${esc(m.quantite)} × ${S(m.prixUnitaire)}</div>` : ''}</td><td>${esc(m.tiers)}</td>
        <td class="num positif">${r ? S(m.montant) : ''}</td><td class="num negatif">${r ? '' : S(m.montant)}</td>
        <td class="muet petit">${esc(m.auteur)}</td>
        <td class="actions-ligne">${boutonAnnuler([m])}</td></tr>`; }).join('') || `<tr><td colspan="8" class="vide">Aucune écriture.</td></tr>`}
      ${mv.length ? `<tr class="total"><td colspan="4">Total des recettes et dépenses (${mv.length - nbA} écritures)</td><td class="num">${S(totR)}</td><td class="num">${S(totD)}</td><td colspan="2"></td></tr>` : ''}
      ${nbA ? `<tr class="total"><td colspan="4">Ajustements de trésorerie (${nbA}), hors bénéfice</td><td class="num">${totA >= 0 ? '+ ' + S(totA) : ''}</td><td class="num">${totA < 0 ? '− ' + S(-totA) : ''}</td><td colspan="2"></td></tr>` : ''}</tbody>
    </table></div>
  </div>`;
}
function formMouvement(sens) {
  const p = sens === 'recette' ? 'r' : 'd';
  const def = E.aujourdhui >= E.semaineSel && E.aujourdhui <= plusJours(E.semaineSel, 6) ? E.aujourdhui : E.semaineSel;
  return `<div class="formulaire" id="f-${p}">
    <label>Catégorie<select name="categorie" data-sous="${p}">${optionsCategories(sens)}</select></label>
    <label class="sous-cat" hidden>Sous-catégorie<select name="sousCategorie"></select></label>
    <label>Date<input type="date" name="date" value="${def}"></label>
    <label class="large">Libellé<input name="libelle" maxlength="200" placeholder="${sens === 'recette' ? 'ex. Amende pour rixe à la taverne' : 'ex. Tonneaux d\'hydromel pour le banquet'}"></label>
    <label>${sens === 'recette' ? 'Payeur' : 'Fournisseur'}<input name="tiers" maxlength="120"></label>
    ${sens === 'depense' ? `<label>Quantité<input type="number" step="any" min="0" name="quantite"></label><label>Prix unitaire (S)<input type="number" step="any" min="0" name="prixUnitaire"></label>` : ''}
    <label>Montant (S)<input type="number" step="any" min="0" name="montant" ${sens === 'depense' ? 'placeholder="ou quantité × prix"' : ''}></label>
    <button class="bouton ${sens === 'recette' ? 'bouton-bleu' : 'bouton-rouge'}" data-a="ajouterMv" data-f="${p}">Inscrire la ${sens === 'recette' ? 'recette' : 'dépense'}</button>
  </div>`;
}
APRES.registre = () => {
  $$('[data-sous]').forEach(sel => {
    const maj = () => {
      const c = E.categories.depenses.find(x => x.nom === sel.value);
      const lab = $('.sous-cat', sel.closest('.formulaire'));
      lab.hidden = !(c && c.sous);
      $('select', lab).innerHTML = c && c.sous ? c.sous.map(s => `<option>${esc(s)}</option>`).join('') : '';
    };
    sel.addEventListener('change', maj); maj();
  });
  $$('#f-d [name=quantite], #f-d [name=prixUnitaire]').forEach(i => i.addEventListener('input', () => {
    const q = num($('#f-d [name=quantite]').value), p = num($('#f-d [name=prixUnitaire]').value);
    if (q && p) $('#f-d [name=montant]').value = Math.round(q * p * 100) / 100;
  }));
};
ACTIONS_UI.ajouterMv = async (d) => {
  const f = $('#f-' + d.f); const v = (n) => { const e = $(`[name=${n}]`, f); return e && !e.closest('[hidden]') ? e.value : ''; };
  const mouvement = { categorie: v('categorie'), sousCategorie: v('sousCategorie'), date: v('date'), libelle: v('libelle'), tiers: v('tiers'), quantite: v('quantite'), prixUnitaire: v('prixUnitaire'), montant: v('montant') };
  if (!(num(mouvement.montant) > 0) && !(num(mouvement.quantite) > 0 && num(mouvement.prixUnitaire) > 0)) return toast('Indiquez un montant.', true);
  const r = await agir('ajouterMouvement', { mouvement }, (r) => `${r.mouvement.categorie} : ${S(r.mouvement.montant)} inscrits.`);
  if (r) { ajouterMv(r.mouvement); afficher(); }
};

/* ---------- Sujétion ---------- */
function vueSujetion() {
  const f = E.filtres; const q = (f.sq || '').toLowerCase();
  let l = E.sujets.slice();
  if (q) l = l.filter(s => (s.nom + ' ' + s.note + ' ' + s.metier + ' ' + s.race).toLowerCase().includes(q));
  if (f.smaison) l = l.filter(s => s.maison === f.smaison);
  if (f.sstatut) l = l.filter(s => s.statut === f.sstatut);
  if (f.sretard) l = l.filter(s => !exonere(s) && etatEcheance(s.dernierPointage, true).retard);
  l.sort((a, b) => (!a.maison - !b.maison) || a.maison.localeCompare(b.maison) || a.nom.localeCompare(b.nom));
  const dus = E.sujets.filter(s => !exonere(s));
  const retard = dus.filter(s => etatEcheance(s.dernierPointage, true).retard);
  const encaisse = semaineCourante().rec['Sujétion'] || 0;
  const maisons = Array.from(new Set(E.sujets.map(s => s.maison).filter(Boolean))).sort();
  let groupe = null;
  const lignes = l.map(s => {
    const exo = exonere(s); const e = etatEcheance(s.dernierPointage, !exo);
    const tags = [['noble', 'Noble'], ['chevalier', 'Chevalier'], ['pretre', 'Prêtre'], ['garde', 'Garde'], ['chateau', 'Château'], ['cour', 'Cour'], ['conseil', 'Conseil']].filter(([k]) => s[k]).map(([, t]) => `<span class="etiquette or">${t}</span>`).join('') +
      (s.employeur ? `<span class="etiquette">⚒ ${esc((E.commerces.find(c => c.id === s.employeur) || {}).nom || '?')}</span>` : '');
    const g = s.maison !== groupe ? `<tr class="groupe"><td colspan="8">${esc(s.maison || 'Sans maison')}</td></tr>` : ''; groupe = s.maison;
    return g + `<tr><td><b>${esc(s.nom)}</b><div class="muet petit">${esc(s.note)}</div></td><td>${esc(s.race)}</td><td>${esc(s.metier)}</td><td>${tags}</td>
      <td>${badge(s.statut === 'Actif' ? 'bon' : 'neutre', s.statut)}</td>
      <td class="num">${exo ? '<span class="muet">exempté</span>' : S(E.reglages.censSujet)}</td>
      <td>${badge(e.c, e.t)}${s.dernierPointage ? `<div class="muet petit">pointé le ${fDate(s.dernierPointage)}</div>` : ''}</td>
      <td class="actions-ligne">${boutonAnnuler(pointageAnnulable(s, 'Sujétion'), 'Annuler le pointage')}${exo ? '' : `<button class="bouton bouton-petit bouton-bleu" data-a="pointer" data-table="Sujets" data-id="${s.id}">Pointer</button>`}
        <button class="bouton bouton-petit" data-a="editer" data-table="Sujets" data-id="${s.id}">Modifier</button></td></tr>`;
  }).join('');
  return `
  <div class="grille g4">
    <div class="tuile givre"><small>Sujets recensés</small><strong>${E.sujets.length}</strong><span>${E.sujets.filter(s => s.statut === 'Actif').length} actifs</span></div>
    <div class="tuile bleu"><small>Sujets redevables</small><strong>${dus.length}</strong><span>cens de ${S(E.reglages.censSujet)} / semaine</span></div>
    <div class="tuile or"><small>Cens attendu / semaine</small><strong>${S(dus.length * E.reglages.censSujet)}</strong><span>encaissé cette semaine : ${S(encaisse)}</span></div>
    <div class="tuile rouge"><small>En retard</small><strong>${retard.length}</strong><span>soit ${S(retard.length * E.reglages.censSujet)} à réclamer</span></div>
  </div>
  <div class="panneau">
    <div class="panneau-tete"><h3>Recensement</h3>
      <div class="filtres actions">
        <input type="search" placeholder="Nom, rang, métier…" data-filtre="sq" value="${esc(f.sq || '')}">
        <select data-filtre="smaison"><option value="">Toutes les maisons</option>${maisons.map(m => `<option ${m === f.smaison ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
        <select data-filtre="sstatut"><option value="">Tous statuts</option>${['Actif', 'Cour', 'Suspendu', 'Parti'].map(m => `<option ${m === f.sstatut ? 'selected' : ''}>${m}</option>`).join('')}</select>
        <label><input type="checkbox" data-filtre="sretard" ${f.sretard ? 'checked' : ''}> En retard seulement</label>
        <button class="bouton bouton-or" data-a="nouveau" data-table="Sujets" data-defaut='{"statut":"Actif"}'>+ Nouveau sujet</button>
      </div>
    </div>
    <p class="sous petit">Exemptés de cens : nobles, prêtres, gardes de Bruma, gens du château et de la cour, et tout sujet non actif. « Pointer » encaisse le cens à la date du jour et l'inscrit au registre.</p>
    <div class="tableau-conteneur"><table>
      <thead><tr><th>Sujet</th><th>Race</th><th>Métier</th><th>Qualités</th><th>Statut</th><th class="num">Cens</th><th>Échéance</th><th></th></tr></thead>
      <tbody>${lignes || '<tr><td colspan="8" class="vide">Aucun sujet ne correspond.</td></tr>'}</tbody></table></div>
    <p class="compteur">${l.length} sujet(s) affiché(s)</p>
  </div>`;
}
ACTIONS_UI.pointer = async (d) => {
  const liste = d.table === 'Tonneaux' ? E.tonneaux : E.sujets;
  const x = liste.find(y => y.id === d.id);
  const montant = d.table === 'Tonneaux' ? num(x.cens) : E.reglages.censSujet;
  const date = await dialogue({ titre: 'Encaisser le cens', valider: `Encaisser ${S(montant)}`,
    corps: `<p>${esc(d.table === 'Tonneaux' ? `${x.code} — ${x.occupant}` : x.nom)} paie son cens de <b>${S(montant)}</b>.</p><div class="formulaire"><label>Date du paiement<input type="date" name="date" value="${E.aujourdhui}"></label></div>`,
    lire: f => f.elements.date.value });
  if (!date) return;
  const r = await agir('pointer', { table: d.table, id: d.id, date }, `Cens encaissé : ${S(montant)}.`);
  if (!r) return;
  Object.assign(x, r.ligne); ajouterMv(r.mouvement); afficher();
};

/* ---------- Tonneaux ---------- */
function vueTonneaux() {
  const occ = E.tonneaux.filter(t => t.occupant && t.statut !== 'Parti');
  const retard = occ.filter(t => num(t.cens) > 0 && etatEcheance(t.dernierPointage, true).retard);
  let groupe = null;
  const lignes = E.tonneaux.map(t => {
    const du = !!t.occupant && t.statut !== 'Parti' && num(t.cens) > 0;
    const e = t.occupant ? etatEcheance(t.dernierPointage, du) : { c: 'neutre', t: 'Libre' };
    const g = t.zone !== groupe ? `<tr class="groupe"><td colspan="7">${esc(t.zone)}</td></tr>` : ''; groupe = t.zone;
    return g + `<tr><td><b>${esc(t.code)}</b></td><td>${t.occupant ? esc(t.occupant) : '<span class="muet">— libre —</span>'}<div class="muet petit">${esc(t.race)}</div></td><td>${esc(t.lieu)}</td>
      <td class="num">${S(t.cens)}</td><td>${t.statut === 'Oui' ? badge('alerte', 'Retard toléré') : t.statut === 'Parti' ? badge('neutre', 'Parti') : ''}</td>
      <td>${badge(e.c, e.t)}${t.dernierPointage ? `<div class="muet petit">pointé le ${fDate(t.dernierPointage)}</div>` : ''}</td>
      <td class="actions-ligne">${boutonAnnuler(pointageAnnulable(t, 'Tonneaux'), 'Annuler le pointage')}${du ? `<button class="bouton bouton-petit bouton-bleu" data-a="pointer" data-table="Tonneaux" data-id="${t.id}">Pointer</button>` : ''}
      <button class="bouton bouton-petit" data-a="editer" data-table="Tonneaux" data-id="${t.id}">Modifier</button></td></tr>`;
  }).join('');
  return `
  <div class="grille g4">
    <div class="tuile givre"><small>Emplacements</small><strong>${E.tonneaux.length}</strong><span>${E.tonneaux.length - occ.length} libres</span></div>
    <div class="tuile bleu"><small>Occupés</small><strong>${occ.length}</strong><span>cens attendu ${S(occ.reduce((a, t) => a + num(t.cens), 0))}</span></div>
    <div class="tuile or"><small>Encaissé cette semaine</small><strong>${S(semaineCourante().rec['Tonneaux'] || 0)}</strong><span>&nbsp;</span></div>
    <div class="tuile rouge"><small>En retard</small><strong>${retard.length}</strong><span>${S(retard.reduce((a, t) => a + num(t.cens), 0))} à réclamer</span></div>
  </div>
  <div class="panneau">
    <div class="panneau-tete"><h3>Emplacements de marché</h3><div class="actions"><button class="bouton bouton-or" data-a="nouveau" data-table="Tonneaux" data-defaut='{"cens":${E.reglages.censTonneau},"statut":"Non"}'>+ Nouvel emplacement</button></div></div>
    <div class="tableau-conteneur"><table><thead><tr><th>Empl.</th><th>Occupant</th><th>Lieu</th><th class="num">Cens</th><th>Retard</th><th>Échéance</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>
  </div>`;
}

/* ---------- Loyers ---------- */
function vueLoyers() {
  let groupe = null; let attendu = 0, fictif = 0;
  const lignes = E.parcelles.map(p => {
    const l = loyerSemaine(p); const payes = payeCetteSemaine(p.id);
    if (p.statut === 'Occupé') attendu += l;
    fictif += num(p.loyerFictifJour) * 7;
    const etat = p.statut === 'Vacant' ? badge('neutre', 'Vacant') : p.statut === 'À vérifier' && !payes.length ? '' : payes.length ? badge('bon', 'Payé ' + S(payes.reduce((a, m) => a + m.montant, 0))) : l > 0 ? badge('alerte', 'À encaisser') : badge('neutre', 'Gratuit');
    const g = p.zone !== groupe ? `<tr class="groupe"><td colspan="7">${esc(p.zone)}</td></tr>` : ''; groupe = p.zone;
    return g + `<tr><td><b>${esc(p.type || '—')}</b><div class="muet petit">${esc(p.batimentId)}</div></td><td>${esc(p.quartier)}</td><td>${esc(p.occupant)}${p.note ? `<div class="muet petit">${esc(p.note)}</div>` : ''}</td>
      <td>${esc(p.usage)}</td><td class="num">${l > 0 ? S(l) : '—'}<div class="muet petit">${num(p.loyerFixe) > 0 ? 'loyer fixe' : num(p.taxeJour) > 0 ? S(p.taxeJour) + ' / jour' : ''}</div></td>
      <td>${etat}${p.statut === 'À vérifier' ? ' ' + badge('alerte', 'Statut à vérifier') : ''}</td>
      <td class="actions-ligne">${boutonAnnuler(payes)}${l > 0 && p.statut === 'Occupé' && !payes.length ? `<button class="bouton bouton-petit bouton-bleu" data-a="loyer" data-id="${p.id}">Encaisser</button>` : ''}
      <button class="bouton bouton-petit" data-a="editer" data-table="Parcelles" data-id="${p.id}">Modifier</button></td></tr>`;
  }).join('');
  const enc = semaineCourante().rec['Loyers'] || 0;
  return `
  <div class="grille g4">
    <div class="tuile givre"><small>Parcelles</small><strong>${E.parcelles.length}</strong><span>${E.parcelles.filter(p => p.statut === 'Vacant').length} vacantes</span></div>
    <div class="tuile bleu"><small>Loyers attendus / semaine</small><strong>${S(attendu)}</strong><span>parcelles occupées</span></div>
    <div class="tuile or"><small>Encaissé cette semaine</small><strong>${S(enc)}</strong><span>reste ${S(Math.max(0, attendu - enc))}</span></div>
    <div class="tuile rouge"><small>Loyers fictifs / semaine</small><strong>${S(fictif)}</strong><span>valeur théorique du parc</span></div>
  </div>
  <div class="panneau">
    <div class="panneau-tete"><h3>Recensement des parcelles</h3><div class="actions"><button class="bouton bouton-or" data-a="nouveau" data-table="Parcelles" data-defaut='{"statut":"Occupé","usage":"Habitation"}'>+ Nouvelle parcelle</button></div></div>
    <div class="tableau-conteneur"><table><thead><tr><th>Bâtiment</th><th>Emplacement</th><th>Occupant</th><th>Type</th><th class="num">Loyer / sem.</th><th>Semaine</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>
  </div>`;
}
ACTIONS_UI.loyer = async (d) => {
  const p = E.parcelles.find(x => x.id === d.id);
  const v = await dialogue({ titre: 'Encaisser un loyer', valider: 'Encaisser',
    corps: `<p>${esc(p.occupant || p.batimentId)} — ${esc(p.quartier)}</p><div class="formulaire"><label>Montant (S)<input type="number" step="any" min="0" name="montant" value="${loyerSemaine(p)}"></label><label>Date<input type="date" name="date" value="${E.aujourdhui}"></label></div>`,
    lire: f => ({ montant: num(f.elements.montant.value), date: f.elements.date.value }) });
  if (!v) return;
  const r = await agir('encaisserLoyer', { id: p.id, montant: v.montant, date: v.date }, `Loyer encaissé : ${S(v.montant)}.`);
  if (r) { ajouterMv(r.mouvement); afficher(); }
};

/* ---------- Patentes ---------- */
function vuePatentes() {
  const r = E.reglages;
  const lignes = E.commerces.map(c => {
    const payes = payeCetteSemaine(c.id);
    const red = [c.donation && 'Donation', c.evenement && 'Événement', c.privilege && 'Privilège'].filter(Boolean).map(t => `<span class="etiquette or">${t}</span>`).join('');
    return `<tr><td><b>${esc(c.nom)}</b><div class="muet petit">${esc(c.nature)}</div></td><td>${c.secteur ? esc(c.secteur) : badge('alerte', 'Secteur à définir')}</td>
      <td class="num">${S(num(r.agrements[c.secteur]))}</td><td class="num">${esc(c.employes || 0)}${employesAuRegistre(c).length ? `<div class="muet petit">dont ${employesAuRegistre(c).length} au registre</div>` : ''}</td><td>${red}</td>
      <td>${!c.actif ? badge('neutre', 'Fermé') : payes.length ? badge('bon', 'Payée ' + S(payes.reduce((a, m) => a + m.montant, 0))) : badge('alerte', 'Non payée')}</td>
      <td class="actions-ligne">${boutonAnnuler(payes)}${c.actif && !payes.length ? `<button class="bouton bouton-petit bouton-bleu" data-a="patente" data-id="${c.id}">Encaisser</button>` : ''}
      <button class="bouton bouton-petit" data-a="employes" data-id="${c.id}">Employés</button>
      <button class="bouton bouton-petit" data-a="editer" data-table="Commerces" data-id="${c.id}">Modifier</button></td></tr>`;
  }).join('');
  const bar = r.bareme.map(([h, t], i) => { const bas = i ? r.bareme[i - 1][0] : 0; return `<tr><td>${h === null ? `${nf.format(bas + 1)} et plus` : `${nf.format(i ? bas + 1 : 0)} à ${nf.format(h)}`}</td><td class="num">${t * 100} %</td></tr>`; }).join('');
  const enc = semaineCourante().rec['Patentes'] || 0;
  return `
    <div class="panneau">
      <div class="panneau-tete"><h3>Registre des patentes</h3><p class="sous">encaissé cette semaine : ${S(enc)}</p><div class="actions"><button class="bouton bouton-or" data-a="nouveau" data-table="Commerces" data-defaut='{"actif":true,"secteur":"Artisanat"}'>+ Nouveau commerce</button></div></div>
      <div class="tableau-conteneur"><table><thead><tr><th>Commerce</th><th>Secteur</th><th class="num">Agrément</th><th class="num">Employés</th><th>Réductions</th><th>Cette semaine</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>
    </div>
    <div class="grille g2">
      <div class="panneau"><div class="panneau-tete"><h3>Barème de la taille</h3><p class="sous">progressif sur le bénéfice déclaré</p></div>
        <div class="tableau-conteneur"><table><thead><tr><th>Tranche (S)</th><th class="num">Taux</th></tr></thead><tbody>${bar}</tbody></table></div></div>
      <div class="panneau"><div class="panneau-tete"><h3>Agrément par secteur</h3></div>
        <div class="tableau-conteneur"><table><tbody>${Object.entries(r.agrements).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${S(v)}</td></tr>`).join('')}</tbody></table></div>
        <p class="sous petit">Patente brute = taille + agrément. Réductions en cascade : donation −${r.reducDonation * 100} %, événement −${r.reducEvenement * 100} %, privilège −${r.reducPrivilege * 100} %. S'y ajoute la sujétion des employés (${S(r.sujetionEmploye)} par employé).</p></div>
    </div>`;
}
function detailPatente(k) {
  const l = (a, b, cls = '') => `<div class="l ${cls}"><span>${a}</span><span>${b}</span></div>`;
  return l('Taille (barème)', S(k.taille)) + l('Agrément', S(k.agrement)) + l('Patente brute', S(k.brut)) +
    (k.donation ? l('Donation', '− ' + S(k.donation)) : '') + (k.evenement ? l('Événement', '− ' + S(k.evenement)) : '') + (k.privilege ? l('Privilège', '− ' + S(k.privilege)) : '') +
    l('Patente nette', S(k.net)) +
    (k.inscrits.length ? l(`Cens des employés au registre (${k.aPointer.length} pointé${k.aPointer.length > 1 ? 's' : ''})`, S(k.sujetionRegistre)) : '') +
    (k.aPointer.length ? `<div class="muet petit">${k.aPointer.map(sj => esc(sj.nom)).join(', ')}</div>` : '') +
    (k.dejaAJour.length ? `<div class="muet petit">Déjà à jour cette semaine, non comptés : ${k.dejaAJour.map(sj => esc(sj.nom)).join(', ')}</div>` : '') +
    (k.exemptes.length ? `<div class="muet petit">Exemptés : ${k.exemptes.map(sj => esc(sj.nom)).join(', ')}</div>` : '') +
    (k.horsRegistre ? l(`Sujétion des employés hors registre (${k.horsRegistre})`, S(k.sujetionHors)) : '') +
    l('Total à réclamer', S(k.total), 'total');
}
ACTIONS_UI.patente = async (d) => {
  const c = E.commerces.find(x => x.id === d.id);
  const v = await dialogue({ titre: 'Patente — ' + c.nom, valider: 'Encaisser la patente',
    corps: `<div class="formulaire"><label>Bénéfice déclaré de la semaine (S)<input type="number" step="any" min="0" name="benefice" value="0"></label><label>Date<input type="date" name="date" value="${E.aujourdhui}"></label></div><div class="calcul" id="calc">${detailPatente(calculPatente(c, 0))}</div>`,
    auMontage: f => {
      const maj = () => { $('#calc').innerHTML = detailPatente(calculPatente(c, num(f.elements.benefice.value), f.elements.date.value)); };
      f.elements.benefice.addEventListener('input', maj); f.elements.date.addEventListener('change', maj);
    },
    lire: f => ({ benefice: num(f.elements.benefice.value), date: f.elements.date.value }) });
  if (!v) return;
  const r = await agir('encaisserPatente', { id: c.id, benefice: v.benefice, date: v.date },
    (r) => `Patente encaissée : ${S(r.calcul.total)}${r.sujetion.length ? ` (dont ${r.sujetion.length} cens pointé${r.sujetion.length > 1 ? 's' : ''} au registre)` : ''}.`);
  if (r) { await charger(); afficher(); }
};
ACTIONS_UI.employes = async (d) => {
  const c = E.commerces.find(x => x.id === d.id);
  const liste = E.sujets.slice().sort((a, b) => (b.employeur === c.id) - (a.employeur === c.id) || a.nom.localeCompare(b.nom));
  const autre = (sj) => sj.employeur && sj.employeur !== c.id ? E.commerces.find(x => x.id === sj.employeur) : null;
  const ids = await dialogue({ titre: 'Employés — ' + c.nom, valider: 'Enregistrer',
    corps: `<p class="sous">Cochez les sujets du registre qui travaillent pour ce commerce. Quand la patente est encaissée, leur cens est pointé automatiquement.</p>
      <input type="search" id="emp-q" placeholder="Rechercher un sujet…">
      <div class="liste-emp">${liste.map(sj => { const a = autre(sj); return `<label class="case-emp" data-nom="${esc((sj.nom + ' ' + sj.metier + ' ' + sj.maison).toLowerCase())}"><input type="checkbox" value="${esc(sj.id)}" ${sj.employeur === c.id ? 'checked' : ''}> <span><b>${esc(sj.nom)}</b> <span class="muet petit">${esc(sj.metier)}${sj.maison ? ' · ' + esc(sj.maison) : ''}${exonere(sj) ? ' · exempté' : ''}${a ? ' · employé chez ' + esc(a.nom) : ''}</span></span></label>`; }).join('')}</div>`,
    auMontage: f => { $('#emp-q', f).addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); $$('.case-emp', f).forEach(l => { l.hidden = q && !l.dataset.nom.includes(q); }); }); },
    lire: f => $$('.case-emp input:checked', f).map(i => i.value) });
  if (!ids) return;
  const r = await agir('lierEmployes', { id: c.id, ids }, `${ids.length} employé(s) au registre pour ${c.nom}.`);
  if (r) { E.sujets = r.sujets; afficher(); }
};

/* ---------- Salaires ---------- */
function vueSalaires() {
  const bloc = (corps, titre) => {
    const l = E.personnel.filter(p => p.corps === corps);
    let total = 0, paye = 0, reste = 0;
    const tousPayes = [];
    const lignes = l.map(p => {
      const du = num(p.solde) * (corps === 'Garde' ? num(p.nombre) : 1);
      const pm = payeCetteSemaine(p.id); const vers = pm.reduce((a, m) => a + m.montant, 0); tousPayes.push(...pm);
      if (!p.suspendu) { total += du; paye += vers; if (!pm.length) reste += du; }
      const etat = p.suspendu ? badge('neutre', 'Suspendu') : pm.length ? badge('bon', 'Payé') : du > 0 ? badge('alerte', 'Non payé') : badge('neutre', 'Sans solde');
      return `<tr><td><b>${esc(p.nom || p.fonction)}</b>${p.nom ? `<div class="muet petit">${esc(p.fonction)}</div>` : ''}</td>
        ${corps === 'Garde' ? `<td class="num">${esc(p.nombre)}</td>` : ''}<td class="num">${S(p.solde)}</td><td class="num">${S(du)}</td><td>${etat}</td>
        <td class="actions-ligne">${boutonAnnuler(pm)}${!p.suspendu && !pm.length && du > 0 ? `<button class="bouton bouton-petit bouton-rouge" data-a="payer" data-id="${p.id}">Payer</button>` : ''}
        <button class="bouton bouton-petit" data-a="editer" data-table="Personnel" data-id="${p.id}">Modifier</button></td></tr>`;
    }).join('');
    return `<div class="panneau"><div class="panneau-tete"><h3>${titre}</h3><p class="sous">dû ${S(total)} · payé ${S(paye)} · reste ${S(reste)}</p>
      <div class="actions">${boutonAnnuler(tousPayes, 'Annuler les paiements de la semaine')}<button class="bouton bouton-rouge" data-a="payerTous" data-corps="${corps}" ${reste > 0 ? '' : 'disabled'}>Payer tout le reste (${S(reste)})</button>
      <button class="bouton bouton-or" data-a="nouveau" data-table="Personnel" data-defaut='{"corps":"${corps}","nombre":1}'>+ Ajouter</button></div></div>
      <div class="tableau-conteneur"><table><thead><tr><th>${corps === 'Garde' ? 'Grade' : 'Nom'}</th>${corps === 'Garde' ? '<th class="num">Effectif</th>' : ''}<th class="num">Solde</th><th class="num">Dû / sem.</th><th>Cette semaine</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div></div>`;
  };
  return `<p class="sous">Les paiements s'inscrivent dans la semaine choisie en haut à droite. Un salaire suspendu n'est ni dû ni payé.</p>
    <div class="grille">${bloc('Garde', 'Garde de Bruma')}${bloc('Cour', 'Cour du comté')}</div>`;
}
const dateDansSemaine = () => (E.aujourdhui >= E.semaineSel && E.aujourdhui <= plusJours(E.semaineSel, 6)) ? E.aujourdhui : E.semaineSel;
ACTIONS_UI.payer = async (d) => {
  const p = E.personnel.find(x => x.id === d.id);
  const du = num(p.solde) * (p.corps === 'Garde' ? num(p.nombre) : 1);
  if (!await confirmer('Payer un salaire', `Verser <b>${S(du)}</b> à ${esc(p.nom || p.fonction)} ?`, 'Payer', 'bouton-rouge')) return;
  const r = await agir('payerSalaire', { id: p.id, date: dateDansSemaine() }, `Salaire versé : ${S(du)}.`);
  if (r) { ajouterMv(r.mouvement); afficher(); }
};
ACTIONS_UI.payerTous = async (d) => {
  if (!await confirmer('Payer les salaires', `Verser tous les salaires restant dus (${d.corps === 'Garde' ? 'garde' : 'cour'}) pour la semaine du ${fDate(E.semaineSel)} ?`, 'Tout payer', 'bouton-rouge')) return;
  const r = await agir('payerTousSalaires', { corps: d.corps, date: dateDansSemaine() }, (r) => `${r.nombre} salaire(s) versé(s) : ${S(r.total)}.`);
  if (r) { await charger(); afficher(); }
};

/* ---------- Compagnie orientale ---------- */
function vueContrats() {
  const cartes = E.contrats.map(c => {
    const cout = coutContrat(c); const ben = num(c.recompense) - cout;
    const mv = E.mouvements.filter(m => m.source === c.id);
    const mvRecu = mv.filter(m => m.categorie === 'Compagnie orientale'), mvAchats = mv.filter(m => m.categorie === 'Dépense compagnie orientale');
    const recu = mvRecu.reduce((a, m) => a + m.montant, 0);
    const achats = mvAchats.reduce((a, m) => a + m.montant, 0);
    const prixManquant = (c.lignes || []).some(l => !num(l.prixUnitaire));
    const etat = c.decision === 'Accepté' ? badge('bon', 'Accepté') : c.decision === 'Refusé' ? badge('grave', 'Refusé') : badge('alerte', 'En attente');
    return `<div class="contrat"><div class="panneau-tete"><h4>${esc(c.nom)}</h4><div class="actions">${etat}${c.termine ? badge('bon', 'Terminé') : ''}</div></div>
      <div class="tableau-conteneur"><table><thead><tr><th>Produit</th><th class="num">Qté</th><th class="num">Prix u.</th><th class="num">Coût</th></tr></thead><tbody>
      ${(c.lignes || []).map(l => `<tr><td>${esc(l.produit)}</td><td class="num">${nf.format(num(l.quantite))}</td><td class="num">${num(l.prixUnitaire) ? S(l.prixUnitaire) : '<span class="muet">à fixer</span>'}</td><td class="num">${S(num(l.quantite) * num(l.prixUnitaire))}</td></tr>`).join('')}
      ${num(c.depenseSupp) ? `<tr><td colspan="3">Dépense supplémentaire</td><td class="num">${S(c.depenseSupp)}</td></tr>` : ''}</tbody></table></div>
      <div class="chiffres"><div><small>Récompense</small><strong>${S(c.recompense)}</strong></div><div><small>Coût prévu</small><strong>${prixManquant ? '?' : S(cout)}</strong></div>
        <div><small>Bénéfice</small><strong class="${ben >= 0 ? 'positif' : 'negatif'}">${prixManquant ? '?' : S(ben)}</strong></div><div><small>Marge</small><strong>${prixManquant || !num(c.recompense) ? '?' : Math.round(ben / num(c.recompense) * 100) + ' %'}</strong></div></div>
      <p class="sous petit">Encaissé : ${S(recu)} · Achats payés : ${S(achats)}</p>
      <div class="bas">
        <button class="bouton bouton-petit" data-a="editerContrat" data-id="${c.id}">Modifier</button>
        <button class="bouton bouton-petit bouton-rouge" data-a="contratMv" data-type="achats" data-id="${c.id}" ${c.decision === 'Accepté' && !achats ? '' : 'disabled'}>Payer les achats</button>
        <button class="bouton bouton-petit bouton-bleu" data-a="contratMv" data-type="recompense" data-id="${c.id}" ${c.decision === 'Accepté' && !recu ? '' : 'disabled'}>Encaisser la récompense</button>
        ${boutonAnnuler(mvAchats, 'Annuler les achats')}${boutonAnnuler(mvRecu, 'Annuler l\'encaissement')}
      </div></div>`;
  }).join('');
  const acc = E.contrats.filter(c => c.decision === 'Accepté');
  return `
  <div class="grille g4">
    <div class="tuile givre"><small>Contrats</small><strong>${E.contrats.length}</strong><span>${acc.length} acceptés · ${E.contrats.filter(c => c.termine).length} terminés</span></div>
    <div class="tuile bleu"><small>Récompenses acceptées</small><strong>${S(acc.reduce((a, c) => a + num(c.recompense), 0))}</strong><span>&nbsp;</span></div>
    <div class="tuile rouge"><small>Coût prévu (acceptés)</small><strong>${S(acc.reduce((a, c) => a + coutContrat(c), 0))}</strong><span>&nbsp;</span></div>
    <div class="tuile or"><small>Cette semaine</small><strong>${S((semaineCourante().rec['Compagnie orientale'] || 0) - (semaineCourante().dep['Dépense compagnie orientale'] || 0))}</strong><span>recettes − achats</span></div>
  </div>
  <div class="panneau-tete"><h3>Contrats en cours</h3><div class="actions"><button class="bouton bouton-or" data-a="editerContrat">+ Nouveau contrat</button></div></div>
  <div class="grille g2">${cartes || '<p class="vide">Aucun contrat.</p>'}</div>`;
}
ACTIONS_UI.editerContrat = async (d) => {
  const c = d.id ? JSON.parse(JSON.stringify(E.contrats.find(x => x.id === d.id))) : { nom: '', recompense: 0, depenseSupp: 0, decision: 'En attente', termine: false, lignes: [] };
  const ligneHtml = (l) => `<div class="formulaire ligne-produit"><label>Produit<input name="p" value="${esc(l.produit)}" maxlength="120"></label><label>Quantité<input name="q" type="number" step="any" value="${esc(l.quantite)}"></label><label>Prix unitaire (S)<input name="u" type="number" step="any" value="${esc(l.prixUnitaire || '')}"></label></div>`;
  const v = await dialogue({ titre: d.id ? 'Modifier le contrat' : 'Nouveau contrat',
    corps: `<div class="formulaire"><label class="large">Client<input name="nom" value="${esc(c.nom)}" maxlength="200"></label>
      <label>Récompense (S)<input name="recompense" type="number" step="any" value="${esc(c.recompense)}"></label>
      <label>Dépense supplémentaire (S)<input name="depenseSupp" type="number" step="any" value="${esc(c.depenseSupp || '')}"></label>
      <label>Décision<select name="decision">${['En attente', 'Accepté', 'Refusé'].map(x => `<option ${x === c.decision ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="case"><input type="checkbox" name="termine" ${c.termine ? 'checked' : ''}> Terminé</label></div>
      <div id="lignes">${(c.lignes.length ? c.lignes : [{ produit: '', quantite: '', prixUnitaire: '' }]).map(ligneHtml).join('')}</div>
      <button type="button" class="bouton bouton-petit" id="ajout-ligne">+ Ajouter un produit</button>
      ${d.id ? `<button type="button" class="bouton bouton-petit bouton-rouge" id="suppr-contrat">Supprimer ce contrat</button>` : ''}`,
    auMontage: f => {
      $('#ajout-ligne', f).onclick = () => $('#lignes', f).insertAdjacentHTML('beforeend', ligneHtml({ produit: '', quantite: '', prixUnitaire: '' }));
      const s = $('#suppr-contrat', f); if (s) s.onclick = () => { $('#dialogue').close(); supprimer('Contrats', c.id, c.nom); };
    },
    lire: f => Object.assign(c, {
      nom: f.elements.nom.value.trim(), recompense: num(f.elements.recompense.value), depenseSupp: num(f.elements.depenseSupp.value),
      decision: f.elements.decision.value, termine: f.elements.termine.checked,
      lignes: $$('.ligne-produit', f).map(x => ({ produit: $('[name=p]', x).value.trim(), quantite: num($('[name=q]', x).value), prixUnitaire: num($('[name=u]', x).value) })).filter(l => l.produit)
    }) });
  if (!v) return;
  const r = await agir('enregistrer', { table: 'Contrats', ligne: v }, 'Contrat enregistré.');
  if (r) { if (d.id) E.contrats = E.contrats.map(x => x.id === d.id ? r.ligne : x); else E.contrats.push(r.ligne); afficher(); }
};
ACTIONS_UI.contratMv = async (d) => {
  const c = E.contrats.find(x => x.id === d.id);
  const rec = d.type === 'recompense';
  const v = await dialogue({ titre: rec ? 'Encaisser la récompense' : 'Payer les achats', valider: rec ? 'Encaisser' : 'Payer', classe: rec ? 'bouton-bleu' : 'bouton-rouge',
    corps: `<p>${esc(c.nom)}</p><div class="formulaire"><label>Montant (S)<input name="montant" type="number" step="any" value="${rec ? num(c.recompense) : coutContrat(c)}" ${rec ? 'readonly' : ''}></label><label>Date<input type="date" name="date" value="${E.aujourdhui}"></label></div>`,
    lire: f => ({ montant: num(f.elements.montant.value), date: f.elements.date.value }) });
  if (!v) return;
  const r = await agir('contratMouvement', { id: c.id, type: d.type, montant: v.montant, date: v.date }, (r) => `${r.mouvement.categorie} : ${S(r.mouvement.montant)}.`);
  if (r) { ajouterMv(r.mouvement); afficher(); }
};

/* ---------- Réglages ---------- */
function vueReglages() {
  const r = E.reglages;
  const admin = peut('admin');
  return `
  <div class="grille g2">
    ${admin ? `<div class="panneau"><div class="panneau-tete"><h3>Montants et taux</h3></div>
      <div class="formulaire" id="f-reg">
        <label>Cens de sujétion / semaine (S)<input name="censSujet" type="number" step="any" value="${r.censSujet}"></label>
        <label>Cens d'un tonneau (par défaut)<input name="censTonneau" type="number" step="any" value="${r.censTonneau}"></label>
        <label>Sujétion par employé (S)<input name="sujetionEmploye" type="number" step="any" value="${r.sujetionEmploye}"></label>
        <label>Taux impérial (%)<input name="tauxImperial" type="number" step="any" value="${r.tauxImperial * 100}"></label>
        <label>Réduction donation (%)<input name="reducDonation" type="number" step="any" value="${r.reducDonation * 100}"></label>
        <label>Réduction événement (%)<input name="reducEvenement" type="number" step="any" value="${r.reducEvenement * 100}"></label>
        <label>Réduction privilège (%)<input name="reducPrivilege" type="number" step="any" value="${r.reducPrivilege * 100}"></label>
        ${Object.keys(r.agrements).map(k => `<label>Agrément ${esc(k)} (S)<input data-agr="${esc(k)}" type="number" step="any" value="${r.agrements[k]}"></label>`).join('')}
        <button class="bouton bouton-or large" data-a="reglages">Enregistrer les réglages</button>
      </div></div>` : ''}
    <div class="grille">
      <div class="panneau"><div class="panneau-tete"><h3>Changer mon mot de passe</h3></div>
        <div class="formulaire" id="f-mdp">
          <label class="large">Mot de passe actuel<input name="ancien" type="password" autocomplete="current-password"></label>
          <label>Nouveau (10 caractères min., lettres et chiffres)<input name="nouveau" type="password" autocomplete="new-password" minlength="10"></label>
          <label>Confirmer<input name="conf" type="password" autocomplete="new-password"></label>
          <button class="bouton bouton-or large" data-a="mdp">Changer le mot de passe</button>
        </div></div>
      <div class="panneau"><div class="panneau-tete"><h3>Sécurité</h3></div>
        <ul class="liste">
          <li>${badge('bon', 'Session')}<span>Fermée automatiquement après 2 h d'inactivité, et à la fermeture de l'onglet.</span></li>
          <li>${badge('bon', 'Connexion')}<span>Bloquée 15 min après 5 essais ratés.</span></li>
          <li>${badge('bon', 'Données')}<span>Uniquement dans la feuille Google privée ; le site public ne contient aucun chiffre.</span></li>
        </ul></div>
    </div>
  </div>
  ${admin ? `<div class="panneau"><div class="panneau-tete"><h3>Journal des actions</h3><p class="sous">connexions, écritures, modifications</p><div class="actions"><button class="bouton" data-a="journal">Afficher les 300 dernières</button></div></div><div id="journal"></div></div>` : ''}`;
}
ACTIONS_UI.reglages = async () => {
  const f = $('#f-reg'); const v = n => num($(`[name=${n}]`, f).value);
  const reglages = { censSujet: v('censSujet'), censTonneau: v('censTonneau'), sujetionEmploye: v('sujetionEmploye'), tauxImperial: v('tauxImperial') / 100,
    reducDonation: v('reducDonation') / 100, reducEvenement: v('reducEvenement') / 100, reducPrivilege: v('reducPrivilege') / 100, agrements: {} };
  $$('[data-agr]', f).forEach(i => reglages.agrements[i.dataset.agr] = num(i.value));
  const r = await agir('majReglages', { reglages }, 'Réglages enregistrés.');
  if (r) { E.reglages = r.reglages; afficher(); }
};
ACTIONS_UI.mdp = async () => {
  const f = $('#f-mdp'); const g = n => $(`[name=${n}]`, f).value;
  if (g('nouveau') !== g('conf')) return toast('Les deux nouveaux mots de passe ne correspondent pas.', true);
  if (await agir('changerMdp', { ancien: g('ancien'), nouveau: g('nouveau') }, 'Mot de passe changé.')) $$('input', f).forEach(i => i.value = '');
};
ACTIONS_UI.journal = async () => {
  const r = await agir('journal');
  if (r) $('#journal').innerHTML = `<div class="tableau-conteneur"><table><thead><tr><th>Date</th><th>Compte</th><th>Action</th><th>Détail</th></tr></thead><tbody>${r.journal.map(j => `<tr><td class="muet">${esc(j.date)}</td><td>${esc(j.compte)}</td><td>${esc(j.action)}</td><td class="petit">${esc(j.detail)}</td></tr>`).join('')}</tbody></table></div>`;
};

/* ============================ Démarrage ============================ */
(async () => {
  if (!SERVEUR_URL) { const p = $('#c-erreur'); p.textContent = 'Site non relié au serveur : renseignez SERVEUR_URL dans config.js.'; p.hidden = false; }
  if (jeton) { try { await demarrer(); } catch (e) { fermerSession(); } }
})();
