// =====================================================================
//  Le "duel" : un type contre les 17 autres, en attaque ET en défense
//  Graphique en papillon : à gauche les dégâts SUBIS, à droite les dégâts INFLIGÉS.
//  Variable visuelle principale : LONGUEUR de la barre = multiplicateur de dégâts
//  (la longueur est la variable la plus précise pour une quantité).
//  Couleur : vert = avantage pour le type choisi, rouge = désavantage.
//  Les multiplicateurs viennent de csv/tableau_types_pokemon.csv (source unique).
// =====================================================================
import {
    NOMS_TYPES as NOMS, couleurType, urlIcone, imgIcone,
    chargerEfficacites, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable
} from "./commun.js";

// ---------- Couleurs des barres (vert = bon pour le type choisi) ----------
const COUL_ATT = { 2: "#3f8f4e", 1: "#d9d4c0", 0.5: "#f1a08a", 0: "#1d2b24" };
const COUL_DEF = { 4: "#9e2a14", 2: "#e0482a", 1: "#d9d4c0", 0.5: "#a9d18e", 0.25: "#3f8f4e", 0: "#1d2b24" };
const fmt = m => m === 0 ? "0" : m === 0.5 ? "½" : m === 0.25 ? "¼" : String(m);

// ---------- Géométrie ----------
const LIGNE = 30;           // hauteur d'une ligne
const HAUT = 84;            // espace pour les titres
const UNITE = 62;           // largeur de la barre pour un multiplicateur de ×1
const GOUTTIERE = 138;      // colonne centrale (icône + nom)
const MAXI = 4;             // échelle commune aux deux côtés : de ×0 à ×4
const X_GAUCHE = 46 + MAXI * UNITE;             // départ des barres de défense (elles vont vers la gauche)
const X_DROITE = X_GAUCHE + GOUTTIERE;          // départ des barres d'attaque (elles vont vers la droite)
const W = X_DROITE + MAXI * UNITE + 46;
const H = HAUT + NOMS.length * LIGNE + 16;
const longueur = m => m === 0 ? 6 : m * UNITE;  // un petit rectangle sombre pour "aucun effet"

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
titre(X_GAUCHE - 2 * UNITE, 22, "duel-titre", "DÉGÂTS SUBIS");
titre(X_GAUCHE - 2 * UNITE, 40, "duel-sous-titre", "quand l'adversaire l'attaque");
titre(X_DROITE + 2 * UNITE, 22, "duel-titre", "DÉGÂTS INFLIGÉS");
titre(X_DROITE + 2 * UNITE, 40, "duel-sous-titre", "quand il attaque l'adversaire");
titre(X_GAUCHE + GOUTTIERE / 2, HAUT - 12, "duel-sous-titre", "Adversaire");

// Graduations (×1, ×2, ×4) de chaque côté
[1, 2, 4].forEach(k => {
    [X_GAUCHE - k * UNITE, X_DROITE + k * UNITE].forEach(x => {
        gFond.append("line").attr("class", "duel-grille").attr("x1", x).attr("x2", x).attr("y1", HAUT - 8).attr("y2", H - 10);
        gFond.append("text").attr("class", "duel-grad").attr("x", x).attr("y", HAUT - 12).attr("text-anchor", "middle").text("×" + k);
    });
});
[X_GAUCHE, X_DROITE].forEach(x =>
    gFond.append("line").attr("class", "duel-axe").attr("x1", x).attr("x2", x).attr("y1", HAUT - 8).attr("y2", H - 10));

