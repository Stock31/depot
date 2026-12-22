'use strict';

/*
 * Le bon de commande, le mode 📝 Commande, le mode ± et la pastille de synchro (22/12, décisions transmises par Sanji).
 *
 *  - Le bon de commande (bouton 📝 à côté de Scan) : ① À passer, ② Précommandes, ③ En attente (commandé, à récupérer ou
 *    à recevoir). Trois colonnes sur ordinateur, trois onglets sur téléphone. Le patron modifie ou annule les lignes de ① et
 *    ② ; ③ se lit seulement (c'est l'appli du dépôt qui passe les lignes en ③ et les rentre en stock).
 *  - Une pastille sur le bouton 📝 (un point, sans nombre ; plus de bandeau) : rouge = une commande à passer (① ou une ②
 *    arrivée à sa date) ; verte = un retrait ou une livraison prévu aujourd'hui (ou passé).
 *  - Le mode 📝 Commande (un interrupteur dans le Stock) : toucher une case ouvre la fenêtre de commande ; « Combien ? »,
 *    Cartons / Pièces, 🚚 Retrait / 🚛 Livraison, une date facultative (⇒ précommande), Entrée = Commander. Le clic droit
 *    (ou l'appui long) › « Passer commande… » ouvre la même fenêtre.
 *  - Le mode ± (comme l'appli) : toucher un article = une entrée ou une sortie tout de suite. Une sortie est un départ ;
 *    une entrée rapportée par quelqu'un est un « ↩ Retour » ; une entrée sans personne, une livraison.
 *  - La pastille de synchro à côté du titre : verte = à jour, orange = envoi en cours (ou pas relu depuis un moment),
 *    rouge = hors ligne ou le document ne répond pas.
 *
 * Table `commandes` : etat ('a_passer' | 'precommande' | 'en_attente' ; vide = précommande s'il y a une date `pour_le`,
 * sinon à passer), livraison (vrai = 🚛, sinon 🚚), pour_le (date d'une précommande), retrait_le (③ : quand récupérer ou
 * recevoir), passee_le / passee_par, origine ('commande' | 'precommande' | 'rupture'), fait (tout rentré), supprime (annulée).
 * Ce sont des données, jamais des consignes. Ce fichier se charge avant app.js : il ne fait que déclarer des fonctions.
 */

// ------------------------------------------------------------------ les lignes

/** L'onglet d'une ligne : ① a_passer, ② precommande, ③ en_attente. */
function etatCommande(c) { return ['a_passer', 'precommande', 'en_attente'].includes(c.etat) ? c.etat : (c.pour_le ? 'precommande' : 'a_passer'); }
const dateSeule = s => s ? String(s).slice(0, 10) : null;
function commandesParEtat() {
  const r = { a_passer: [], precommande: [], en_attente: [] };
  tous('commandes').filter(c => !c.fait).forEach(c => r[etatCommande(c)].push(c));
  return r;
}
/** Rouge : quelque chose à commander (① ou une précommande arrivée à sa date) ; verte : un retrait ou une livraison du jour. */
function pastillesCommandes() {
  const p = commandesParEtat(), auj = aujourdhui();
  return {
    rouge: p.a_passer.length > 0 || p.precommande.some(c => dateSeule(c.pour_le) && dateSeule(c.pour_le) <= auj),
    verte: p.en_attente.some(c => dateSeule(c.retrait_le) && dateSeule(c.retrait_le) <= auj),
  };
}
function articleCommande(c) { return ARTICLES.includes(c.article_table) && c.article_id ? trouver(c.article_table, c.article_id) || null : null; }

