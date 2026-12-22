/*
 * Les vues du Stock et le menu d'un article (18/12, demandes du patron transmises par Sanji).
 *
 *  - Chacun choisit comment il lit le même dépôt (⚙︎ Affichage) : la forme (« Tableaux » ou « Liste » ; Sanji : « la nomination Excel et dossier marche plus vraiment ») et
 *    l'ordre (par étagère, par matière : Alu · Zinc · Le reste, ou « Le mien », qu'on fabrique). Sanji : « la forme et
 *    l'ordre […] et la possibilité de nous les fabriquer nous-même, l'ordre dans lequel on veut ».
 *  - Rien ne change dans le dépôt, l'appli ni les routines : c'est retenu sur le compte (réglage « site_vue_<compte> »).
 *  - On glisse à deux niveaux (Sanji, 18/12 : « un drag and drop, mais uniquement par catégorie : les descentes restent entre
 *    elles […] je peux le changer vis-à-vis de son propre environnement, ou alors je change son environnement dans le plus
 *    grand tout ») : un article dans son dossier (dans un tableau : sa ligne ou sa colonne), et un dossier dans l'ensemble.
 *    Ça fabrique « Le mien » ; « Par matière » reste toujours d'origine.
 *  - Clic droit (ordinateur) ou appui long (téléphone) sur un article : compter, historique, modifier, « Vu », hors stock,
 *    et le ranger plus haut ou plus bas dans son dossier.
 *
 * Ce fichier se charge avant app.js : il ne fait que déclarer des fonctions, et écouter le clic droit et l'appui long.
 */

// ------------------------------------------------------------------ le choix de la vue

const FORMES = [
  ['dossiers', 'Tableaux', 'On déplie ce qu\'on veut voir : une ligne par couleur, une colonne par taille.'],
  ['tableau', 'Liste', 'Une ligne par article, avec les colonnes de ton choix.'],
];
const ORDRES = [
  ['etagere', 'Par étagère', 'Les zones du dépôt (A, B, C…), dans l\'ordre où elles sont rangées.'],
  ['matiere', 'Par matière', 'L\'alu, puis le zinc, puis le reste.'],
  ['perso', 'Le mien', 'L\'ordre que tu as fabriqué.'],
];
const choixConnu = (liste, v) => liste.some(x => x[0] === v);

function cleVue() { return 'site_vue_' + normaliser(etat.identifiant || 'moi').replace(/[^a-z0-9]+/g, '_'); }
function maVue() { const r = reglage(cleVue()); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; }
async function enregistrerMaVue(champs) {
  await ecrire('reglages', cleVue(), { valeur: { ...maVue(), ...champs }, description: `Vue du stock sur le site pour ${etat.identifiant}`, supprime: false });
}

/** Ce qui est choisi sur cet appareil ; sinon la dernière fois avec ce compte ; sinon dossiers, par étagère. */
function affichageStock() {
  const ici = lireStockage('sd_affichage'), compte = maVue().forme;
  return choixConnu(FORMES, ici) ? ici : choixConnu(FORMES, compte) ? compte : 'dossiers';
}
function ordreStock() {
  const ici = lireStockage('sd_ordre'), compte = maVue().ordre;
  const o = choixConnu(ORDRES, ici) ? ici : choixConnu(ORDRES, compte) ? compte : 'etagere';
  return o === 'perso' && !monOrdre() ? 'matiere' : o;
}
function choisirVue(champs) {
  if (champs.forme) ecrireStockage('sd_affichage', champs.forme);
  if (champs.ordre) ecrireStockage('sd_ordre', champs.ordre);
  const v = maVue();
  if (Object.keys(champs).some(k => v[k] !== champs[k])) enregistrerMaVue(champs).catch(() => { /* retenu au moins sur cet appareil */ });
}
/** Les deux choix : la forme et l'ordre (fenêtre ⚙︎ Affichage, et Réglages). */
function choixAffichage(apres) {
  const rang = (liste, actuel, choisir) => [
    el('div', { class: 'puces' }, liste.map(([k, lib]) => el('button', { class: k === actuel ? 'actif' : '', 'aria-pressed': k === actuel ? 'true' : 'false', onclick: () => choisir(k) }, lib))),
    el('p', { class: 'aide', style: 'margin-top:4px' }, liste.find(x => x[0] === actuel)[2])];
  return el('div', {},
    el('label', {}, 'La forme'), rang(FORMES, affichageStock(), k => { choisirVue({ forme: k }); apres(); }),
    el('label', {}, 'L\'ordre'), rang(ORDRES, ordreStock(), k => {
      if (k === 'perso' && !monOrdre()) { fenetreMonOrdre(apres); return; }
      choisirVue({ ordre: k }); apres();
    }),
    el('button', { class: 'second', style: 'width:100%', onclick: () => fenetreMonOrdre(apres) }, monOrdre() ? '✎ Modifier mon ordre' : '✎ Fabriquer mon ordre'));
}

// ------------------------------------------------------------------ des mètres pour ce qui se compte à l'unité

/**
 * La longueur d'une unité (réglage « longueurs_unite_m » : { gouttières: 4, descentes: 3 }), pour un accessoire compté à
 * l'unité : les gouttières et les descentes en zinc s'affichent en mètres, comme les descentes alu (Sanji, 18/12).
 */
function longueurUnite(o) {
  const r = reglage('longueurs_unite_m');
  if (!r || typeof r !== 'object' || !o.unite || (o.mode || 'quantite') !== 'quantite') return null;
  const l = num(r[o.unite]);
  return l !== null && l > 0 ? l : null;
}
/** « 12 gouttières », « 1 gouttière ». */
function nombreUnites(q, unite) { return `${nombreJoli(q)} ${q < 2 ? unite.replace(/s$/, '') : unite}`; }

// ------------------------------------------------------------------ l'ordre par matière, et « Le mien »

/** La norme d'ordre des couleurs (Sanji, 18/12). */
const NORME_COULEURS = ['anthracite', 'noir', 'blanc', 'crème', 'gris', 'cuivre', 'pizarra', 'marron', 'tornado', 'beige rosé', 'luminoso', 'microcemento', 'bronze'];
const CODES_COULEURS = { anthracite: '7016', luminoso: '7035', microcemento: '7036' };
const majuscule = x => x.charAt(0).toUpperCase() + x.slice(1);
const teinte = (t, o) => (teintesDe(t, o)[0] || '').toLowerCase();

