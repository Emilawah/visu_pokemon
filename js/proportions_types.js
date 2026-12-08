// =====================================================================
//  Proportions des types
//  1. Barres empilées : pour chaque type, Pokémon à type unique / à double type
//  2. Matrice triangulaire : fréquence de chaque combinaison de deux types
// =====================================================================
import {
    NOMS_TYPES, couleurType, urlIcone, imgIcone, echapper, nombre, decimal, libelleGen,
    chargerPokemon, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable, remplirGenerations,
    masquerSiErreur, listeGenerations, creerTransitions
} from "./commun.js";

const infobulle = creerInfobulle();
const COULEUR_UNIQUE = "#8cc277";   // vert herbe
const COULEUR_DOUBLE = "#ffd66b";   // jaune Pikachu

// ---------------------------------------------------------------------
// Graphique 1 : barres empilées
// ---------------------------------------------------------------------
const B = { largeur: 900, ligne: 28, gauche: 128, droite: 110, haut: 8, bas: 28 };
B.hauteur = B.haut + NOMS_TYPES.length * B.ligne + B.bas;

const svgBarres = d3.select("#barres").append("svg")
    .attr("viewBox", `0 0 ${B.largeur} ${B.hauteur}`)
    .attr("role", "group")
    .attr("aria-label", "Nombre de Pokémon par type, en type unique ou double type")
    .style("width", "100%").style("height", "auto").style("display", "block");
const gGrilleB = svgBarres.append("g").attr("class", "grille");
const gAxeB = svgBarres.append("g").attr("class", "axe-graphique")
    .attr("transform", `translate(0,${B.hauteur - B.bas})`);
const gLignesB = svgBarres.append("g");

// ---------------------------------------------------------------------
// Graphique 2 : matrice des combinaisons
// ---------------------------------------------------------------------
const M = { case: 31, gauche: 112, haut: 40, marge: 8 };
M.taille = NOMS_TYPES.length * M.case;
const svgMatrice = d3.select("#matrice").append("svg")
    .attr("viewBox", `0 0 ${M.gauche + M.taille + M.marge} ${M.haut + M.taille + M.marge}`)
    .attr("role", "group")
    .attr("aria-label", "Matrice des combinaisons de deux types")
    .style("width", "100%").style("max-width", "760px").style("height", "auto").style("display", "block")
    .style("margin", "0 auto");
const gEnteteM = svgMatrice.append("g");
const gCasesM = svgMatrice.append("g").attr("transform", `translate(${M.gauche},${M.haut})`);

const xM = d3.scaleBand().domain(NOMS_TYPES).range([0, M.taille]);

// En-têtes : icônes en haut, icône + nom à gauche
gEnteteM.selectAll("image.col").data(NOMS_TYPES).join("image")
    .attr("class", "col")
    .attr("href", urlIcone)
    .attr("x", d => M.gauche + xM(d) + 4).attr("y", M.haut - M.case + 2)
    .attr("width", M.case - 8).attr("height", M.case - 8)
    .call(masquerSiErreur)
    .append("title").text(d => d);
const lignesEntete = gEnteteM.selectAll("g.ligne-entete").data(NOMS_TYPES).join("g")
    .attr("class", "ligne-entete")
    .attr("transform", d => `translate(0,${M.haut + xM(d)})`);
lignesEntete.append("image")
    .attr("href", urlIcone).attr("x", 0).attr("y", 5).attr("width", M.case - 10).attr("height", M.case - 10)
    .call(masquerSiErreur);
lignesEntete.append("text")
    .attr("x", M.case - 4).attr("y", M.case / 2).attr("dominant-baseline", "central")
    .attr("class", "nom-type").text(d => d);

const echelleCouleur = d3.scaleSequentialSqrt(
    d3.interpolateRgbBasis(["#fbfbf8", "#fff0bd", "#cfe7b0", "#8dc27a", "#4a8a46"]));