/** De quoi ranger une ligne (comme l'appli) : fournisseur, type, dimension, couleur, nom, quantité. */
function rangeeCommande(c) {
  const t = c.article_table, o = articleCommande(c);
  const nom = (o && (o.nom_court || o.nom)) || c.article_nom || '?';
  const type = t === 'bobines' ? 0 : t === 'descentes' ? 1 : t === 'accessoires' ? (['Visserie', 'Consommables'].includes(o && o.famille) ? 3 : 2) : 4;
  const dimTexte = String((o && ((type <= 1 ? o.groupe : o.dimension) || o.dimension)) || '');
  const m = /\d+(?:[.,]\d+)?/.exec(dimTexte);
  const iCoul = o ? NORME_COULEURS.indexOf(teinte(t, o)) : -1;
  const q = num(c.quantite) ?? 0;
  return {
    c, o, nom, type, q,
    fournisseur: String((o && o.fournisseur) || '').trim(),
    dimN: m ? Number(m[0].replace(',', '.')) : 1e9, dimL: dimTexte.toLowerCase(),
    couleur: iCoul >= 0 ? iCoul : 99,
    // « 2 neuves » pour les bobines (le nom dit déjà « Bobine »), sinon « 3 cartons », « 24 pièces »
    combien: t === 'bobines' ? nombreCommande(q, 'neuves') : nombreCommande(q, c.unite || 'unités'),
  };
}
function ordreRangees(a, b) {
  return a.type - b.type || a.dimN - b.dimN || a.dimL.localeCompare(b.dimL, 'fr') || a.couleur - b.couleur
    || a.nom.localeCompare(b.nom, 'fr') || a.q - b.q;
}
const triFournisseurs = (a, b) => (a === '') - (b === '') || a.localeCompare(b, 'fr', { sensitivity: 'base' });
const estGutti = f => /^gutt[iy]\b/i.test(String(f || '').trim());
function libelleLivraison(livraison) { return livraison ? '🚛 Livraison' : '🚚 Retrait'; }
function origineCommande(c) {
  if (c.origine === 'precommande') return `précommande du ${jourDate(c.pour_le)}`;
  if (c.origine === 'rupture') return `rupture du ${c.passee_le ? jour(c.passee_le) : '?'}`;
  return `commandé le ${c.passee_le ? jour(c.passee_le) : '?'}`;
}
/** « 📦 Déjà commandé » du menu d'un article : où en est la ligne. */
function ouEnEstCommande(c) {
  const e = etatCommande(c);
  if (e === 'en_attente') return `, commandé · ${c.livraison ? '🚛 livraison' : '🚚 retrait'}` + (c.retrait_le ? ` le ${jourDate(c.retrait_le)}` : '');
  if (e === 'precommande') return `, précommande pour le ${jourDate(c.pour_le)}`;
  return c.livraison ? ' (🚛 livraison)' : '';
}

// ------------------------------------------------------------------ le bouton 📝 de l'en-tête

function pointsCommandes() {
  const p = pastillesCommandes();
  return el('span', { class: 'points' }, p.rouge ? el('i', { class: 'point rouge', title: 'Commande à passer' }) : null,
    p.verte ? el('i', { class: 'point vert', title: 'Retrait ou livraison prévu aujourd\'hui' }) : null);
}
function tuileCommandes() {
  return el('button', { class: 'tuile tuile-commandes' + (etat.onglet === 'commandes' ? ' actif' : ''), title: 'Le bon de commande',
    onclick: () => principal('commandes') }, el('span', { class: 'icone' }, '📝', pointsCommandes()), el('span', {}, 'Commandes'));
}
/** Après une commande : les points du bouton à jour, sans tout redessiner. */
function majTuileCommandes() {
  const b = document.querySelector('header .tuile-commandes .points');
  if (b) b.replaceWith(pointsCommandes());
}

// ------------------------------------------------------------------ la page du bon de commande

function pageCommandes(corps) {
  const p = commandesParEtat(), auj = aujourdhui(), pt = pastillesCommandes();
  const cols = [
    { k: 'a_passer', titre: '① À passer', n: p.a_passer.length, point: pt.rouge && p.a_passer.length ? 'rouge' : null, vue: colonneAPasser(p.a_passer) },
    { k: 'precommande', titre: '② Précommandes', n: p.precommande.length,
      point: p.precommande.some(c => dateSeule(c.pour_le) && dateSeule(c.pour_le) <= auj) ? 'rouge' : null, vue: colonnePrecommandes(p.precommande) },
    { k: 'en_attente', titre: '③ En attente', n: p.en_attente.length, point: pt.verte ? 'vert' : null, vue: colonneEnAttente(p.en_attente) },
  ];
  if (!cols.some(c => c.k === etat.bonOnglet)) etat.bonOnglet = 'a_passer';
  const colonnes = el('div', { class: 'bon-colonnes' }, cols.map(c => el('section', { class: 'bon-colonne' + (c.k === etat.bonOnglet ? ' visible' : '') },
    el('h3', {}, c.titre, el('span', { class: 'compte' }, String(c.n))),
    c.k === 'en_attente' ? el('p', { class: 'aide' }, 'Commandé chez le fournisseur : à récupérer ou à recevoir.') : null,
    c.vue)));
  // Sur téléphone : un onglet à la fois
  const onglets = el('div', { class: 'bon-onglets', role: 'tablist' }, cols.map(c => el('button', {
    class: c.k === etat.bonOnglet ? 'actif' : '', role: 'tab', 'aria-selected': c.k === etat.bonOnglet ? 'true' : 'false',
    onclick: () => { etat.bonOnglet = c.k; principal('commandes'); } },
    c.titre.replace(' Précommandes', ' Précom.'), ` ${c.n}`, c.point ? el('i', { class: 'point ' + c.point }) : null)));
  corps.append(
    el('div', { class: 'rangee', style: 'margin:0 0 4px' }, el('h2', { class: 'etire', style: 'margin:0' }, '📝 Bon de commande'),
      el('button', { class: 'petit', onclick: () => principal('stock') }, '← Stock')),
    el('p', { class: 'aide', style: 'margin-top:4px' }, 'Pour commander : dans le Stock, le mode 📝 Commande, ou clic droit (appui long) sur un article. '
      + 'Touche une ligne de ① ou ② pour la modifier ou l\'annuler.'),
    onglets, colonnes);
}