/** Les dossiers : leur titre, et les trois parties d'origine, dans l'ordre demandé par le patron (zinc : « les feuilles en premier »). */
const TITRES_DOSSIERS = {
  'bobines': 'Bobines', 'descentes': 'Descentes', 'pattes': 'Pattes et ronds-carrés', 'coudes': 'Coudes', 'naissances': 'Naissances', 'fonds': 'Fonds et angles',
  'couleur': 'Vis, rivets et silicones de couleur', 'crochets': 'Crochets de gouttière',
  'feuilles-zinc': 'Feuilles de zinc', 'gouttieres-zinc': 'Gouttières zinc', 'descentes-zinc': 'Descentes zinc', 'accessoires-zinc': 'Accessoires zinc',
  'visserie': 'Visserie', 'colles': 'Colles et silicone', 'consommables': 'Consommables', 'autres': 'Autres',
};
const PARTIES_ORIGINE = [
  { id: 'alu', titre: 'Alu', dossiers: ['bobines', 'descentes', 'pattes', 'coudes', 'naissances', 'fonds', 'couleur', 'crochets'] },
  { id: 'zinc', titre: 'Zinc', dossiers: ['feuilles-zinc', 'gouttieres-zinc', 'descentes-zinc', 'accessoires-zinc'] },
  { id: 'reste', titre: 'Le reste', dossiers: ['visserie', 'colles', 'consommables', 'autres'] },
];
const FAMILLES_DOSSIERS = { 'Pattes': 'pattes', 'Ronds-carrés': 'pattes', 'Coudes': 'coudes', 'Naissances': 'naissances', 'Accessoires gouttière': 'fonds',
  'Rivets': 'couleur', 'Crochets': 'crochets', 'Accessoires zinc': 'accessoires-zinc', 'Consommables': 'consommables' };

/** Le dossier d'un article, d'après sa famille (une vis ou un silicone de couleur va avec l'alu). */
function dossierDe(t, o) {
  if (t !== 'accessoires') return t;
  const f = o.famille || '', deCouleur = NORME_COULEURS.includes(teinte(t, o));
  if (FAMILLES_DOSSIERS[f]) return FAMILLES_DOSSIERS[f];
  if (f === 'Visserie') return deCouleur ? 'couleur' : 'visserie';
  if (f === 'Silicone') return deCouleur ? 'couleur' : 'colles';
  if (f === 'Zinc') {
    const n = normaliser(o.nom);
    return n.startsWith('feuille') ? 'feuilles-zinc' : n.startsWith('gouttiere') ? 'gouttieres-zinc' : n.startsWith('descente') ? 'descentes-zinc' : 'accessoires-zinc';
  }
  return 'autres';
}
const cleArticle = (t, o) => t + '|' + o.id;

/**
 * Mon ordre à moi, remis d'aplomb (un dossier oublié ou tout nouveau revient dans sa partie d'origine, sinon la dernière) ; ou
 * null. `rangs` : par dossier, l'ordre voulu de ses `lignes` et `colonnes` (tableaux) et de ses `articles` (en lignes, en liste).
 */
function monOrdre() {
  const m = maVue().perso;
  if (!m || !Array.isArray(m.parties)) return null;
  const vus = new Set();
  const parties = m.parties.filter(p => p && p.id).map(p => ({ id: String(p.id), titre: String(p.titre || 'Sans nom'),
    dossiers: (Array.isArray(p.dossiers) ? p.dossiers : []).filter(k => TITRES_DOSSIERS[k] && !vus.has(k) && vus.add(k)) }));
  if (!parties.length) return null;
  PARTIES_ORIGINE.forEach(po => po.dossiers.filter(k => !vus.has(k))
    .forEach(k => (parties.find(p => p.id === po.id) || parties[parties.length - 1]).dossiers.push(k)));
  const rangs = {};
  Object.entries(m.rangs && typeof m.rangs === 'object' ? m.rangs : {}).forEach(([k, v]) => { if (TITRES_DOSSIERS[k] && v && typeof v === 'object') rangs[k] = { ...v }; });
  return { parties, rangs };
}
const ordreOrigine = () => ({ parties: PARTIES_ORIGINE.map(p => ({ ...p, dossiers: [...p.dossiers] })), rangs: {} });
/** Les parties à montrer, ou null si on lit le stock par étagère. */
function planActuel() { const o = ordreStock(); return o === 'etagere' ? null : o === 'perso' ? monOrdre() : ordreOrigine(); }

/** Une liste dans l'ordre voulu ; ce qui n'y est pas (tout nouveau) reste à la fin, dans l'ordre d'origine. */
function ranger(liste, voulu, cle) {
  if (!Array.isArray(voulu)) return liste;
  const f = cle || (x => x), rang = x => { const i = voulu.indexOf(f(x)); return i < 0 ? 1e9 : i; };
  return liste.map((x, i) => [x, i]).sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map(x => x[0]);
}
/** L'ordre complet d'un dossier, avec une partie de ses éléments remise dans un nouvel ordre (les autres gardent leur place). */
function fusionner(complet, nouveau) {
  const dedans = new Set(nouveau), suite = [...nouveau];
  return [...complet.map(x => dedans.has(x) ? suite.shift() : x), ...suite];
}
/** L'ordre du dépôt (zones, puis rayon). */
function rangementDepot() {
  const zones = new Map(tous('zones').map(z => [z.id, num(z.ordre) ?? 1e9]));
  return (a, b) => (zones.get(a.o.zone) ?? 1e9) - (zones.get(b.o.zone) ?? 1e9) || (num(a.o.g_ordre) ?? 1e9) - (num(b.o.g_ordre) ?? 1e9)
    || (num(a.o.ordre) ?? 1e9) - (num(b.o.ordre) ?? 1e9) || String(a.o.nom || '').localeCompare(String(b.o.nom || ''), 'fr', { numeric: true });
}

/**
 * Changer mon ordre : `changer(plan)` modifie le plan et rend le message à afficher (ou null : rien à faire). « Par matière »
 * ne bouge jamais : le premier changement fabrique « Le mien ». Avec « Annuler ».
 */
async function changerMonOrdre(changer) {
  const ancien = { ordre: ordreStock(), perso: maVue().perso || null };
  if (ancien.ordre !== 'perso' && monOrdre()
    && !(await confirmer('Tu as déjà fabriqué ton ordre. Je fais ce changement dedans, et je l\'affiche ?'))) return;
  const plan = monOrdre() || ordreOrigine(), texte = changer(plan);
  if (!texte) return;
  const redessiner = etat.redessinerStock || (() => principal('stock'));
  try {
    await enregistrerMaVue({ ordre: 'perso', perso: plan });
    ecrireStockage('sd_ordre', 'perso');
    redessiner();
    annonce(texte + (ancien.ordre !== 'perso' ? ' C\'est ton ordre à toi (⚙︎ Affichage pour revenir).' : ''), 'Annuler', async () => {
      try { await enregistrerMaVue(ancien); ecrireStockage('sd_ordre', ancien.ordre); redessiner(); } catch (e) { alert(e.message); }
    });
  } catch (e) { alert(e.message); }
}
/** Un dossier entier va dans la partie `vers`, devant le dossier `avant` (sinon à la fin). */
function deplacerDossier(cle, vers, avant) {
  return changerMonOrdre(plan => {
    const arrivee = plan.parties.find(p => p.id === vers);
    if (!arrivee) return null;
    plan.parties.forEach(p => { p.dossiers = p.dossiers.filter(k => k !== cle); });
    const i = avant ? arrivee.dossiers.indexOf(avant) : -1;
    if (i >= 0) arrivee.dossiers.splice(i, 0, cle); else arrivee.dossiers.push(cle);
    return `« ${TITRES_DOSSIERS[cle]} » est ${avant ? `avant « ${TITRES_DOSSIERS[avant]} »` : `dans « ${arrivee.titre} »`}.`;
  });
}

