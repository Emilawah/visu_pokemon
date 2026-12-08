// =====================================================================
//  Diagramme en barres : nombre de Pokémon légendaires par génération
// =====================================================================
import {
    NOMS_GEN, chargerPokemon, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable, decimal
} from "./commun.js";

const infobulle = creerInfobulle();

// Dimensions du graphique (en unités du viewBox)
const marge = { haut: 30, droite: 20, bas: 64, gauche: 50 };
const largeur = 800 - marge.gauche - marge.droite;
const hauteur = 400 - marge.haut - marge.bas;

const racine = d3.select("#chart-container")
    .append("svg")
    .attr("viewBox", `0 0 ${largeur + marge.gauche + marge.droite} ${hauteur + marge.haut + marge.bas}`)
    .attr("role", "group")
    .attr("aria-label", "Nombre de Pokémon légendaires par génération");
const svg = racine.append("g")
    .attr("transform", `translate(${marge.gauche},${marge.haut})`);

chargerPokemon().then(pokemon => {

    // 1. Regrouper par génération (les formes alternatives sont déjà retirées)
    const parGeneration = d3.groups(pokemon, d => d.generation)
        .map(([gen, liste]) => {
            const legendaires = liste.filter(d => d.legendaire);
            return { gen, total: liste.length, nbLegendaires: legendaires.length, noms: legendaires.map(d => d.nom) };
        })
        .sort((a, b) => a.gen - b.gen);

    // 2. Échelles
    const x = d3.scaleBand()
        .domain(parGeneration.map(d => d.gen))
        .range([0, largeur])
        .padding(0.3);

    const y = d3.scaleLinear()
        .domain([0, d3.max(parGeneration, d => d.nbLegendaires)])
        .nice()
        .range([hauteur, 0]);

    // 3. Grille, puis axes
    svg.append("g")
        .attr("class", "grille")
        .call(d3.axisLeft(y).tickSize(-largeur).tickFormat("").ticks(5));

    svg.append("g")
        .attr("class", "axe-graphique")
        .attr("transform", `translate(0,${hauteur})`)
        .call(d3.axisBottom(x).tickSizeOuter(0))
        .attr("font-size", "14px")
        .call(a => a.selectAll(".tick text").attr("y", 12).attr("font-weight", 700))
        .call(a => a.selectAll(".tick").append("text")
            .attr("y", 30).attr("fill", "currentColor").attr("font-size", "11px")
            .attr("class", "nom-region").text(d => NOMS_GEN[d]));

    svg.append("text")
        .attr("class", "axe-titre")
        .attr("text-anchor", "middle")
        .attr("x", largeur / 2)
        .attr("y", hauteur + marge.bas - 4)
        .text("Génération");

    svg.append("g")
        .attr("class", "axe-graphique")
        .call(d3.axisLeft(y).ticks(5).tickSizeOuter(0))
        .attr("font-size", "12px");

    // 4. Barres (couleurs gérées par legendaires.css)
    const barres = svg.selectAll(".bar")
        .data(parGeneration)
        .join("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.gen))
        .attr("width", x.bandwidth())
        .attr("rx", 8)
        .attr("y", hauteur)
        .attr("height", 0)
        .call(sel => brancherInfobulle(sel, infobulle, d => `
            <div class="titre-infobulle">Génération ${d.gen} – ${NOMS_GEN[d.gen]}</div>
            <div class="infobulle-valeur">${d.nbLegendaires} légendaire${d.nbLegendaires > 1 ? "s" : ""}</div>
            <div>sur ${d.total} Pokémon au total</div>
            <div class="infobulle-note">Proportion : ${decimal(d.nbLegendaires / d.total * 100)} %</div>`))
        .call(sel => rendreActivable(sel, choisir, d => `Génération ${d.gen} : ${d.nbLegendaires} légendaires`))
        .on("click", choisir);

    barres.transition().duration(700).delay((d, i) => i * 60).ease(d3.easeCubicOut)
        .attr("y", d => y(d.nbLegendaires))
        .attr("height", d => hauteur - y(d.nbLegendaires));

    // Valeur au-dessus de chaque barre
    svg.selectAll(".valeur-barre")
        .data(parGeneration)
        .join("text")
        .attr("class", "valeur-barre")
        .attr("x", d => x(d.gen) + x.bandwidth() / 2)
        .attr("y", d => y(d.nbLegendaires) - 8)
        .attr("text-anchor", "middle")
        .text(d => d.nbLegendaires);

    // 5. Clic : mettre en évidence la barre, afficher les noms
    function choisir(event, d) {
        barres.classed("active", b => b === d).attr("aria-pressed", b => b === d);
        racine.classed("graphique-selection", true);

        const zone = document.getElementById("legendary-details");
        zone.hidden = false;
        document.getElementById("details-title").innerHTML =
            `Légendaires de la génération ${d.gen} – ${NOMS_GEN[d.gen]} <span>(${d.nbLegendaires} au total)</span>`;

        const grille = d3.select("#details-grid");
        if (d.noms.length === 0) {
            grille.html("<p class='vide'>Aucun Pokémon légendaire dans cette génération.</p>");
        } else {
            grille.html("").selectAll("div")
                .data(d.noms)
                .join("div")
                .attr("class", "badge-nom")
                .text(nom => nom);
        }
        zone.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

}).catch(erreur => {
    console.error("Erreur lors de la lecture du CSV :", erreur);
    afficherErreur("#chart-container");
});