/** Une ligne du bon : « nom × quantité », et dessous ce qui n'est pas déjà dit par les titres. */
function ligneBon(r, sous, modifiable) {
  const c = r.c;
  return el('div', { class: 'bon-ligne' + (modifiable ? ' modifiable' : ''), role: modifiable ? 'button' : null, tabindex: modifiable ? '0' : null,
    onclick: modifiable ? () => modifierCommande(c) : null,
    onkeydown: modifiable ? ev => { if (ev.key === 'Enter') modifierCommande(c); } : null },
  el('div', { class: 'bon-nom' }, el('span', {}, r.nom), el('b', {}, ` × ${r.combien}`)),
  sous.filter(Boolean).length ? el('div', { class: 'bon-sous' }, sous.filter(Boolean).join(' · ')) : null);
}
const quiQuand = c => [c.demande_par ? `par ${c.demande_par}` : null, c.cree_le ? `le ${jour(c.cree_le)}` : null].filter(Boolean).join(' ');

/** ① : fournisseur › 🚚 Retrait / 🚛 Livraison › type, dimension, couleur. */
function colonneAPasser(lignes) {
  if (!lignes.length) return el('p', { class: 'aide bon-vide' }, 'Rien à commander.');
  const parF = new Map();
  lignes.map(rangeeCommande).forEach(r => { if (!parF.has(r.fournisseur)) parF.set(r.fournisseur, []); parF.get(r.fournisseur).push(r); });
  return el('div', {}, [...parF.keys()].sort(triFournisseurs).map(f => {
    const l = parF.get(f);
    return el('div', { class: 'bon-bloc' }, el('div', { class: 'bon-fournisseur' }, f || 'Sans fournisseur'),
      [false, true].flatMap(liv => {
        const s = l.filter(r => !!r.c.livraison === liv).sort(ordreRangees);
        return s.length ? [el('div', { class: 'bon-mode' }, libelleLivraison(liv)), ...s.map(r => ligneBon(r, [quiQuand(r.c)], true))] : [];
      }),
      estGutti(f) ? el('div', { class: 'bon-rappel' }, 'Gutti : commandé lundi ou mardi → prêt le vendredi (ou le lundi suivant)') : null);
  }));
}

/** ② : par date (en rouge le jour venu : c'est à commander), puis fournisseur. */
function colonnePrecommandes(lignes) {
  if (!lignes.length) return el('p', { class: 'aide bon-vide' }, 'Aucune précommande.');
  const auj = aujourdhui(), parD = new Map();
  lignes.map(rangeeCommande).forEach(r => { const d = dateSeule(r.c.pour_le) || ''; if (!parD.has(d)) parD.set(d, []); parD.get(d).push(r); });
  return el('div', {}, [...parD.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b)).map(d => {
    const echue = d && d <= auj;
    return el('div', { class: 'bon-bloc' + (echue ? ' echue' : '') },
      el('div', { class: 'bon-date' + (echue ? ' rouge' : '') }, d ? `📅 Pour le ${jourDate(d)}` : 'Sans date', echue ? el('span', {}, d < auj ? ' · en retard, à commander' : ' · à commander aujourd\'hui') : null),
      parD.get(d).sort((a, b) => triFournisseurs(a.fournisseur, b.fournisseur) || ordreRangees(a, b))
        .map(r => ligneBon(r, [r.fournisseur || 'Sans fournisseur', libelleLivraison(!!r.c.livraison), quiQuand(r.c)], true)));
  }));
}