/**
 * Ce qui se range avec un élément, dans son dossier et pas ailleurs : une ligne ou une colonne de tableau, un article en ligne.
 * Rend { dossier, sorte, freres, cle, nom }, ou null.
 */
function rangDe(e) {
  const table = e.closest('.grille-stock');
  if (e.dataset.ligne) return { dossier: table.dataset.dossier, sorte: 'lignes', freres: [...table.querySelectorAll('th[data-ligne]')], cle: x => x.dataset.ligne, nom: e.innerText.trim() };
  if (e.dataset.colonne) return { dossier: table.dataset.dossier, sorte: 'colonnes', freres: [...table.querySelectorAll('th[data-colonne]')], cle: x => x.dataset.colonne, nom: e.innerText.split('\n')[0].trim() };
  const a = e.dataset.art && articleDe(e);
  if (!a) return null;
  const dossier = dossierDe(a.t, a.o), memes = x => { const y = articleDe(x); return y && dossierDe(y.t, y.o) === dossier; };
  const freres = e.matches('tr') ? [...e.closest('table').querySelectorAll('tr[data-art]')].filter(memes) : [...e.parentElement.children].filter(x => x.matches('.article[data-art]'));
  return { dossier, sorte: 'articles', freres, cle: x => x.dataset.art, nom: a.o.nom_court || a.o.nom || a.o.ref };
}
/** Enregistre le nouvel ordre d'un dossier (les éléments qu'on ne voit pas, filtrés ou dans un autre tableau, gardent leur place). */
function enregistrerRang(info, nouveau) {
  return changerMonOrdre(plan => {
    const rang = plan.rangs[info.dossier] || (plan.rangs[info.dossier] = {});
    const complet = rang[info.sorte] || (info.sorte === 'articles'
      ? ARTICLES.flatMap(t => tous(t).map(o => ({ t, o }))).filter(x => dossierDe(x.t, x.o) === info.dossier).sort(rangementDepot()).map(x => cleArticle(x.t, x.o))
      : TABLEAUX[info.dossier] ? [...new Set(TABLEAUX[info.dossier].flatMap(x => info.sorte === 'colonnes' ? x.colonnes.map(c => c.titre) : lignesTableau(x).map(l => l.lib)))]
        : info.freres.map(info.cle));
    rang[info.sorte] = fusionner(complet, nouveau);
    return `« ${info.nom} » est ${info.sorte === 'colonnes' ? 'déplacé' : 'rangé'} dans « ${TITRES_DOSSIERS[info.dossier]} ».`;
  });
}

/** Un petit message en bas de l'écran, qui s'en va tout seul, avec un bouton. */
function annonce(texte, bouton, action) {
  document.querySelectorAll('.annonce').forEach(x => x.remove());
  const a = el('div', { class: 'annonce', role: 'status' }, el('span', {}, texte),
    bouton ? el('button', { class: 'petit', onclick: () => { a.remove(); action(); } }, bouton) : null);
  document.body.append(a);
  setTimeout(() => a.remove(), 9000);
}

/** Fabriquer son ordre : des parties (nommées, ajoutées, retirées, montées ou descendues) et leurs dossiers, qu'on glisse par ☰. */
function fenetreMonOrdre(apres) {
  let { parties, rangs } = monOrdre() || ordreOrigine();
  const zone = el('div', { class: 'mon-ordre' }), msg = el('p', { class: 'erreur' });
  const nArticles = new Map();
  ARTICLES.forEach(t => tous(t).filter(o => o.suivi !== false).forEach(o => { const k = dossierDe(t, o); nArticles.set(k, (nArticles.get(k) || 0) + 1); }));
  const relire = () => {
    parties = [...zone.querySelectorAll('.bloc-partie')].map(b => ({ id: b.dataset.partie, titre: b.querySelector('input').value.trim() || 'Sans nom',
      dossiers: [...b.querySelectorAll('[data-dossier]')].map(x => x.dataset.dossier) }));
  };
  function dessiner() {
    vider(zone);
    parties.forEach((p, i) => {
      const monter = de => { relire(); [parties[i], parties[i + de]] = [parties[i + de], parties[i]]; dessiner(); };
      const bloc = el('div', { class: 'bloc-partie', 'data-partie': p.id },
        el('div', { class: 'rangee titre-partie' },
          el('input', { type: 'text', class: 'etire', value: p.titre, maxlength: '30', 'aria-label': 'Nom de la partie' }),
          el('button', { class: 'petit', title: 'Monter', disabled: i === 0, onclick: () => monter(-1) }, '↑'),
          el('button', { class: 'petit', title: 'Descendre', disabled: i === parties.length - 1, onclick: () => monter(1) }, '↓'),
          el('button', { class: 'petit', title: 'Retirer cette partie (ses dossiers vont dans la voisine)', disabled: parties.length === 1, onclick: () => {
            relire();
            const [x] = parties.splice(i, 1), voisine = parties[Math.max(0, i - 1)];
            voisine.dossiers.push(...x.dossiers);
            dessiner();
          } }, '✕')));
      p.dossiers.forEach(k => {
        const ligne = el('div', { class: 'ligne-colonne', 'data-dossier': k }, el('span', { class: 'poignee', title: 'Glisser pour ranger' }, '☰'),
          el('span', { class: 'etire' }, TITRES_DOSSIERS[k]), el('span', { class: 'aide' }, String(nArticles.get(k) || 0)));
        glisserDossier(ligne, zone, () => { relire(); dessiner(); });
        bloc.append(ligne);
      });
      if (!p.dossiers.length) bloc.append(el('p', { class: 'aide vide-partie' }, 'Glisse un dossier ici.'));
      zone.append(bloc);
    });
    const n = Object.keys(rangs).length;
    if (n) zone.append(el('div', { class: 'rangee' }, el('span', { class: 'aide etire' }, `${n} dossier${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''} à ta façon à l'intérieur`),
      el('button', { class: 'petit', onclick: () => { relire(); rangs = {}; dessiner(); } }, 'Remettre dans l\'ordre d\'origine')));
  }
  dessiner();
  ouvrirFenetre(el('div', {},
    el('h2', {}, '✎ Mon ordre'),
    el('p', { class: 'aide' }, 'Glisse les dossiers par ☰, d\'une partie à l\'autre si tu veux. Renomme, ajoute ou retire des parties. À l\'intérieur d\'un dossier, ça se range directement dans la page. Ça ne change que ta vue : ni le dépôt, ni celle des autres.'),
    zone,
    el('button', { class: 'second', style: 'width:100%;margin-top:8px', onclick: () => { relire(); parties.push({ id: 'p' + Date.now().toString(36), titre: 'Nouvelle partie', dossiers: [] }); dessiner(); } }, '+ Ajouter une partie'),
    msg,
    el('button', { class: 'principal', onclick: async ev => {
      const b = ev.currentTarget; relire(); b.disabled = true;
      try { await enregistrerMaVue({ ordre: 'perso', perso: { parties, rangs } }); ecrireStockage('sd_ordre', 'perso'); fermerFenetre(); apres(); }
      catch (e) { msg.textContent = e.message; b.disabled = false; }
    } }, 'Enregistrer mon ordre'),
    el('button', { class: 'second', style: 'width:100%;margin-top:8px', onclick: () => { ({ parties } = ordreOrigine()); dessiner(); } }, 'Repartir de : Alu, Zinc, Le reste'),
    el('button', { class: 'second', style: 'width:100%;margin-top:8px', onclick: fermerFenetre }, 'Annuler')),
    { fixe: true });
}
/** Glisser un dossier par sa poignée ☰ (souris et doigt), dans sa partie ou dans une autre. */
function glisserDossier(ligne, zone, fin) {
  const poignee = ligne.querySelector('.poignee');
  poignee.addEventListener('pointerdown', ev => {
    ev.preventDefault();
    ligne.classList.add('glisse');
    // (on écoute la page et pas la poignée : changer la ligne de place ferait perdre la poignée en route)
    const bouger = e => {
      e.preventDefault();
      const f = ligne.closest('.fenetre'), r = f && f.getBoundingClientRect();
      if (r) f.scrollTop += e.clientY < r.top + 50 ? -12 : e.clientY > r.bottom - 50 ? 12 : 0;      // on défile aux bords
      const blocs = [...zone.querySelectorAll('.bloc-partie')];
      const bloc = blocs.find(b => e.clientY < b.getBoundingClientRect().bottom) || blocs[blocs.length - 1];
      const autres = [...bloc.querySelectorAll('[data-dossier]')].filter(x => x !== ligne);
      const avant = autres.find(x => { const q = x.getBoundingClientRect(); return e.clientY < q.top + q.height / 2; });
      if (avant) { if (ligne.nextSibling !== avant) bloc.insertBefore(ligne, avant); }
      else if (bloc.lastChild !== ligne) bloc.append(ligne);
    };
    const lacher = () => {
      document.removeEventListener('pointermove', bouger); document.removeEventListener('pointerup', lacher); document.removeEventListener('pointercancel', lacher);
      ligne.classList.remove('glisse');
      fin();
    };
    document.addEventListener('pointermove', bouger); document.addEventListener('pointerup', lacher); document.addEventListener('pointercancel', lacher);
  });
}