// ---------------------------------------------------------------------
// Détails : liste de Pokémon sous les graphiques
// ---------------------------------------------------------------------
function montrerDetails(titre, liste) {
    const zone = document.getElementById("details");
    zone.hidden = false;
    document.getElementById("details-titre").innerHTML =
        `${titre} <span>(${liste.length} Pokémon)</span>`;
    const grille = d3.select("#details-liste");
    if (liste.length === 0) {
        grille.html("<p class='vide'>Aucun Pokémon pour cette sélection.</p>");
    } else {
        grille.html("").selectAll("div").data(liste).join("div")
            .attr("class", "badge-nom").text(d => d.nom);
    }
    zone.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

const exemples = liste => liste.length
    ? `<div class="infobulle-note">${liste.slice(0, 5).map(d => echapper(d.nom)).join(", ")}${liste.length > 5 ? "…" : ""}</div>`
    : "";

// ---------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------
chargerPokemon().then(pokemon => {
    remplirGenerations("#select-gen", listeGenerations(pokemon));
    const transition = creerTransitions(600);

    function dessiner() {
        const gen = d3.select("#select-gen").property("value");
        const liste = gen === "tout" ? pokemon : pokemon.filter(d => d.generation === +gen);
        const n = liste.length;
        const t = transition();

        // ----- Comptages -----
        const parType = NOMS_TYPES.map(type => {
            const unique = liste.filter(d => d.type1 === type && !d.type2);
            const double = liste.filter(d => d.type2 && (d.type1 === type || d.type2 === type));
            return { type, unique, double, total: unique.length + double.length };
        }).sort((a, b) => b.total - a.total || NOMS_TYPES.indexOf(a.type) - NOMS_TYPES.indexOf(b.type));

        // Plante/Poison et Poison/Plante doivent tomber dans la même case.
        // On écrit donc toujours la paire "ligne|colonne" avec la ligne = le type le plus loin
        // dans NOMS_TYPES : on n'utilise que le triangle sous la diagonale.
        // Un Pokémon à type unique va sur la diagonale (Feu|Feu).
        const cle = (a, b) => NOMS_TYPES.indexOf(a) >= NOMS_TYPES.indexOf(b) ? `${a}|${b}` : `${b}|${a}`;
        const parPaire = d3.group(liste, d => cle(d.type1, d.type2 ?? d.type1));

        // Une case par paire (ligne, colonne) avec colonne <= ligne
        const cases = [];
        NOMS_TYPES.forEach((ligne, i) => NOMS_TYPES.slice(0, i + 1).forEach(col => {
            const membres = parPaire.get(`${ligne}|${col}`) ?? [];
            cases.push({ ligne, col, diagonale: ligne === col, membres, n: membres.length });
        }));
        const combos = cases.filter(c => !c.diagonale);
        const meilleurCombo = d3.greatest(combos, c => c.n);
        const nbDoubles = liste.filter(d => d.type2).length;

        // ----- Chiffres clés -----
        const chiffres = [
            { valeur: nombre(n), libelle: gen === "tout" ? "Pokémon (toutes générations)" : `Pokémon en ${libelleGen(gen)}` },
            { valeur: `${decimal(n ? nbDoubles / n * 100 : 0)} %`, libelle: "ont un double type" },
            { valeur: parType[0].type, libelle: `type le plus présent (${parType[0].total} Pokémon)` },
            {
                valeur: meilleurCombo?.n ? `${meilleurCombo.col} / ${meilleurCombo.ligne}` : "—",
                libelle: meilleurCombo?.n ? `combinaison la plus fréquente (${meilleurCombo.n})` : "aucune combinaison"
            }
        ];
        d3.select("#chiffres").selectAll("div.chiffre").data(chiffres).join(enter => {
            const div = enter.append("div").attr("class", "chiffre");
            div.append("span").attr("class", "chiffre-valeur");
            div.append("span").attr("class", "chiffre-libelle");
            return div;
        })
            .call(div => div.select(".chiffre-valeur").text(d => d.valeur))
            .call(div => div.select(".chiffre-libelle").text(d => d.libelle));

        // ----- Graphique 1 : barres -----
        const x = d3.scaleLinear()
            .domain([0, Math.max(1, d3.max(parType, d => d.total))]).nice()
            .range([B.gauche, B.largeur - B.droite]);
        const y = d3.scaleBand().domain(parType.map(d => d.type))
            .range([B.haut, B.haut + NOMS_TYPES.length * B.ligne]).paddingInner(0.22);

        gGrilleB.transition(t).call(d3.axisBottom(x).ticks(6).tickSize(-(B.hauteur - B.haut - B.bas)).tickFormat(""))
            .attr("transform", `translate(0,${B.hauteur - B.bas})`);
        gAxeB.transition(t).call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));

        const lignes = gLignesB.selectAll("g.ligne-type").data(parType, d => d.type).join(enter => {
            const g = enter.append("g").attr("class", "ligne-type")
                .attr("transform", d => `translate(0,${y(d.type)})`);
            g.append("rect").attr("class", "survol-ligne").attr("x", 0).attr("width", B.largeur)
                .attr("y", -3).attr("height", y.bandwidth() + 6).attr("rx", 6);
            g.append("image").attr("href", d => urlIcone(d.type)).attr("x", 4)
                .attr("y", y.bandwidth() / 2 - 11).attr("width", 22).attr("height", 22)
                .call(masquerSiErreur);
            g.append("text").attr("class", "nom-type").attr("x", 32).attr("y", y.bandwidth() / 2)
                .attr("dominant-baseline", "central")
                .attr("fill", d => d3.color(couleurType(d.type)).darker(0.9)).text(d => d.type);
            g.append("rect").attr("class", "seg-unique").attr("x", B.gauche).attr("width", 0)
                .attr("height", y.bandwidth()).attr("fill", COULEUR_UNIQUE);
            g.append("rect").attr("class", "seg-double").attr("x", B.gauche).attr("width", 0)
                .attr("height", y.bandwidth()).attr("fill", COULEUR_DOUBLE);
            g.append("text").attr("class", "valeur-ligne").attr("y", y.bandwidth() / 2)
                .attr("dominant-baseline", "central").attr("x", B.gauche + 6);
            return g;
        })
            .on("click", (e, d) => montrerDetails(`${imgIcone(d.type, "icone-titre")}Pokémon de type ${d.type}`,
                [...d.unique, ...d.double]))
            .call(sel => rendreActivable(sel, (e, d) => montrerDetails(
                `${imgIcone(d.type, "icone-titre")}Pokémon de type ${d.type}`, [...d.unique, ...d.double]),
                d => `${d.type} : ${d.total} Pokémon dont ${d.unique.length} à type unique`))
            .call(sel => brancherInfobulle(sel, infobulle, d => `
                <div class="titre-infobulle">${imgIcone(d.type)}${d.type}</div>
                <div class="infobulle-valeur">${d.total} Pokémon · ${decimal(n ? d.total / n * 100 : 0)} %</div>
                <div class="infobulle-ligne"><span>Type unique</span><strong>${d.unique.length}</strong></div>
                <div class="infobulle-ligne"><span>Double type</span><strong>${d.double.length}</strong></div>
                <div class="infobulle-note">Clique pour voir la liste</div>`));

        lignes.transition(t).attr("transform", d => `translate(0,${y(d.type)})`);
        lignes.select(".seg-unique").transition(t)
            .attr("width", d => x(d.unique.length) - x(0));
        lignes.select(".seg-double").transition(t)
            .attr("x", d => x(d.unique.length))
            .attr("width", d => x(d.total) - x(d.unique.length));
        lignes.select(".valeur-ligne")
            .text(d => `${d.total} · ${decimal(n ? d.total / n * 100 : 0)} %`)
            .transition(t).attr("x", d => x(d.total) + 8);

        // ----- Graphique 2 : matrice -----
        const maxCombo = Math.max(1, d3.max(combos, c => c.n));
        echelleCouleur.domain([0, maxCombo]);
        const maxDiag = Math.max(1, d3.max(cases.filter(c => c.diagonale), c => c.n));

        const fond = c => c.diagonale
            ? d3.interpolateRgb("#ffffff", couleurType(c.ligne))(0.25 + 0.6 * c.n / maxDiag)
            : c.n === 0 ? "rgba(255,255,255,.5)" : echelleCouleur(c.n);
        const encre = c => {
            const l = d3.hsl(fond(c)).l;
            return l < 0.5 ? "#ffffff" : "#1d1d1f";
        };

        const cellules = gCasesM.selectAll("g.case").data(cases, c => `${c.ligne}|${c.col}`).join(enter => {
            const g = enter.append("g").attr("class", c => `case${c.diagonale ? " diagonale" : ""}`)
                .attr("transform", c => `translate(${xM(c.col)},${xM(c.ligne)})`);
            g.append("rect").attr("x", 1).attr("y", 1).attr("width", M.case - 2).attr("height", M.case - 2).attr("rx", 5);
            g.append("text").attr("x", M.case / 2).attr("y", M.case / 2)
                .attr("text-anchor", "middle").attr("dominant-baseline", "central");
            return g;
        });

        // Une case peut devenir vide en changeant de génération : on retire d'abord le clic
        // et le clavier de TOUTES les cases, puis on les remet seulement sur les cases non vides.
        cellules.classed("vide", c => c.n === 0)
            .attr("tabindex", null).attr("role", null).attr("aria-label", null)
            .on("click", null).on("keydown.activable", null)
            .on("mouseenter.ligne", (e, c) => surligner(c)).on("mouseleave.ligne", () => surligner(null))
            .call(sel => brancherInfobulle(sel, infobulle, c => {
                const titre = c.diagonale
                    ? `${imgIcone(c.ligne)}${c.ligne} pur`
                    : `${imgIcone(c.col)}${imgIcone(c.ligne)}${c.col} / ${c.ligne}`;
                return `<div class="titre-infobulle">${titre}</div>
                    <div class="infobulle-valeur">${c.n} Pokémon</div>${exemples(c.membres)}
                    ${c.n ? `<div class="infobulle-note">Clique pour voir la liste</div>` : ""}`;
            }));
        const ouvrir = (e, c) => montrerDetails(c.diagonale
            ? `${imgIcone(c.ligne, "icone-titre")}${c.ligne} (type unique)`
            : `${imgIcone(c.col, "icone-titre")}${imgIcone(c.ligne, "icone-titre")}${c.col} / ${c.ligne}`, c.membres);
        cellules.filter(c => c.n > 0)
            .on("click", ouvrir)
            .call(sel => rendreActivable(sel, ouvrir,
                c => c.diagonale ? `${c.ligne} pur : ${c.n} Pokémon` : `${c.col} et ${c.ligne} : ${c.n} Pokémon`))
            .on("focus.ligne", (e, c) => surligner(c)).on("blur.ligne", () => surligner(null));

        cellules.select("rect").transition(t)
            .attr("fill", fond)
            .attr("stroke", c => c.diagonale ? d3.color(couleurType(c.ligne)).darker(0.4) : null);
        cellules.select("text")
            .attr("fill", encre)
            .text(c => c.n || "");

        // Légende de la matrice (la case d'exemple de la diagonale prend la couleur du type Feu)
        const degrade = d3.range(0, 1.01, 0.1).map(v => echelleCouleur(v * v * maxCombo)).join(",");
        const fondExemple = d3.interpolateRgb("#ffffff", couleurType("Feu"))(0.6);
        const bordExemple = d3.color(couleurType("Feu")).darker(0.4);
        d3.select("#legende-matrice").html(`
            <span>0</span>
            <span class="degrade" style="background:linear-gradient(to right, ${degrade})"></span>
            <span>${maxCombo} Pokémon</span>
            <span class="legende-diag">
                <i class="pastille" style="background:${fondExemple};border:1.5px solid ${bordExemple}"></i>
                diagonale : type unique (couleur du type)
            </span>`);
    }

    // Surligne la ligne et la colonne d'une case
    function surligner(c) {
        gCasesM.selectAll("g.case").classed("estompee", d => c !== null && d.ligne !== c.ligne && d.col !== c.col
            && d.ligne !== c.col && d.col !== c.ligne);
        lignesEntete.classed("active", d => c !== null && (d === c.ligne || d === c.col));
    }

    d3.select("#select-gen").on("change", dessiner);
    dessiner();
}).catch(erreur => {
    console.error("Erreur lors de la lecture du CSV :", erreur);
    afficherErreur("#barres");
});