/** ③ : par date de retrait ou de livraison (aujourd'hui en vert, passé en rouge, sans date à la fin) ; en lecture. */
function colonneEnAttente(lignes) {
  if (!lignes.length) return el('p', { class: 'aide bon-vide' }, 'Rien en attente.');
  const auj = aujourdhui(), parD = new Map();
  lignes.map(rangeeCommande).forEach(r => { const d = dateSeule(r.c.retrait_le) || ''; if (!parD.has(d)) parD.set(d, []); parD.get(d).push(r); });
  return el('div', {}, [...parD.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b)).map(d => {
    const coul = !d ? '' : d === auj ? ' vert' : d < auj ? ' rouge' : '';
    return el('div', { class: 'bon-bloc' },
      el('div', { class: 'bon-date' + coul }, d ? (d === auj ? `Aujourd'hui (${jourDate(d)})` : jourDate(d)) : 'Sans date', d && d < auj ? el('span', {}, ' · en retard') : null),
      parD.get(d).sort((a, b) => triFournisseurs(a.fournisseur, b.fournisseur) || ordreRangees(a, b))
        .map(r => ligneBon(r, [`${libelleLivraison(!!r.c.livraison)}`, r.fournisseur || 'Sans fournisseur', origineCommande(r.c)], false)));
  }));
}

function modifierCommande(c) {
  const t = c.article_table, o = articleCommande(c);
  fenetreCommande(t, o || { id: c.article_id, nom: c.article_nom || '?', inconnu: true }, c);
}

// ------------------------------------------------------------------ la fenêtre de commande

/** Des boutons côte à côte, un seul choisi. */
function choixSegments(choix, actuel, surChoix) {
  const zone = el('div', { class: 'segments', role: 'radiogroup' });
  const dessiner = v => vider(zone).append(...choix.map(([k, lib]) => el('button', { type: 'button', role: 'radio', class: k === v ? 'actif' : '',
    'aria-checked': k === v ? 'true' : 'false', onclick: () => { dessiner(k); surChoix(k); } }, lib)));
  dessiner(actuel);
  return zone;
}

/**
 * L'autre unité possible pour un article commandé en cartons (Sanji, 22/12 : « des fois il les demande à l'unité et pas en
 * carton ») : les descentes à l'unité, l'unité de l'article (silicone : unités), sinon des pièces. Jamais pour les bobines.
 */
function uniteAlternative(t, o, uc) {
  if (t === 'bobines' || uc.unite !== 'cartons' || !(num(o.par_carton) > 0)) return null;
  if (t === 'descentes') return 'descentes';
  if (enCartonsEtUnites(o)) return String(o.unite || '').trim().replace(/\(s\)$/, 's') || 'unités';
  return 'pièces';
}

/**
 * Commander un article (mode 📝 Commande, clic droit › Passer commande…), ou modifier une ligne de ① ou ② (c0).
 * Le curseur est dans « Combien ? » ; Entrée = Commander.
 */