// ------------------------------------------------------------------ les accessoires en tableau

const commence = debut => o => normaliser(o.nom).startsWith(normaliser(debut));
const FONDS = test => [['Fond', 'Fond '], ['Angle int.', 'Angle intérieur '], ['Angle ext.', 'Angle extérieur ']]
  .map(([titre, debut]) => ({ titre, test: o => commence(debut)(o) && test(o) }));
const dimensions = o => String(o.dimension || '').split('·').map(x => x.trim());
const PAR_DIMENSION = (...d) => d.map(x => ({ titre: x, test: o => dimensions(o).includes(x) }));
/** Par dossier, un ou plusieurs tableaux (Sanji, 18/12 : « les accessoires aussi en tableau », comme l'Excel du comptage).
 *  Sans `lignes` : une ligne par couleur, dans la norme. */
const TABLEAUX = {
  pattes: [{ colonnes: [
    { titre: 'Grandes', sous: 'gros cartons', test: o => o.famille === 'Pattes' && o.dimension === 'grandes' },
    { titre: 'Petites', sous: 'gros cartons', test: o => o.famille === 'Pattes' && o.dimension === 'petites' },
    { titre: 'Les deux', sous: 'petits cartons', test: o => o.famille === 'Pattes' && !o.dimension },
    { titre: 'Rond-carré', sous: 'cartons', test: o => o.famille === 'Ronds-carrés' }] }],
  coudes: [{ colonnes: ['lisse', 'plissé'].flatMap(g => ['Ø80', 'Ø100'].map(d => ({ titre: `${majuscule(g)} ${d}`, test: o => commence('Coude ' + g)(o) && o.dimension === d }))) }],
  naissances: [{ colonnes: ['Ø80', 'Ø100'].map(d => ({ titre: d, sous: 'universelle', test: o => commence('Naissance universelle')(o) && o.dimension === d })) }],
  fonds: [{ titre: 'G300', colonnes: FONDS(o => o.dimension === 'G300') }, { titre: 'G380', colonnes: FONDS(o => o.dimension === 'G380') },
    { titre: 'Demi-ronde', colonnes: FONDS(o => /demi-ronde/i.test(o.nom || '')) }],
  couleur: [{ colonnes: [{ titre: 'Vis autoforeuse', sous: 'sachets', test: o => o.famille === 'Visserie' }, { titre: 'Rivets', sous: 'cartons', test: o => o.famille === 'Rivets' },
    { titre: 'Silicone', sous: 'unités', test: o => o.famille === 'Silicone' }] }],
  'accessoires-zinc': [
    { titre: 'Gouttière', colonnes: PAR_DIMENSION('25', '33'), lignes: [['Crochet queue', 'Crochet queue'], ['Crochet vado', 'Crochet vado'], ['Équerre int.', 'Équerre demi-ronde intérieur'],
      ['Équerre ext.', 'Équerre demi-ronde extérieur'], ['Naissance Ø80', 'Naissance agrafable', 'Ø80'], ['Naissance Ø100', 'Naissance agrafable', 'Ø100']] },
    { titre: 'Descente', colonnes: PAR_DIMENSION('Ø80', 'Ø100'), lignes: [['Écharpe', 'Écharpe'], ['Coude', 'Coude'], ['Collier', 'Collier'], ['Jambon', 'Jambon'], ['Dévoiement', 'Dévoiement']] }],
};
/** Les lignes d'un tableau : celles qu'il donne, sinon une par couleur. */
function lignesTableau({ lignes }) {
  return lignes ? lignes.map(([lib, debut, dim]) => ({ lib, test: x => commence(debut)(x.o) && (!dim || dimensions(x.o).includes(dim)) }))
    : NORME_COULEURS.map(c => ({ lib: CODES_COULEURS[c] || majuscule(c), test: x => teinte(x.t, x.o) === c }));
}
/** Les tableaux d'un dossier ; un article qui n'y a pas sa case reste en ligne, dessous. */
function tableauxAccessoires(articles, hors, cle, rang) {
  const tout = [...articles, ...hors], places = new Set(), res = [];
  for (const tableau of TABLEAUX[cle]) {
    const rangs = ranger(lignesTableau(tableau), rang.lignes, x => x.lib), colonnes = ranger(tableau.colonnes, rang.colonnes, x => x.titre);
    const cases = rangs.map(r => colonnes.map(c => {
      const x = tout.find(y => !places.has(y.o.id) && r.test(y) && c.test(y.o));
      if (x) places.add(x.o.id);
      return x ? x.o : null;
    }));
    const utiles = colonnes.map((c, k) => k).filter(k => cases.some(l => l[k]));
    if (!utiles.length) continue;
    res.push(el('div', { class: 'grille-cadre' }, el('table', { class: 'grille-stock', 'data-dossier': cle },
      el('thead', {}, el('tr', {}, el('th', { class: tableau.titre ? 'titre-grille' : '' }, tableau.titre || ''),
        utiles.map(k => el('th', { 'data-colonne': colonnes[k].titre }, colonnes[k].titre, colonnes[k].sous ? el('div', { class: 'ep' }, colonnes[k].sous) : null)))),
      el('tbody', {}, rangs.map((r, i) => cases[i].some(Boolean)
        ? el('tr', {}, el('th', { class: 'couleur', 'data-ligne': r.lib }, r.lib), utiles.map(k => caseGrille('accessoires', cases[i][k]))) : null)))));
  }
  return [...res, ...articles.filter(x => !places.has(x.o.id)).flatMap(x => ligneArticle(x.t, x.o))];
}

