// =====================================================================
//  Statistiques de base par génération
//  1. Courbe : moyenne + bande interquartile + médiane d'une statistique
//  2. Tableau coloré : profil de chaque génération sur les 7 statistiques
// =====================================================================
import {
    STATS, NOMS_GEN, echapper, decimal, libelleGen,
    chargerPokemon, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable,
    listeGenerations, creerTransitions
} from "./commun.js";

const infobulle = creerInfobulle();
const TOUTES_STATS = ["Total", ...STATS];
const LIBELLES = {
    Total: "Total des statistiques",
    PV: "Points de vie (PV)",
    "Atq. Spé.": "Attaque spéciale",
    "Déf. Spé.": "Défense spéciale"
};
const libelleStat = s => LIBELLES[s] ?? s;
const arrondi = d3.format(".0f");
// Une ligne "libellé ........ valeur" dans l'infobulle
const ligneInfo = (libelle, valeur) =>
    `<div class="infobulle-ligne"><span>${libelle}</span><strong>${valeur}</strong></div>`;

// ---------------------------------------------------------------------
// Graphique 1 : évolution
// ---------------------------------------------------------------------
const E = { largeur: 900, hauteur: 380, marge: { haut: 20, droite: 24, bas: 56, gauche: 52 } };
const svgE = d3.select("#evolution").append("svg")
    .attr("viewBox", `0 0 ${E.largeur} ${E.hauteur}`)
    .attr("role", "group")
    .style("width", "100%").style("height", "auto").style("display", "block");
const gGrilleE = svgE.append("g").attr("class", "grille").attr("transform", `translate(${E.marge.gauche},0)`);
const gAxeX = svgE.append("g").attr("class", "axe-graphique").attr("transform", `translate(0,${E.hauteur - E.marge.bas})`);
const gAxeY = svgE.append("g").attr("class", "axe-graphique").attr("transform", `translate(${E.marge.gauche},0)`);
const bande = svgE.append("path").attr("class", "bande");
const ligneMediane = svgE.append("path").attr("class", "ligne-mediane");
const reference = svgE.append("g").attr("class", "reference");
reference.append("line");
const ligneMoyenne = svgE.append("path").attr("class", "ligne-moyenne");
const gPointsE = svgE.append("g");
const guide = svgE.append("line").attr("class", "guide").attr("opacity", 0);
const gZonesE = svgE.append("g");

const x = d3.scalePoint().range([E.marge.gauche, E.largeur - E.marge.droite]).padding(0.5);
const y = d3.scaleLinear().range([E.hauteur - E.marge.bas, E.marge.haut]);

// ---------------------------------------------------------------------
// Graphique 2 : tableau coloré (heatmap)
// ---------------------------------------------------------------------
const T = { colonne: 96, ligne: 40, gauche: 150, haut: 44 };
const svgT = d3.select("#tableau").append("svg")
    .attr("viewBox", `0 0 ${T.gauche + TOUTES_STATS.length * T.colonne + 4} ${T.haut + 9 * T.ligne + 4}`)
    .attr("role", "group")
    .attr("aria-label", "Moyenne de chaque statistique par génération, comparée à la moyenne globale")
    .style("width", "100%").style("height", "auto").style("display", "block");
const gSurligneT = svgT.append("g");   // colonne choisie, sous le reste
const gEntetesT = svgT.append("g");
const gLignesT = svgT.append("g");

const couleurEcart = d3.scaleDiverging(d3.interpolateRgbBasis(["#d2525e", "#f6b9be", "#fbfbf8", "#c4e3b3", "#5a9c4d"]));

// ---------------------------------------------------------------------
// Calculs
// ---------------------------------------------------------------------
function resumer(liste, stat) {
    const valeurs = liste.map(d => d[stat]).sort(d3.ascending);
    const min = d3.least(liste, d => d[stat]);
    const max = d3.greatest(liste, d => d[stat]);
    return {
        n: liste.length,
        moyenne: d3.mean(valeurs),
        mediane: d3.quantileSorted(valeurs, 0.5),
        q1: d3.quantileSorted(valeurs, 0.25),
        q3: d3.quantileSorted(valeurs, 0.75),
        min, max
    };
}