function fenetreCommande(t, o, c0) {
  const inconnu = !!o.inconnu;
  const uc = inconnu ? { unite: (c0 && c0.unite) || 'unités', rappel: null } : uniteCommande(t, o);
  const alt = inconnu ? null : uniteAlternative(t, o, uc);
  const unites = [uc.unite, alt, c0 && c0.unite].filter((u, i, l) => u && l.indexOf(u) === i);
  let unite = (c0 && c0.unite) || uc.unite, livraison = !!(c0 && c0.livraison);
  const enCours = c0 || inconnu ? [] : commandesEnCours(t, o);
  const nom = o.nom_court || o.nom || o.ref || '?';
  const msg = el('p', { class: 'erreur' });
  const champ = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'commande-combien', 'aria-label': 'Combien ?',
    value: c0 ? nombreJoli(num(c0.quantite)) : '' });
  const quand = el('input', { type: 'date', min: aujourdhui(), value: c0 && c0.pour_le ? dateSeule(c0.pour_le) : '', 'aria-label': 'Pour plus tard (facultatif)' });
  const rappel = el('div', { class: 'aide' }, uc.rappel || '');
  const libUnite = u => u === 'bobines neuves' ? 'Bobines neuves' : majuscule(u);
  const bouton = el('button', { class: 'principal', type: 'button' }, c0 ? 'Enregistrer' : 'Commander');
  const envoyer = async () => {
    const n = num(String(champ.value).trim().replace(',', '.'));
    if (n === null || n <= 0 || n >= 100000) { msg.textContent = 'Tape combien, puis Entrée.'; champ.focus(); return; }
    const date = quand.value || null;
    const champs = { quantite: n, unite, livraison, pour_le: date, etat: date ? 'precommande' : 'a_passer' };
    bouton.disabled = true;
    try {
      if (c0) await ecrire('commandes', c0.id, champs);
      else await ecrire('commandes', `C-${Date.now().toString(36)}-${hex(2)}`, { ...champs, article_table: t, article_id: o.id,
        article_nom: String(nom).slice(0, 200), demande_par: etat.identifiant, fait: false, supprime: false,
        cree_le: new Date().toISOString() });   // (cree_le : pour la copie locale ; le document met le sien)
      fermerFenetre();
      apresCommande();
      annonce(c0 ? 'Commande modifiée.' : `📝 Commandé : ${nom} × ${nombreCommande(n, t === 'bobines' ? 'neuves' : unite)}`
        + (date ? `, pour le ${jourDate(date)} (précommande)` : '') + ` · ${libelleLivraison(livraison)}`);
    } catch (e) { msg.textContent = e.message; bouton.disabled = false; }
  };
  bouton.addEventListener('click', envoyer);
  [champ, quand].forEach(x => x.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); envoyer(); } }));
  champ.addEventListener('input', () => { msg.textContent = ''; });
  // Annuler une ligne : deux appuis, comme le ✕ d'une bobine
  let arme = null;
  const annuler = c0 ? el('button', { class: 'second danger', type: 'button', style: 'width:100%;margin-top:8px' }, '✕ Annuler cette commande') : null;
  if (annuler) annuler.addEventListener('click', async () => {
    if (!arme) { annuler.classList.add('arme'); annuler.textContent = '✕ Touche encore pour annuler'; arme = setTimeout(() => { arme = null; annuler.classList.remove('arme'); annuler.textContent = '✕ Annuler cette commande'; }, 3000); return; }
    clearTimeout(arme); arme = null; annuler.disabled = true;
    try { await ecrire('commandes', c0.id, { supprime: true }); fermerFenetre(); apresCommande(); annonce('Commande annulée.'); }
    catch (e) { msg.textContent = e.message; annuler.disabled = false; }
  });
  ouvrirFenetre(el('div', { class: 'fenetre-commande' },
    el('h2', {}, (c0 ? '📝 Modifier : ' : '📝 Commander : ') + nom),
    inconnu ? el('p', { class: 'aide' }, 'Cet article n\'est plus dans le stock.')
      : el('p', { class: 'aide', style: 'margin-top:0' }, [o.ref, o.fournisseur, `en stock : ${valeurCourte(t, o) || 'pas encore compté'}`].filter(Boolean).join(' · ')),
    c0 ? el('p', { class: 'aide' }, quiQuand(c0)) : null,
    enCours.map(c => el('div', { class: 'menu-deja' }, el('span', {}, `📦 Déjà commandé : ${nombreCommande(num(c.quantite) ?? 0, c.unite || uc.unite)}${ouEnEstCommande(c)}`,
      el('small', {}, quiQuand(c))))),
    el('label', {}, 'Combien ?'),
    el('div', { class: 'rangee commande-ligne' }, champ, unites.length > 1 ? choixSegments(unites.map(u => [u, libUnite(u)]), unite, v => { unite = v; })
      : el('span', { class: 'u' }, libUnite(unite))),
    rappel,
    el('label', {}, 'Retrait ou livraison ?'),
    choixSegments([['r', '🚚 Retrait'], ['l', '🚛 Livraison']], livraison ? 'l' : 'r', v => { livraison = v === 'l'; }),
    el('label', {}, '📅 Pour plus tard (facultatif) : une date en fait une précommande'),
    quand,
    msg, bouton, annuler,
    el('button', { class: 'second', type: 'button', style: 'width:100%;margin-top:8px', onclick: fermerFenetre }, 'Fermer')),
  { fixe: !!c0 });
  // Le curseur dans « Combien ? » (Sanji, 22/12)
  setTimeout(() => { champ.focus(); champ.select(); }, 30);
}

function apresCommande() {
  majTuileCommandes();
  if (etat.onglet === 'commandes') principal('commandes');
  else if (etat.onglet === 'stock' && etat.redessinerStock) etat.redessinerStock();
}

/** Le petit « 📝5 » d'une case déjà commandée (lignes ni faites ni annulées). */
function badgeCommande(t, o) {
  if (!o || !o.id) return null;
  const l = commandesEnCours(t, o);
  if (!l.length) return null;
  const n = l.reduce((a, c) => a + (num(c.quantite) || 0), 0);
  return el('span', { class: 'badge-cmd', title: 'Déjà commandé : ' + l.map(c => nombreCommande(num(c.quantite) ?? 0, c.unite || 'unités') + ouEnEstCommande(c)).join(' ; ') }, `📝${nombreJoli(n)}`);
}