// ------------------------------------------------------------------ dessiner le stock par parties

/** Le stock en parties ; `garde` filtre (recherche, filtres), `toutOuvrir` dit s'il faut tout déplier. Rend vrai s'il n'y a rien. */
function dessinerParties(liste, plan, garde, toutOuvrir, redessiner) {
  const parDossier = new Map();
  ARTICLES.flatMap(t => tous(t).map(o => ({ t, o }))).sort(rangementDepot()).forEach(x => {
    const k = dossierDe(x.t, x.o);
    if (!parDossier.has(k)) parDossier.set(k, []);
    parDossier.get(k).push(x);
  });
  const horsSeuls = etat.filtre === 'passtock', ouvrir = toutOuvrir(), enListe = affichageStock() === 'tableau';
  const compteur = l => {
    const n = l.filter(x => enAlerte(statut(x.t, x.o))).length;
    return el('span', { class: 'compte' + (n ? ' alerte' : '') }, n ? `${n} à signaler` : `${l.length} article${l.length > 1 ? 's' : ''}`);
  };
  let rien = true;
  plan.parties.forEach(p => {
    const dossiers = p.dossiers.map(cle => {
      const rang = plan.rangs[cle] || {}, tousLes = ranger(parDossier.get(cle) || [], rang.articles, x => cleArticle(x.t, x.o));
      return { cle, rang, tousLes, articles: tousLes.filter(x => (x.o.suivi === false) === horsSeuls && garde(x.t, x.o)) };
    }).filter(d => d.articles.length);
    const montres = dossiers.flatMap(d => d.articles);
    if (!montres.length && ouvrir) return;
    if (montres.length) rien = false;
    const section = el('section', { class: 'partie', 'data-partie': p.id }, el('h2', {}, p.titre, compteur(montres)));
    if (enListe) {
      const tab = dossiers.length ? tableauEntrepot({ enfants: dossiers.map(d => ({ enfants: [], articles: d.articles,
        zone: { id: `${p.id}:${d.cle}`, titre: TITRES_DOSSIERS[d.cle], dossier: d.cle } })) }, garde, toutOuvrir, redessiner) : null;
      if (tab) section.append(tab);
    } else dossiers.forEach(({ cle, rang, tousLes, articles }) => {
      // Les « hors stock » restent en gris dans les tableaux, sans recherche ni filtre (comme par étagère)
      const hors = ouvrir || horsSeuls ? [] : tousLes.filter(x => x.o.suivi === false);
      const cleOuvert = `m:${p.id}:${cle}`;
      const d = el('details', { class: 'dossier', open: ouvrir || etat.ouverts.has(cleOuvert), ontoggle: () => d.open ? etat.ouverts.add(cleOuvert) : etat.ouverts.delete(cleOuvert) },
        el('summary', { 'data-glisse-dossier': cle }, TITRES_DOSSIERS[cle], compteur(articles)));
      d.append(...(cle === 'bobines' || cle === 'descentes' ? grilleArticles(cle, articles, hors, rang)
        : TABLEAUX[cle] ? tableauxAccessoires(articles, hors, cle, rang) : articles.flatMap(x => ligneArticle(x.t, x.o))));
      section.append(d);
    });
    if (!montres.length) section.append(el('p', { class: 'aide', style: 'margin:0 4px 8px' }, 'Rien ici : glisse un dossier dans cette partie.'));
    liste.append(section);
  });
  return rien;
}

/**
 * Un seul dossier ouvert à la fois (Sanji, 18/12 : « si on en ouvre un autre derrière, le premier sera réduit ») : ouvrir un
 * dossier referme les autres, sauf ceux qui le contiennent ; celui qu'on touche ne bouge pas de l'écran.
 */
document.addEventListener('click', ev => {
  const titre = ev.target.closest('.liste-stock details.dossier > summary');
  if (!titre || ev.target.closest('button, input')) return;
  const d = titre.parentElement;
  if (d.open) return;                            // il se referme : rien à faire
  const y = titre.getBoundingClientRect().top;
  document.querySelectorAll('.liste-stock details.dossier[open]').forEach(x => { if (!x.contains(d)) x.open = false; });
  const remettre = () => { const ecart = titre.getBoundingClientRect().top - y; if (Math.abs(ecart) > 1) window.scrollBy(0, ecart); };
  remettre();
  requestAnimationFrame(remettre);               // (une fois le dossier ouvert : la page est de nouveau assez longue)
});

// ------------------------------------------------------------------ glisser dans la page (à la souris)

