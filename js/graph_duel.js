// =====================================================================
//  Le "duel" : un type contre les 17 autres, en attaque ET en défense
//  Graphique en papillon : à gauche les dégâts SUBIS, à droite les dégâts INFLIGÉS.
//  Variable visuelle principale : LONGUEUR de la barre = multiplicateur de dégâts
//  (la longueur est la variable la plus précise pour une quantité).
//  Couleur : vert = avantage pour le type choisi, rose = désavantage.
//  Les multiplicateurs viennent de csv/tableau_types_pokemon.csv (source unique).
// =====================================================================
import {
    NOMS_TYPES as NOMS, couleurType, urlIcone, imgIcone,
    chargerEfficacites, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable, masquerSiErreur
} from "./commun.js";

// ---------- Couleurs des barres (vert = bon pour le type choisi) ----------
const COUL_ATT = { 2: "#6aa95a", 1: "#e4e4e8", 0.5: "#f6b9be", 0: "#3a3a3c" };
const COUL_DEF = { 4: "#c94a57", 2: "#f28b93", 1: "#e4e4e8", 0.5: "#c4e3b3", 0.25: "#6aa95a", 0: "#3a3a3c" };
const fmt = m => m === 0 ? "0" : m === 0.5 ? "½" : m === 0.25 ? "¼" : String(m);

// ---------- Géométrie ----------
const LIGNE = 30;           // hauteur d'une ligne
const HAUT = 84;            // espace pour les titres
const UNITE = 62;           // largeur de la barre pour un multiplicateur de ×1
const GOUTTIERE = 138;      // colonne centrale (icône + nom)
const MAXI = 4;             // échelle commune aux deux côtés : de ×0 à ×4

// Échelle de longueur : multiplicateur (×0 à ×4) -> longueur de la barre en pixels.
// La même échelle sert des deux côtés, pour pouvoir comparer attaque et défense.
const echelleLongueur = d3.scaleLinear().domain([0, MAXI]).range([0, MAXI * UNITE]);
// ×0 ("aucun effet") donnerait une barre invisible : on dessine un petit rectangle sombre
const longueur = m => m === 0 ? 6 : echelleLongueur(m);

const X_GAUCHE = 46 + echelleLongueur(MAXI);    // axe des barres de défense (elles vont vers la gauche)
const X_DROITE = X_GAUCHE + GOUTTIERE;          // axe des barres d'attaque (elles vont vers la droite)
const W = X_DROITE + echelleLongueur(MAXI) + 46;
const H = HAUT + NOMS.length * LIGNE + 16;

// Échelle verticale : un type adverse -> la position de sa ligne (le domaine change avec le tri)
const y = d3.scaleBand().range([HAUT, HAUT + NOMS.length * LIGNE]);

const svg = d3.select("#duel").append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "group")
    .attr("aria-label", "Dégâts subis et infligés par un type contre chacun des 18 types");
const gFond = svg.append("g");
const gLignes = svg.append("g");
const infobulle = creerInfobulle();

// Titres des deux côtés
const titre = (x, y, classe, texte) =>
    svg.append("text").attr("class", classe).attr("x", x).attr("y", y).attr("text-anchor", "middle").text(texte);
const milieuGauche = X_GAUCHE - echelleLongueur(2);
const milieuDroite = X_DROITE + echelleLongueur(2);
titre(milieuGauche, 22, "duel-titre", "DÉGÂTS SUBIS");
titre(milieuGauche, 40, "duel-sous-titre", "quand l'adversaire l'attaque");
titre(milieuDroite, 22, "duel-titre", "DÉGÂTS INFLIGÉS");
titre(milieuDroite, 40, "duel-sous-titre", "quand il attaque l'adversaire");
titre(X_GAUCHE + GOUTTIERE / 2, HAUT - 12, "duel-sous-titre", "Adversaire");