// ------------------------------------------------------------------ les modes du Stock (± et 📝 Commande)

/** Un seul mode à la fois : ±, 📝 Commande ou la sélection multiple. */
function basculerMode(m) {
  const avant = m === 'pm' ? etat.modePM : etat.modeCommande;
  etat.modePM = false; etat.modeCommande = false;
  if (!avant) { if (m === 'pm') etat.modePM = true; else etat.modeCommande = true; etat.selection = null; }
  principal('stock');
}
function boutonsModes() {
  return [
    el('button', { class: 'second bascule' + (etat.modePM ? ' actif' : ''), 'aria-pressed': etat.modePM ? 'true' : 'false',
      title: 'Entrée ou sortie directe : touche un article, dis combien', onclick: () => basculerMode('pm') }, '± Entrée/Sortie'),
    el('button', { class: 'second bascule' + (etat.modeCommande ? ' actif' : ''), 'aria-pressed': etat.modeCommande ? 'true' : 'false',
      title: 'Touche un article pour le commander', onclick: () => basculerMode('commande') }, '📝 Commande'),
  ];
}
/** Sous les boutons, quand un mode est allumé : ce qu'il fait (et, pour le ±, le sens et les personnes). */
function barreModes() {
  if (etat.modeCommande) return el('div', { class: 'barre-mode' }, '📝 Mode Commande : touche un article pour le commander.');
  if (!etat.modePM) return null;
  const zone = el('div', { class: 'barre-mode' });
  etat.sensPM = etat.sensPM || 'sortie';
  etat.quiPM = etat.quiPM || [];
  const dessiner = () => {
    const noms = [...new Set([...employesDuCarnet(), ...etat.quiPM])];
    const qui = etat.quiPM.join(' + ');
    vider(zone).append(
      choixSegments([['sortie', '− Sortie'], ['entree', '+ Entrée']], etat.sensPM, v => { etat.sensPM = v; dessiner(); }),
      el('div', { class: 'puces-qui' }, noms.map(n => el('button', { type: 'button', class: etat.quiPM.includes(n) ? 'actif' : '',
        onclick: () => { etat.quiPM = etat.quiPM.includes(n) ? etat.quiPM.filter(x => x !== n) : [...etat.quiPM, n]; dessiner(); } },
        (etat.quiPM.includes(n) ? '✓ ' : '') + n))),
      el('div', { class: 'aide-mode' }, (etat.sensPM === 'sortie' ? 'Sortie' + (qui ? ` pour ${qui}` : ' (personne de choisi)')
        : 'Entrée' + (qui ? ` : ${qui} rapporte` : ' sans personne (livraison)')) + ' · touche un article, dis combien.'));
  };
  dessiner();
  return zone;
}

/** Le clic sur un article pendant un mode : la fenêtre du mode, à la place de la fiche. */
document.addEventListener('click', ev => {
  if (!(etat.modeCommande || etat.modePM) || etat.onglet !== 'stock' || etat.fenetre) return;
  if (ev.target.closest('button, input, select, textarea, a, summary, .menu-article')) return;
  const e = ev.target.closest('[data-art]');
  const x = e && articleDe(e);
  if (!x) return;
  ev.preventDefault(); ev.stopPropagation();
  if (etat.modeCommande) fenetreCommande(x.t, x.o); else fenetrePM(x.t, x.o);
}, true);

// ------------------------------------------------------------------ le mode ± (comme l'appli, Edition.mouvementDirect)