/** Suit la souris à partir d'un appui : une étiquette dès qu'on bouge de 8 points, puis bouger(e) ; lacher() au bout. Échap annule. */
function suivreSouris(ev, nom, { commencer, bouger, lacher, finir }) {
  const x0 = ev.clientX, y0 = ev.clientY;
  let etiquette = null;
  const avancer = e => {
    if (!etiquette) {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
      if (commencer) commencer(e, Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0));
      etiquette = el('div', { class: 'etiquette-glisse' }, nom());
      document.body.append(etiquette);
      document.body.classList.add('en-glisse');
      const s = getSelection(); if (s) s.removeAllRanges();
    }
    e.preventDefault();
    etiquette.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 10}px)`;
    if (e.clientY < 90) window.scrollBy(0, -14); else if (e.clientY > innerHeight - 50) window.scrollBy(0, 14);
    document.querySelectorAll('.visee, .pose-avant, .pose-apres').forEach(x => x.classList.remove('visee', 'pose-avant', 'pose-apres'));
    bouger(e);
  };
  const arreter = () => {
    document.removeEventListener('pointermove', avancer); document.removeEventListener('pointerup', poser);
    document.removeEventListener('pointercancel', arreter); document.removeEventListener('keydown', touche, true);
    if (etiquette) etiquette.remove();
    document.body.classList.remove('en-glisse');
    document.querySelectorAll('.visee, .pose-avant, .pose-apres').forEach(x => x.classList.remove('visee', 'pose-avant', 'pose-apres'));
    if (finir) finir();
  };
  const poser = () => {
    const glisse = !!etiquette;
    arreter();
    if (!glisse) return;
    // Le « clic » qui suit le lâcher n'ouvre ni le dossier ni la fiche
    const avaler = e => { e.stopPropagation(); e.preventDefault(); };
    document.addEventListener('click', avaler, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', avaler, { capture: true }), 50);
    lacher();
  };
  const touche = e => { if (e.key === 'Escape') arreter(); };
  document.addEventListener('pointermove', avancer); document.addEventListener('pointerup', poser);
  document.addEventListener('pointercancel', arreter); document.addEventListener('keydown', touche, true);
}

/** Un dossier dans le grand tout : sur une partie (la barre en haut, ou la page), ou juste avant un autre dossier. */
function glisserUnDossier(ev, source, plan) {
  const cle = source.dataset.glisseDossier, de = source.closest('.partie').dataset.partie;
  let barre = null, cible = null, avant = null;
  suivreSouris(ev, () => TITRES_DOSSIERS[cle], {
    commencer: () => {
      barre = el('div', { class: 'cibles-parties' }, el('span', { class: 'aide' }, 'Déposer dans :'),
        plan.parties.map(p => el('div', { class: 'cible-partie' + (p.id === de ? ' ici' : ''), 'data-cible': p.id }, p.titre)));
      document.body.append(barre);
    },
    bouger: e => {
      const dessous = document.elementFromPoint(e.clientX, e.clientY);
      const boite = dessous && dessous.closest('.cible-partie'), section = dessous && !dessous.closest('.cibles-parties') && dessous.closest('.partie');
      const titre = section && dessous.closest('[data-glisse-dossier]');
      cible = boite ? boite.dataset.cible : section ? section.dataset.partie : null;
      avant = titre && titre.dataset.glisseDossier !== cle ? titre.dataset.glisseDossier : null;
      if (cible === de && !avant) cible = null;
      if (!cible) return;
      if (avant) titre.classList.add('pose-avant');
      else document.querySelectorAll('.partie').forEach(s => s.classList.toggle('visee', s.dataset.partie === cible));
      barre.querySelectorAll('.cible-partie').forEach(b => b.classList.toggle('visee', b.dataset.cible === cible));
    },
    lacher: () => { if (cible) deplacerDossier(cle, cible, avant); },
    finir: () => { if (barre) barre.remove(); },
  });
}

/** Un article dans son dossier, une ligne ou une colonne dans son tableau : ça ne sort jamais de là. */
function glisserUnRang(ev, source) {
  let info = null, horizontal = false, sur = null, apres = false;
  suivreSouris(ev, () => info.nom, {
    commencer: (e, versLeCote) => {
      // Une case de tableau : vers le haut ou le bas, c'est sa ligne ; vers le côté, sa colonne
      if (source.matches('td') && versLeCote) source = [...source.closest('table').querySelectorAll('thead th')][source.cellIndex];
      else if (source.matches('td')) source = source.parentElement.querySelector('th[data-ligne]');
      info = rangDe(source); horizontal = info.sorte === 'colonnes';
    },
    bouger: e => {
      const p = horizontal ? e.clientX : e.clientY;
      const bords = x => { const q = x.getBoundingClientRect(); return horizontal ? [q.left, q.right] : [q.top, q.bottom]; };
      const l = info.freres;
      sur = l.find(x => p < bords(x)[1]) || l[l.length - 1];
      const [a, b] = bords(sur);
      apres = p > (a + b) / 2;
      if (sur === source) { sur = null; return; }
      (info.sorte === 'lignes' ? sur.parentElement : sur).classList.add(apres ? 'pose-apres' : 'pose-avant');
    },
    lacher: () => {
      if (!sur) return;
      const avant = info.freres.map(info.cle), cle = info.cle(source), nouveau = avant.filter(k => k !== cle);
      nouveau.splice(nouveau.indexOf(info.cle(sur)) + (apres ? 1 : 0), 0, cle);
      if (nouveau.join('¦') !== avant.join('¦')) enregistrerRang(info, nouveau);
    },
  });
}

/**
 * On attrape : le titre d'un dossier (il va dans le grand tout), une ligne d'article, une case, la couleur ou la taille d'un
 * tableau (ça se range dans son dossier). Au doigt : l'appui long › ↑ ↓, et ⚙︎ Affichage › « Modifier mon ordre ».
 */
document.addEventListener('pointerdown', ev => {
  if (ev.pointerType !== 'mouse' || ev.button !== 0 || etat.onglet !== 'stock' || etat.fenetre || etat.selection) return;
  if (ev.target.closest('button, input, select, textarea, a, .detail')) return;
  const source = ev.target.closest('.partie [data-glisse-dossier], .partie [data-ligne], .partie [data-colonne], .partie [data-art]');
  const plan = source && planActuel();
  if (!plan) return;
  if (source.dataset.glisseDossier) { glisserUnDossier(ev, source, plan); return; }
  // Trié par une colonne (en liste), l'ordre à la main ne se verrait pas
  if (source.matches('tr') && triActuel()) return;
  glisserUnRang(ev, source);
});

// ------------------------------------------------------------------ le menu d'un article (clic droit, appui long)

/** L'article d'un élément marqué data-art="table|id". */
function articleDe(e) {
  const [t, ...id] = String(e.dataset.art || '').split('|');
  const o = ARTICLES.includes(t) ? trouver(t, id.join('|')) : null;
  return o ? { t, o } : null;
}
const marqueArticle = (t, o) => ({ 'data-art': cleArticle(t, o) });

let menuArticle = null, menuOuvertLe = 0, menuDefile = 0;
function fermerMenuArticle() { if (menuArticle) { menuArticle.remove(); menuArticle = null; } }

function ouvrirMenuArticle(t, o, x, y, source, apres = {}) {
  fermerMenuArticle();
  const s = statut(t, o), vu = !!o.alerte_vue, hors = o.suivi === false;
  const redessiner = () => etat.onglet === 'stock' && etat.redessinerStock ? etat.redessinerStock() : principal(etat.onglet);
  const faire = f => () => { fermerMenuArticle(); f(); };
  const enregistrer = champs => faire(async () => { try { await ecrire(t, o.id, champs); redessiner(); } catch (e) { alert(e.message); } });
  const ligne = (lib, action) => el('button', { type: 'button', role: 'menuitem', onclick: action }, lib);
  // Ranger dans son dossier (dans un tableau : sa ligne), un cran à la fois ; le menu reste ouvert
  const dansPartie = source && source.closest('.partie'), dansTableau = dansPartie && source.matches('td');
  const repere = !dansPartie || (source.matches('tr') && triActuel()) ? null : dansTableau ? source.parentElement.querySelector('th[data-ligne]') : source;
  const infoRang = repere && rangDe(repere), cleRang = infoRang && infoRang.cle(repere), tableRang = dansTableau ? source.closest('table') : null;
  const numTable = tableRang ? [...dansPartie.querySelectorAll(`table[data-dossier="${infoRang.dossier}"]`)].indexOf(tableRang) : 0;
  const cran = async de => {
    // (la page a pu être redessinée depuis le dernier cran : on retrouve l'élément)
    const racine = dansTableau ? document.querySelectorAll(`.partie table[data-dossier="${infoRang.dossier}"]`)[numTable] : document.querySelector('.liste-stock');
    const e = racine && [...racine.querySelectorAll(dansTableau ? 'th[data-ligne]' : '.article[data-art], tr[data-art]')].find(z => infoRang.cle(z) === cleRang);
    const info = e && rangDe(e);
    if (!info) return;
    const l = info.freres.map(info.cle), i = l.indexOf(cleRang), j = i + de;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    await enregistrerRang(info, l);
    menuDefile = window.scrollY;                 // (la page redessinée a pu bouger un peu : le menu reste)
  };
  const rouvrir = suite => ouvrirMenuArticle(t, trouver(t, o.id) || o, x, y, source, suite);
  menuArticle = ajouterA(el('div', { class: 'menu-article', role: 'menu' }),
    el('div', { class: 'menu-titre' }, o.nom_court || o.nom || o.ref, el('span', {}, `${o.ref || ''} · ${valeurCourte(t, o) || LIBELLES[s]}`)),
    ...blocsCommande(t, o, apres, rouvrir),
    hors ? null : ligne('🔢 Compter', faire(() => fenetreCompter(t, o, { outils: true }))),
    ligne('🕐 Voir l\'historique', faire(() => fenetreHistorique(t, o))),
    ligne('⚙︎ Modifier l\'article', faire(() => editeurArticle(t, o))),
    enAlerte(s) && s !== 'MANQUE' ? ligne(vu ? '☑ Vu : enlever' : '☐ Marquer « Vu »',
      enregistrer(vu ? { alerte_vue: null, alerte_vue_par: null } : { alerte_vue: new Date().toISOString(), alerte_vue_par: etat.identifiant })) : null,
    hors ? ligne('↩ Remettre en stock', enregistrer({ suivi: true }))
      : ligne('⊘ Passer en hors stock', faire(async () => {
        if (!(await confirmer(`« ${o.nom_court || o.nom} » passe en hors stock : il sort du stock, des alertes et des routines, pour tout le monde. D'accord ?`))) return;
        try { await ecrire(t, o.id, { suivi: false }); redessiner(); } catch (e) { alert(e.message); }
      })),
    infoRang && infoRang.freres.length > 1 ? el('div', { class: 'menu-deplacer' }, el('span', {}, `Ranger « ${infoRang.nom} » dans « ${TITRES_DOSSIERS[infoRang.dossier]} » :`),
      el('div', { class: 'rangee' }, el('button', { type: 'button', class: 'petit', onclick: () => cran(-1) }, '↑ Plus haut'),
        el('button', { type: 'button', class: 'petit', onclick: () => cran(1) }, '↓ Plus bas'))) : null);
  document.body.append(menuArticle);
  menuOuvertLe = Date.now(); menuDefile = window.scrollY;
  // Toujours entier dans l'écran
  const r = menuArticle.getBoundingClientRect();
  menuArticle.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  menuArticle.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  // Sur ordinateur, la case de la commande attend le nombre : on tape au pavé numérique, puis Entrée (au doigt, rien
  // ne s'ouvre tout seul : le clavier du téléphone cacherait le menu)
  const champ = menuArticle.querySelector('input.commande-n');
  if (champ && matchMedia('(pointer: fine)').matches) champ.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ passer commande (dans le menu d'un article)

/**
 * Sanji, 22/12 : « dans le menu déroulant il y ait une case passer commande qui peut remplir directement en notant le
 * nombre de bobines neuves qu'il veut, et juste ça me fait une liste à moi en mode bloc-notes » ; « qu'il le note avec
 * son pavé numérique » ; « avec un petit rappel de la quantité de mètres par bobine quand elles sont neuves, pareil pour
 * les descentes la quantité par carton en mètres et en descentes ». Une ligne de la table `commandes` par commande ;
 * Yannick les coche dans l'appli (« Commandes du patron »). Tant qu'une commande n'est ni cochée ni annulée, le menu de
 * l'article la rappelle : « Déjà commandé ».
 */
function commandesEnCours(t, o) {
  return tous('commandes').filter(c => c.article_table === t && c.article_id === o.id && !c.fait)
    .sort((a, b) => String(a.cree_le || '').localeCompare(String(b.cree_le || '')));
}
/** « 1 bobine neuve », « 2 bobines neuves » : l'unité est rangée au pluriel, le singulier perd les « s » (comme l'appli). */
function nombreCommande(n, plusieurs) {
  const u = n >= 2 ? plusieurs : String(plusieurs).split(' ').map(m => m.replace(/s$/, '')).join(' ');
  return `${nombreJoli(n)} ${u}`;
}
/** Ce qu'il y a dans un carton : « 20 pièces » ; un fond, moitié gauches, moitié droites (Sanji, 22/12 : « fond 25 gauche et 25 droite »). */
function contenuCarton(o, pc) {
  const ref = String(o.ref || o.id || '').toUpperCase();
  if (ref.startsWith('FON-') && pc % 2 === 0) return `${nombreJoli(pc / 2)} gauches + ${nombreJoli(pc / 2)} droites`;
  // Les pattes Gutti, comptées en cartons : 30 paires par carton (Sanji, 22/12)
  if (ref.startsWith('PAT-') && String(o.unite || '').toLowerCase().startsWith('carton')) return nombreCommande(pc, 'paires');
  return nombreCommande(pc, 'pièces');
}
/** Ce qu'on commande pour cet article (au pluriel) et le petit rappel de ce que ça fait. */
function uniteCommande(t, o) {
  const pc = num(o.par_carton);
  if (t === 'bobines') return { unite: 'bobines neuves', rappel: `Une bobine neuve : ${nombreJoli(longueurNeuve(o))} m` };
  if (t === 'descentes') return { unite: 'cartons', rappel: pc > 0 ? `1 carton = ${nombreCommande(pc, 'descentes')} = ${nombreJoli(pc * longueurTuyau())} m` : null };
  // Compté en cartons fermés + l'ouvert (« mixte », les pattes Gutterkel : 700 par carton) : on commande des cartons
  if ((o.mode || 'quantite') === 'mixte') return { unite: 'cartons', rappel: pc > 0 ? `1 carton = ${contenuCarton(o, pc)}` : null };
  const u = String(o.unite || '').trim().replace(/\(s\)$/, 's') || 'unités';
  const l = longueurUnite(o);
  if (enCartonsEtUnites(o)) return { unite: 'cartons', rappel: `1 carton = ${nombreCommande(pc, u)}` + (l ? ` = ${nombreJoli(pc * l)} m` : '') };
  if (l) return { unite: u, rappel: `${nombreCommande(1, u)} = ${nombreJoli(l)} m` };
  // Compté en cartons, avec ce qu'il y a dedans (Sanji, 22/12 : fonds, angles intérieurs et extérieurs, G300, G380, demi-ronde)
  if (u.toLowerCase().startsWith('carton') && pc > 0) return { unite: 'cartons', rappel: `1 carton = ${contenuCarton(o, pc)}` };
  return { unite: u, rappel: null };
}

/** « 2027-01-05 » → « 05/01 » (l'année seulement si ce n'est pas celle-ci). */
function jourDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? `${m[3]}/${m[2]}` + (m[1] !== String(new Date().getFullYear()) ? `/${m[1]}` : '') : String(s || '');
}
const aujourdhuiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function blocsCommande(t, o, apres, rouvrir) {
  const enCours = commandesEnCours(t, o), uc = uniteCommande(t, o);
  // Sanji, 22/12 : « possibilité de mettre une date si c'est quelque chose à commander pour plus tard » (facultatif)
  const quand = el('input', { type: 'date', class: 'commande-date', min: aujourdhuiIso(), 'aria-label': 'Pour le (facultatif)' });
  // (« numeric » et pas « decimal » : le pavé du site s'ouvrirait en bas de l'écran, et le toucher fermerait le menu)
  const champ = el('input', { type: 'text', inputmode: 'numeric', class: 'commande-n', autocomplete: 'off', 'aria-label': `Combien de ${uc.unite} ?` });
  const msg = el('div', { class: 'commande-msg' });
  const bouton = el('button', { type: 'button', class: 'principal' }, 'Ajouter');
  const ajouter = async () => {
    const n = num(String(champ.value).trim().replace(',', '.'));
    if (n === null || n <= 0 || n >= 100000) { msg.textContent = 'Tape un nombre, puis Entrée.'; champ.focus(); return; }
    bouton.disabled = true;
    try {
      await ecrire('commandes', `C-${Date.now().toString(36)}-${hex(2)}`, { article_table: t, article_id: o.id,
        article_nom: String(o.nom_court || o.nom || o.ref || '').slice(0, 200), quantite: n, unite: uc.unite,
        demande_par: etat.identifiant, fait: false, supprime: false, pour_le: quand.value || null,
        cree_le: new Date().toISOString() });   // (cree_le : pour la copie locale ; le document met le sien)
      rouvrir({ ajoute: nombreCommande(n, uc.unite) + (quand.value ? `, pour le ${jourDate(quand.value)}` : '') });
    } catch (e) { msg.textContent = e.message; bouton.disabled = false; }
  };
  bouton.addEventListener('click', ajouter);
  champ.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ajouter(); } });
  quand.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ajouter(); } });
  champ.addEventListener('input', () => { msg.textContent = ''; });
  return [
    apres.ajoute ? el('div', { class: 'menu-ok' }, `✓ Ajouté à la liste de Yannick : ${apres.ajoute}`) : null,
    apres.annule ? el('div', { class: 'menu-ok annule' }, 'Commande annulée') : null,
    ...enCours.map(c => el('div', { class: 'menu-deja' },
      el('span', {}, `📦 Déjà commandé : ${nombreCommande(num(c.quantite) ?? 0, c.unite || uc.unite)}` + (c.pour_le ? `, pour le ${jourDate(c.pour_le)}` : ''),
        el('small', {}, [c.demande_par ? `par ${c.demande_par}` : null, c.cree_le ? `le ${jourHeure(c.cree_le)}` : null].filter(Boolean).join(', ') + ' (pas encore traité)')),
      el('button', { type: 'button', class: 'petit', onclick: async ev => {
        ev.target.disabled = true;
        try { await ecrire('commandes', c.id, { supprime: true }); rouvrir({ annule: true }); }
        catch (e) { alert(e.message); ev.target.disabled = false; }
      } }, '✕ Annuler'))),
    el('div', { class: 'menu-commande' },
      el('div', { class: 'titre' }, enCours.length ? '🛒 En commander encore' : '🛒 Passer commande'),
      el('div', { class: 'rangee-cmd' }, champ, el('span', { class: 'u' }, uc.unite), bouton),
      uc.rappel ? el('div', { class: 'rappel' }, uc.rappel) : null,
      el('label', { class: 'commande-pour' }, '📅 Pour plus tard (facultatif) : ', quand),
      msg)];
}