// Graduations (×1, ×2, ×4) de chaque côté
[1, 2, 4].forEach(k => {
    [X_GAUCHE - echelleLongueur(k), X_DROITE + echelleLongueur(k)].forEach(x => {
        gFond.append("line").attr("class", "duel-grille")
            .attr("x1", x).attr("x2", x).attr("y1", HAUT - 8).attr("y2", H - 10);
        gFond.append("text").attr("class", "duel-grad")
            .attr("x", x).attr("y", HAUT - 12).attr("text-anchor", "middle").text("×" + k);
    });
});
[X_GAUCHE, X_DROITE].forEach(x =>
    gFond.append("line").attr("class", "duel-axe")
        .attr("x1", x).attr("x2", x).attr("y1", HAUT - 8).attr("y2", H - 10));

chargerEfficacites().then(eff => {
    // ---------- Sélection du type ----------
    let type1 = "Feu";
    let type2 = "";

    const boutons = d3.select("#choix-types").selectAll("button").data(NOMS).join("button")
        .attr("class", "type-btn").attr("type", "button")
        .style("--c", d => couleurType(d))
        .on("click", (e, d) => choisir(d));
    // Icône introuvable : on l'enlève du bouton (le CSS ajuste alors la marge du texte)
    boutons.append("img").attr("src", urlIcone).attr("alt", "")
        .on("error", function () { d3.select(this).remove(); });
    boutons.append("span").text(d => d);

    const selType2 = d3.select("#select-type2");
    selType2.selectAll("option").data(["", ...NOMS]).join("option")
        .attr("value", d => d).text(d => d === "" ? "— Aucun —" : d);
    selType2.on("change", () => {
        type2 = selType2.property("value");
        if (type2 === type1) { type2 = ""; selType2.property("value", ""); }
        maj();
    });
    d3.select("#select-tri").on("change", maj);

    function choisir(t) {
        type1 = t;
        if (type2 === t) { type2 = ""; selType2.property("value", ""); }
        maj();
    }

    function contenuInfobulle(d) {
        return `<div class="titre-infobulle">${imgIcone(d.type)}${d.type}</div>` +
            `Il subit : <strong>${d.def === 0 ? "aucun dégât" : "×" + fmt(d.def)}</strong><br>` +
            `Il inflige : <strong>${d.att === 0 ? "aucun dégât" : "×" + fmt(d.att)}</strong><br>` +
            `<span class="infobulle-note">Clique pour choisir ce type</span>`;
    }

    // ---------- Mise à jour ----------
    function maj() {
        boutons.classed("actif", d => d === type1).classed("actif2", d => d === type2)
            .attr("aria-pressed", d => d === type1);

        // Pour chaque adversaire : dégâts infligés (meilleur des types) et dégâts subis (produit)
        const lignes = NOMS.map(o => ({
            type: o,
            att: Math.max(...[type1, type2].filter(Boolean).map(t => eff[t][o])),
            def: eff[o][type1] * (type2 ? eff[o][type2] : 1)
        }));

        // Tri
        const tri = d3.select("#select-tri").property("value");
        const ordre = [...lignes];
        if (tri === "attaque") ordre.sort((a, b) => b.att - a.att || NOMS.indexOf(a.type) - NOMS.indexOf(b.type));
        if (tri === "defense") ordre.sort((a, b) => b.def - a.def || NOMS.indexOf(a.type) - NOMS.indexOf(b.type));
        y.domain(ordre.map(d => d.type));

        const t = d3.transition().duration(600).ease(d3.easeCubicInOut);

        // 1. Création des lignes (une seule fois : les 18 types adverses ne changent jamais)
        gLignes.selectAll("g.duel-ligne").data(lignes, d => d.type).join(enter => {
            const g = enter.append("g")
                .attr("class", "duel-ligne")
                .attr("transform", d => `translate(0,${y(d.type)})`)
                .on("click", (e, d) => choisir(d.type))
                .call(sel => rendreActivable(sel, (e, d) => choisir(d.type), d => `Choisir le type ${d.type}`))
                .call(sel => brancherInfobulle(sel, infobulle, contenuInfobulle));

            const milieu = LIGNE / 2 - 1;
            // fond de survol sur toute la largeur
            g.append("rect").attr("class", "duel-survol")
                .attr("width", W).attr("height", LIGNE - 2).attr("rx", 8);
            // défense : barre + valeur, à gauche
            g.append("rect").attr("class", "barre-def")
                .attr("y", 5).attr("height", LIGNE - 12).attr("rx", 4);
            g.append("text").attr("class", "val-def")
                .attr("y", milieu).attr("dominant-baseline", "central").attr("text-anchor", "end");
            // attaque : barre + valeur, à droite
            g.append("rect").attr("class", "barre-att")
                .attr("x", X_DROITE).attr("y", 5).attr("height", LIGNE - 12).attr("rx", 4);
            g.append("text").attr("class", "val-att")
                .attr("y", milieu).attr("dominant-baseline", "central").attr("text-anchor", "start");
            // au centre : pastille de couleur + icône + nom de l'adversaire
            g.append("circle")
                .attr("cx", X_GAUCHE + 17).attr("cy", milieu).attr("r", 11)
                .attr("fill", d => couleurType(d.type));
            g.append("image")
                .attr("href", d => urlIcone(d.type))
                .attr("x", X_GAUCHE + 6).attr("y", LIGNE / 2 - 12).attr("width", 22).attr("height", 22)
                .call(masquerSiErreur);
            g.append("text").attr("class", "duel-nom")
                .attr("x", X_GAUCHE + 36).attr("y", milieu).attr("dominant-baseline", "central")
                .text(d => d.type);
            return g;
        });

        // 2. Mise à jour à chaque changement de type ou de tri
        const g = gLignes.selectAll("g.duel-ligne");
        g.classed("choisi", d => d.type === type1 || d.type === type2);
        g.transition(t).attr("transform", d => `translate(0,${y(d.type)})`);

        const texteValeur = m => m === 0 ? "aucun effet" : "×" + fmt(m);

        // Défense : la barre part de l'axe gauche et s'étend vers la gauche
        g.select(".barre-def").transition(t)
            .attr("x", d => X_GAUCHE - longueur(d.def))
            .attr("width", d => longueur(d.def))
            .attr("fill", d => COUL_DEF[d.def]);
        g.select(".val-def")
            .text(d => texteValeur(d.def))
            .classed("fort", d => d.def >= 2)
            .transition(t).attr("x", d => X_GAUCHE - longueur(d.def) - 6);

        // Attaque : la barre part de l'axe droit et s'étend vers la droite
        g.select(".barre-att").transition(t)
            .attr("width", d => longueur(d.att))
            .attr("fill", d => COUL_ATT[d.att]);
        g.select(".val-att")
            .text(d => texteValeur(d.att))
            .classed("fort", d => d.att >= 2)
            .transition(t).attr("x", d => X_DROITE + longueur(d.att) + 6);

        // Bilan chiffré
        const forces = lignes.filter(d => d.att >= 2).length;
        const faibles = lignes.filter(d => d.def >= 2).length;
        const resist = lignes.filter(d => d.def > 0 && d.def < 1).length;
        const immun = lignes.filter(d => d.def === 0).length;
        const s = n => n > 1 ? "s" : "";
        const nom = type2 ? `${type1} / ${type2}` : type1;
        const icones = imgIcone(type1, "icone-fiche") + (type2 ? imgIcone(type2, "icone-fiche") : "");
        d3.select("#bilan").html(
            `<div class="bilan-titre">${icones}<h2>${nom}</h2></div>` +
            `<ul class="bilan-chiffres">` +
            `<li class="b-vert"><strong>${forces}</strong> type${s(forces)} qu'il bat (×2 ou plus)</li>` +
            `<li class="b-rouge"><strong>${faibles}</strong> faiblesse${s(faibles)}</li>` +
            `<li class="b-vert"><strong>${resist}</strong> résistance${s(resist)}</li>` +
            `<li class="b-noir"><strong>${immun}</strong> immunité${s(immun)}</li>` +
            `</ul>` +
            (type2 ? `<p class="note">Double type : les dégâts subis sont multipliés entre eux (ex. ×2 et ×2 = ×4). ` +
                `En attaque, on garde le meilleur des deux types.</p>` : "")
        );
    }

    maj();
}).catch(erreur => {
    console.error("Erreur lors de la lecture du CSV :", erreur);
    afficherErreur("#duel");
});