function fenetrePM(t, o0) {
  const o = trouver(t, o0.id) || o0;
  const sens = etat.sensPM || 'sortie', qui = [...(etat.quiPM || [])];
  const nom = o.nom_court || o.nom || o.ref;
  const titre = (sens === 'sortie' ? '− Sortie' : '+ Entrée') + (qui.length ? ` (${qui.join(' + ')})` : '') + ' · ' + nom;
  const msg = el('p', { class: 'erreur' });
  const enStock = el('p', { class: 'aide', style: 'margin-top:0' }, `En stock : ${resume(t, o) || valeurCourte(t, o) || 'pas encore compté'}`);
  const fin = texte => { fermerFenetre(); (etat.redessinerStock || (() => principal('stock')))(); annonce(texte); };
  const faire = async (bouton, action) => {
    bouton.disabled = true;
    try { const texte = await action(); if (texte) fin(texte); else bouton.disabled = false; }
    catch (e) { msg.textContent = e.message; bouton.disabled = false; }
  };
  if (t === 'bobines' && sens === 'sortie') {
    const l = metres(o);
    ouvrirFenetre(el('div', {}, el('h2', {}, titre), enStock,
      l.length ? el('label', {}, 'Quelle bobine part ?') : el('p', {}, 'Plus aucune bobine au dépôt.'),
      l.map((m, i) => el('button', { class: 'second', style: 'width:100%;margin-top:8px', onclick: ev => faire(ev.currentTarget,
        () => pmEnregistrer(t, o.id, sens, qui, 1, null, m)) }, `Bobine n°${i + 1} : ${nombreJoli(m)} ml`)),
      msg, el('button', { class: 'second', style: 'width:100%;margin-top:12px', onclick: fermerFenetre }, 'Annuler')));
    return;
  }
  const champ = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Combien ?' });
  let cle = t === 'descentes' ? 'tuyaux' : t === 'bobines' ? 'metres' : 'quantite';
  let choix = null;
  const pc = num(o.par_carton);
  if (t === 'descentes') choix = choixSegments([['tuyaux', 'Descentes'], ['cartons', 'Cartons']], cle, v => { cle = v; });
  else if (t === 'accessoires' && enCartonsEtUnites(o) && pc > 0) {
    cle = 'unites';
    choix = choixSegments([['unites', majuscule(String(o.unite || 'unités'))], ['cartons', `Cartons (× ${nombreJoli(pc)})`]], cle, v => { cle = v; });
  }
  const ps = t === 'bobines' ? peseesBobine(o) : [];
  const lire = () => {
    const v = String(champ.value).trim();
    const n = v ? (typeof estUnCalcul === 'function' && estUnCalcul(v) ? resultatCalcul(v) : Number(v.replace(',', '.'))) : null;
    if (n === null || isNaN(n) || n <= 0) throw new Error('Tape combien (un nombre plus grand que 0).');
    return n;
  };
  const valider = (bouton, p) => faire(bouton, async () => {
    let n = lire();
    if (t === 'bobines') {
      const m = p ? metresPesee(p, n) : n;
      if (!(m > 0)) throw new Error('Ça ne fait aucun mètre.');
      return pmEnregistrer(t, o.id, sens, qui, 1, null, m);
    }
    let c = cle;
    if (c === 'unites') c = 'quantite';
    else if (c === 'cartons' && t === 'accessoires') { n = n * pc; c = 'quantite'; }
    return pmEnregistrer(t, o.id, sens, qui, n, c, null);
  });
  const ok = el('button', { class: 'principal', type: 'button' }, t === 'bobines' ? 'Mètres : valider' : 'Valider');
  ok.addEventListener('click', () => valider(ok, null));
  champ.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); valider(ok, null); } });
  ouvrirFenetre(el('div', {}, el('h2', {}, titre), enStock,
    el('label', {}, t === 'bobines' ? 'La bobine qui rentre : mètres' + (ps.length ? ' (ou kg)' + formulesKg(ps) : '') : 'Combien ?'),
    champ, choix, msg, ok,
    ps.map(p => el('button', { class: 'second', type: 'button', style: 'width:100%;margin-top:8px', onclick: ev => valider(ev.currentTarget, p) }, `${p.touche} : valider`)),
    el('button', { class: 'second', type: 'button', style: 'width:100%;margin-top:8px', onclick: fermerFenetre }, 'Annuler')), { fixe: true });
  setTimeout(() => champ.focus(), 30);
}

/**
 * Les écritures du ± (les mêmes que l'appli) : une sortie est un départ d'une ligne ; une entrée rapportée par quelqu'un,
 * un « ↩ Retour » ; une entrée sans personne, une livraison. Rend le texte à montrer, ou null si on a renoncé.
 */