document.addEventListener('contextmenu', ev => {
  if (menuArticle && menuArticle.contains(ev.target)) { ev.preventDefault(); return; }
  const e = ev.target.closest('[data-art]');
  if (!e || ev.target.closest('input, textarea, select')) return;
  const x = articleDe(e);
  if (!x) return;
  ev.preventDefault();
  if (Date.now() - menuOuvertLe > 900 || !menuArticle) ouvrirMenuArticle(x.t, x.o, ev.clientX, ev.clientY, e);   // (l'appui long l'a peut-être déjà ouvert)
});
// L'iPhone ne signale pas l'appui long au site : on le mesure nous-mêmes (une demi-seconde sans bouger)
let appui = null;
document.addEventListener('touchstart', ev => {
  if (appui) clearTimeout(appui.minuteur);
  appui = null;
  const e = ev.touches.length === 1 && ev.target.closest('[data-art]');
  if (!e || ev.target.closest('input, textarea, select')) return;
  const { clientX: x, clientY: y } = ev.touches[0];
  const a = { x, y, ouvert: false };
  a.minuteur = setTimeout(() => {
    const art = articleDe(e);
    if (art && !menuArticle) ouvrirMenuArticle(art.t, art.o, x, y, e);
    a.ouvert = true;
  }, 500);
  appui = a;
}, { passive: true });
document.addEventListener('touchmove', ev => {
  if (appui && !appui.ouvert && Math.hypot(ev.touches[0].clientX - appui.x, ev.touches[0].clientY - appui.y) > 10) { clearTimeout(appui.minuteur); appui = null; }
}, { passive: true });
document.addEventListener('touchend', ev => {
  if (!appui) return;
  clearTimeout(appui.minuteur);
  if (appui.ouvert && ev.cancelable) ev.preventDefault();        // lever le doigt ne touche pas ce qu'il y a dessous
  appui = null;
}, { passive: false });
document.addEventListener('touchcancel', () => { if (appui) { clearTimeout(appui.minuteur); appui = null; } });
document.addEventListener('pointerdown', ev => { if (menuArticle && !menuArticle.contains(ev.target)) fermerMenuArticle(); }, true);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') fermerMenuArticle(); });
// (pendant qu'on tape une commande, le clavier du téléphone peut faire défiler la page : le menu reste)
window.addEventListener('scroll', () => {
  if (menuArticle && menuArticle.contains(document.activeElement)) return;
  if (Math.abs(window.scrollY - menuDefile) > 60) fermerMenuArticle();
}, { passive: true });