chargerEfficacites().then(eff => {
    // ---------- Sélection du type ----------
    let type1 = "Feu";
    let type2 = "";

    const boutons = d3.select("#choix-types").selectAll("button").data(NOMS).join("button")
        .attr("class", "type-btn").attr("type", "button")
        .style("--c", d => couleurType(d))
        .on("click", (e, d) => choisir(d));
    boutons.append("img").attr("src", urlIcone).attr("alt", "").on("error", function () { d3.select(this).remove(); });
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
        const rang = new Map(ordre.map((d, i) => [d.type, i]));

        const t = d3.transition().duration(600).ease(d3.easeCubicInOut);

        gLignes.selectAll("g.duel-ligne").data(lignes, d => d.type).join(enter => {
            const g = enter.append("g").attr("class", "duel-ligne")
                .attr("transform", d => `translate(0,${HAUT + rang.get(d.type) * LIGNE})`)
                .on("click", (e, d) => choisir(d.type))
                .call(sel => rendreActivable(sel, (e, d) => choisir(d.type), d => `Choisir le type ${d.type}`))
                .call(sel => brancherInfobulle(sel, infobulle, contenuInfobulle));
            g.append("rect").attr("class", "duel-survol").attr("x", 0).attr("width", W).attr("y", 0).attr("height", LIGNE - 2).attr("rx", 8);
            g.append("rect").attr("class", "barre-def").attr("y", 5).attr("height", LIGNE - 12).attr("rx", 4);
            g.append("text").attr("class", "val-def").attr("y", LIGNE / 2 - 1).attr("dominant-baseline", "central").attr("text-anchor", "end");
            g.append("rect").attr("class", "barre-att").attr("y", 5).attr("height", LIGNE - 12).attr("rx", 4).attr("x", X_DROITE);
            g.append("text").attr("class", "val-att").attr("y", LIGNE / 2 - 1).attr("dominant-baseline", "central").attr("text-anchor", "start");
            // pastille de couleur + icône + nom de l'adversaire
            g.append("circle").attr("cx", X_GAUCHE + 17).attr("cy", LIGNE / 2 - 1).attr("r", 11).attr("fill", d => couleurType(d.type));
            g.append("image").attr("href", d => urlIcone(d.type)).attr("x", X_GAUCHE + 6).attr("y", LIGNE / 2 - 12)
                .attr("width", 22).attr("height", 22).on("error", function () { d3.select(this).remove(); });
            g.append("text").attr("class", "duel-nom").attr("x", X_GAUCHE + 36).attr("y", LIGNE / 2 - 1)
                .attr("dominant-baseline", "central").text(d => d.type);
            return g;
        });

        const g = gLignes.selectAll("g.duel-ligne");
        g.classed("choisi", d => d.type === type1 || d.type === type2);
        g.transition(t).attr("transform", d => `translate(0,${HAUT + rang.get(d.type) * LIGNE})`);

        g.select(".barre-def").transition(t)
            .attr("x", d => X_GAUCHE - longueur(d.def)).attr("width", d => longueur(d.def)).attr("fill", d => COUL_DEF[d.def]);
        g.select(".val-def").transition(t).attr("x", d => X_GAUCHE - longueur(d.def) - 6);
        g.select(".val-def").text(d => d.def === 0 ? "aucun effet" : "×" + fmt(d.def))
            .classed("fort", d => d.def >= 2).classed("bon", d => d.def < 1);

        g.select(".barre-att").transition(t)
            .attr("width", d => longueur(d.att)).attr("fill", d => COUL_ATT[d.att]);
        g.select(".val-att").transition(t).attr("x", d => X_DROITE + longueur(d.att) + 6);
        g.select(".val-att").text(d => d.att === 0 ? "aucun effet" : "×" + fmt(d.att))
            .classed("fort", d => d.att >= 2).classed("bon", d => d.att < 1);

        // Bilan chiffré
        const forces = lignes.filter(d => d.att >= 2).length;
        const faibles = lignes.filter(d => d.def >= 2).length;
        const resist = lignes.filter(d => d.def > 0 && d.def < 1).length;
        const immun = lignes.filter(d => d.def === 0).length;
        const s = n => n > 1 ? "s" : "";
        const nom = type2 ? `${type1} / ${type2}` : type1;
        d3.select("#bilan").html(
            `<div class="bilan-titre">${imgIcone(type1, "icone-fiche")}${type2 ? imgIcone(type2, "icone-fiche") : ""}<h2>${nom}</h2></div>` +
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