async function pmEnregistrer(t, id, sens, qui, n, cle, bobineM) {
  await chargerTout();                                  // le stock frais, juste avant d'y toucher
  const o = trouver(t, id);
  if (!o) throw new Error('Article introuvable.');
  const nom = o.nom_court || o.nom || o.ref, quand = new Date().toISOString();
  const quoi = t === 'bobines' ? `1 bobine de ${nombreJoli(bobineM)} ml` : `${nombreJoli(n)} ${t === 'descentes' ? (cle === 'cartons' ? 'carton(s)' : 'descente(s)') : uniteLigne(t, o, null)}`;
  if (sens === 'sortie') {
    const ligne = t === 'bobines' ? { t, id, n: 1, bobines: [bobineM] } : { t, id, n, ...(t === 'descentes' ? { u: cle } : {}) };
    const manques = calculerManques([ligne]);
    if (manques.length && !(await confirmer(`Il en manque :\n${manques.join('\n')}\n\nOn prend ce qu'il y a, et l'article passe en « À signaler » rouge vif. Continuer ?`))) return null;
    const depId = nouvelIdDep();
    const { lot, preleve } = mouvementsDepart(depId, qui.join(' + ') || null, null, [ligne], quand);
    lot.push({ table: 'deploiements', id: depId, champs: { employes: qui, client: null, interne: false, motif: null, lignes: [ligne], preleve,
      statut: 'parti', depart_le: quand, depart_par: etat.identifiant, cree_par: etat.identifiant, pour_le: aujourdhui(), supprime: false } });
    await ecrireLot(lot);
    return `− Sortie : ${nom}, ${quoi}` + (qui.length ? ` pour ${qui.join(' + ')}` : '');
  }
  if (qui.length) {
    const l = { t, id, n: 0, cartons: 0, unites: 0, bobines: [] };
    if (t === 'bobines') l.bobines = [bobineM];
    else if (t === 'descentes') { if (cle === 'cartons') l.cartons = n; else l.unites = n; }
    else l.n = n;
    await appliquerRendu({ pourClient: false, qui, client: '', note: '', lignes: [l] });
    return `↩ Retour : ${nom}, ${quoi}, rapporté par ${qui.join(' + ')}`;
  }
  // Une livraison (personne ne rapporte)
  if (t === 'bobines') {
    await ecrire('bobines', id, { metres: [...metres(o), bobineM], mouvement: { type: 'bobine_neuve', m: bobineM, quand, par: etat.identifiant } });
    return `+ Entrée : ${nom}, ${quoi}`;
  }
  const mode = o.mode || 'quantite';
  const mvt = { type: 'entree', n, unite: t === 'descentes' ? cle : mode === 'mixte' ? 'carton(s) fermé(s)' : (o.unite || 'pièce(s)'), ouvrier: null, quand, par: etat.identifiant };
  if (t === 'accessoires' && mode === 'niveau') {
    await ecrire(t, id, { mouvement: { ...mvt, niveau_inchange: true } });
    return `+ Entrée : ${nom}, ${quoi} · noté (niveau inchangé)`;
  }
  const jamais = t === 'descentes' ? num(o.cartons) === null && num(o.tuyaux) === null : num(o.quantite) === null;
  if (jamais) throw new Error('Compte d\'abord cet article : on ne connaît pas encore sa quantité.');
  const avant = num(o[cle]) ?? 0;
  const champs = { [cle]: avant + n, mouvement: mvt };
  if (t === 'descentes' && cle === 'tuyaux') {
    // Le vrac qui fait un carton plein repasse en carton (09/12)
    const r = rentrerVrac(num(o.cartons) ?? 0, avant + n, num(o.par_carton));
    champs.tuyaux = r.tuyaux;
    if (r.refaits > 0) { champs.cartons = r.cartons; mvt.cartons_refaits = r.refaits; }
  }
  await ecrire(t, id, champs);
  return `+ Entrée : ${nom}, ${quoi}`;
}

// ------------------------------------------------------------------ la pastille de synchro

/** Les envois en cours et la dernière erreur du document (rpc, dans app.js, les tient à jour). */
const SYNCHRO = { envois: 0, erreur: null };
function etatSynchro() {
  if (!navigator.onLine) return ['rouge', 'Hors ligne : rien ne part ni n\'arrive.'];
  if (SYNCHRO.erreur) return ['rouge', `Le document ne répond pas : ${SYNCHRO.erreur}`];
  if (SYNCHRO.envois > 0) return ['orange', 'Envoi en cours…'];
  if (!etat.charge || Date.now() - etat.charge > 5 * 60000) return ['orange', `Pas relu depuis ${etat.charge ? fmtHeure.format(etat.charge) : 'l\'ouverture'} : touche ⟳.`];
  return ['vert', `À jour (relu à ${fmtHeure.format(etat.charge)}).`];
}
function pastilleSynchro() { return el('span', { class: 'pastille-synchro', role: 'img' }); }
function majPastilleSynchro() {
  const [c, t] = etatSynchro();
  document.querySelectorAll('.pastille-synchro').forEach(p => { p.className = 'pastille-synchro ' + c; p.title = t; p.setAttribute('aria-label', 'Synchro : ' + t); });
}
window.addEventListener('online', () => majPastilleSynchro());
window.addEventListener('offline', () => majPastilleSynchro());
setInterval(() => majPastilleSynchro(), 30000);