chargerPokemon().then(pokemon => {
    const generations = listeGenerations(pokemon);
    x.domain(generations);

    d3.select("#select-stat").selectAll("option").data(TOUTES_STATS).join("option")
        .attr("value", d => d).text(libelleStat);

    const transition = creerTransitions(650);

    // Lit les filtres, puis redessine les deux graphiques
    function dessiner() {
        const stat = d3.select("#select-stat").property("value");
        const avecLegendaires = d3.select("#case-legendaires").property("checked");
        const liste = avecLegendaires ? pokemon : pokemon.filter(d => !d.legendaire);
        const t = transition();

        dessinerEvolution(liste, stat, avecLegendaires, t);
        dessinerTableau(liste, stat, t);
    }

    // Graphique 1 : moyenne, médiane et quartiles de la statistique, génération par génération
    function dessinerEvolution(liste, stat, avecLegendaires, t) {
        const parGen = generations.map(gen => ({ gen, ...resumer(liste.filter(d => d.generation === gen), stat) }));
        const moyenneGlobale = d3.mean(liste, d => d[stat]);

        d3.select("#titre-evolution").text(`${libelleStat(stat)} : évolution par génération`);
        svgE.attr("aria-label", `${libelleStat(stat)} moyen par génération`);

        // Échelle verticale : de la plus petite à la plus grande valeur affichée
        const bas = d3.min(parGen, d => Math.min(d.q1, d.moyenne));
        const haut = d3.max(parGen, d => Math.max(d.q3, d.moyenne));
        const marge = (haut - bas) * 0.12;
        y.domain([Math.max(0, bas - marge), haut + marge]).nice();

        const largeurUtile = E.largeur - E.marge.gauche - E.marge.droite;
        gGrilleE.transition(t).call(d3.axisLeft(y).ticks(6).tickSize(-largeurUtile).tickFormat(""));
        gAxeY.transition(t).call(d3.axisLeft(y).ticks(6).tickSizeOuter(0));
        gAxeX.call(d3.axisBottom(x).tickSizeOuter(0).tickFormat(g => `Gén. ${g}`))
            .call(a => a.selectAll(".tick text").attr("font-size", 12).attr("font-weight", 700))
            .call(a => a.selectAll(".tick").selectAll("text.region").data(g => [g]).join("text")
                .attr("class", "region").attr("y", 30).attr("fill", "currentColor").attr("font-size", 11)
                .text(g => NOMS_GEN[g]));

        bande.datum(parGen).transition(t)
            .attr("d", d3.area().x(d => x(d.gen)).y0(d => y(d.q1)).y1(d => y(d.q3)).curve(d3.curveMonotoneX));
        ligneMediane.datum(parGen).transition(t)
            .attr("d", d3.line().x(d => x(d.gen)).y(d => y(d.mediane)).curve(d3.curveMonotoneX));
        ligneMoyenne.datum(parGen).transition(t)
            .attr("d", d3.line().x(d => x(d.gen)).y(d => y(d.moyenne)).curve(d3.curveMonotoneX));

        reference.transition(t).attr("transform", `translate(0,${y(moyenneGlobale)})`);
        reference.select("line").attr("x1", E.marge.gauche).attr("x2", E.largeur - E.marge.droite);
        d3.select("#valeur-reference").text(`(${arrondi(moyenneGlobale)})`);

        const points = gPointsE.selectAll("g.point-moyenne").data(parGen, d => d.gen).join(enter => {
            const g = enter.append("g").attr("class", "point-moyenne")
                .attr("transform", d => `translate(${x(d.gen)},${y(d.moyenne)})`);
            g.append("circle").attr("r", 6);
            g.append("text").attr("y", -14).attr("text-anchor", "middle");
            return g;
        });
        points.transition(t).attr("transform", d => `translate(${x(d.gen)},${y(d.moyenne)})`);
        points.select("text").text(d => arrondi(d.moyenne));

        // Zones invisibles (une par génération) pour le survol et le clavier
        const pas = x.step();
        gZonesE.selectAll("rect").data(parGen, d => d.gen).join("rect")
            .attr("x", d => x(d.gen) - pas / 2).attr("width", pas)
            .attr("y", E.marge.haut).attr("height", E.hauteur - E.marge.haut - E.marge.bas)
            .attr("fill", "transparent")
            .attr("tabindex", 0)
            .attr("aria-label", d => `${libelleGen(d.gen)} : moyenne ${arrondi(d.moyenne)}`)
            .on("mouseenter.guide focus.guide", (e, d) => {
                guide.attr("x1", x(d.gen)).attr("x2", x(d.gen))
                    .attr("y1", E.marge.haut).attr("y2", E.hauteur - E.marge.bas).attr("opacity", 1);
                points.classed("actif", p => p.gen === d.gen);
            })
            .on("mouseleave.guide blur.guide", () => {
                guide.attr("opacity", 0);
                points.classed("actif", false);
            })
            .call(sel => brancherInfobulle(sel, infobulle, d => `
                <div class="titre-infobulle">${libelleGen(d.gen)}</div>
                <div class="infobulle-valeur">${libelleStat(stat)} · moyenne : ${decimal(d.moyenne)}</div>
                ${ligneInfo("Médiane", arrondi(d.mediane))}
                ${ligneInfo("1<sup>er</sup> – 3<sup>e</sup> quartile", `${arrondi(d.q1)} – ${arrondi(d.q3)}`)}
                ${ligneInfo("Plus haut", `${echapper(d.max.nom)} (${d.max[stat]})`)}
                ${ligneInfo("Plus bas", `${echapper(d.min.nom)} (${d.min[stat]})`)}
                <div class="infobulle-note">${d.n} Pokémon${avecLegendaires ? "" : ", sans les légendaires"}</div>`));
    }

    // Graphique 2 : écart de chaque génération à la moyenne globale, pour les 7 statistiques
    function dessinerTableau(liste, statChoisie, t) {
        const globales = Object.fromEntries(TOUTES_STATS.map(s => [s, d3.mean(liste, d => d[s])]));
        const cellules = generations.flatMap(gen => {
            const sous = liste.filter(d => d.generation === gen);
            return TOUTES_STATS.map(stat => {
                const moyenne = d3.mean(sous, d => d[stat]);
                return { gen, stat, moyenne, ecart: (moyenne - globales[stat]) / globales[stat] };
            });
        });
        const maxEcart = d3.max(cellules, c => Math.abs(c.ecart)) || 0.01;
        couleurEcart.domain([-maxEcart, 0, maxEcart]);

        const xT = d3.scaleBand().domain(TOUTES_STATS).range([T.gauche, T.gauche + TOUTES_STATS.length * T.colonne]).padding(0.06);
        const yT = d3.scaleBand().domain(generations).range([T.haut, T.haut + generations.length * T.ligne]).padding(0.08);

        const choisirStat = (e, stat) => {
            d3.select("#select-stat").property("value", stat);
            dessiner();
        };

        // En-têtes de colonnes : cliquables pour changer la statistique du graphique 1
        gEntetesT.selectAll("text.entete-col").data(TOUTES_STATS).join("text")
            .attr("class", "entete-col")
            .attr("x", s => xT(s) + xT.bandwidth() / 2).attr("y", T.haut - 14)
            .attr("text-anchor", "middle")
            .classed("choisie", s => s === statChoisie)
            .text(s => s)
            .on("click", choisirStat)
            .call(sel => rendreActivable(sel, choisirStat, s => `Afficher ${libelleStat(s)} dans le graphique`));

        gEntetesT.selectAll("text.entete-ligne").data(generations).join("text")
            .attr("class", "entete-ligne")
            .attr("x", T.gauche - 12).attr("y", g => yT(g) + yT.bandwidth() / 2)
            .attr("text-anchor", "end").attr("dominant-baseline", "central")
            .text(g => `${g} · ${NOMS_GEN[g]}`);

        gSurligneT.selectAll("rect.colonne-choisie").data([statChoisie]).join("rect")
            .attr("class", "colonne-choisie")
            .attr("y", T.haut - 34).attr("height", generations.length * T.ligne + 36).attr("rx", 10)
            .attr("width", xT.step())
            .transition(t).attr("x", s => xT(s) - xT.step() * xT.paddingInner() / 2);

        const cases = gLignesT.selectAll("g.cellule").data(cellules, c => `${c.gen}|${c.stat}`).join(enter => {
            const g = enter.append("g").attr("class", "cellule")
                .attr("transform", c => `translate(${xT(c.stat)},${yT(c.gen)})`);
            g.append("rect").attr("width", xT.bandwidth()).attr("height", yT.bandwidth()).attr("rx", 6);
            g.append("text").attr("class", "moyenne").attr("x", xT.bandwidth() / 2).attr("y", yT.bandwidth() / 2 - 6)
                .attr("text-anchor", "middle").attr("dominant-baseline", "central");
            g.append("text").attr("class", "ecart").attr("x", xT.bandwidth() / 2).attr("y", yT.bandwidth() / 2 + 9)
                .attr("text-anchor", "middle").attr("dominant-baseline", "central");
            return g;
        })
            .on("click", (e, c) => choisirStat(e, c.stat))
            .call(sel => brancherInfobulle(sel, infobulle, c => `
                <div class="titre-infobulle">${libelleGen(c.gen)}</div>
                <div class="infobulle-valeur">${libelleStat(c.stat)} : ${decimal(c.moyenne)}</div>
                <div>${c.ecart >= 0 ? "+" : "−"}${decimal(Math.abs(c.ecart) * 100)} % par rapport à la moyenne
                    toutes générations (${decimal(globales[c.stat])})</div>
                <div class="infobulle-note">Clique pour l'afficher dans le graphique</div>`));

        cases.select("rect").transition(t).attr("fill", c => couleurEcart(c.ecart));
        // Texte blanc seulement sur les fonds assez sombres
        const encre = c => d3.hsl(couleurEcart(c.ecart)).l < 0.5 ? "#ffffff" : "#1d1d1f";
        cases.select(".moyenne").attr("fill", encre).text(c => arrondi(c.moyenne));
        cases.select(".ecart").attr("fill", encre)
            .text(c => `${c.ecart >= 0 ? "+" : "−"}${decimal(Math.abs(c.ecart) * 100)} %`);

        const degrade = d3.range(-1, 1.01, 0.25).map(v => couleurEcart(v * maxEcart)).join(",");
        const pc = decimal(maxEcart * 100);
        d3.select("#legende-tableau").html(`
            <span>−${pc} %</span>
            <span class="degrade" style="background:linear-gradient(to right, ${degrade})"></span>
            <span>+${pc} %</span>
            <span>par rapport à la moyenne toutes générations</span>`);
    }

    d3.selectAll("#select-stat, #case-legendaires").on("change", dessiner);
    dessiner();
}).catch(erreur => {
    console.error("Erreur lors de la lecture du CSV :", erreur);
    afficherErreur("#evolution");
});
