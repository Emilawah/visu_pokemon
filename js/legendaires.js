// =====================================================================
//  Diagramme en barres : nombre de Pokémon légendaires par génération
// =====================================================================
import {
    NOMS_GEN, chargerPokemon, afficherErreur, creerInfobulle, brancherInfobulle, rendreActivable, decimal
} from "./commun.js";

const infobulle = creerInfobulle();

// Configuration des dimensions
const margin = { top: 30, right: 20, bottom: 64, left: 50 };
const width = 800 - margin.left - margin.right;
const height = 400 - margin.top - margin.bottom;

const racine = d3.select("#chart-container")
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .attr("role", "group")
    .attr("aria-label", "Nombre de Pokémon légendaires par génération");
const svg = racine.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

chargerPokemon().then(pokemon => {

    // 1. Regrouper par génération (les formes alternatives sont déjà retirées)
    const plotData = d3.groups(pokemon, d => d.generation)
        .map(([gen, liste]) => {
            const legendaires = liste.filter(d => d.legendaire);
            return { gen, total: liste.length, legendaries: legendaires.length, names: legendaires.map(d => d.nom) };
        })
        .sort((a, b) => a.gen - b.gen);

    // 2. Échelles
    const x = d3.scaleBand()
        .domain(plotData.map(d => d.gen))
        .range([0, width])
        .padding(0.3);

    const y = d3.scaleLinear()
        .domain([0, d3.max(plotData, d => d.legendaries)])
        .nice()
        .range([height, 0]);

    // 3. Grille, puis axes
    svg.append("g")
        .attr("class", "grille")
        .call(d3.axisLeft(y).tickSize(-width).tickFormat("").ticks(5));

    svg.append("g")
        .attr("class", "axe-graphique")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x).tickSizeOuter(0))
        .attr("font-size", "14px")
        .call(a => a.selectAll(".tick text").attr("y", 12).attr("font-weight", 700))
        .call(a => a.selectAll(".tick").append("text")
            .attr("y", 30).attr("fill", "currentColor").attr("font-size", "11px")
            .attr("class", "nom-region").text(d => NOMS_GEN[d]));

    svg.append("text")
        .attr("class", "axe-titre")
        .attr("text-anchor", "middle")
        .attr("x", width / 2)
        .attr("y", height + margin.bottom - 4)
        .text("Génération");

    svg.append("g")
        .attr("class", "axe-graphique")
        .call(d3.axisLeft(y).ticks(5).tickSizeOuter(0))
        .attr("font-size", "12px");

    // 4. Barres (couleurs gérées par legendaires.css)
    const barres = svg.selectAll(".bar")
        .data(plotData)
        .join("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.gen))
        .attr("width", x.bandwidth())
        .attr("rx", 8)
        .attr("y", height)
        .attr("height", 0)
        .call(sel => brancherInfobulle(sel, infobulle, d => `
            <div class="titre-infobulle">Génération ${d.gen} – ${NOMS_GEN[d.gen]}</div>
            <div class="infobulle-valeur">${d.legendaries} légendaire${d.legendaries > 1 ? "s" : ""}</div>
            <div>sur ${d.total} Pokémon au total</div>
            <div class="infobulle-note">Proportion : ${decimal(d.legendaries / d.total * 100)} %</div>`))
        .call(sel => rendreActivable(sel, choisir, d => `Génération ${d.gen} : ${d.legendaries} légendaires`))
        .on("click", choisir);

    barres.transition().duration(700).delay((d, i) => i * 60).ease(d3.easeCubicOut)
        .attr("y", d => y(d.legendaries))
        .attr("height", d => height - y(d.legendaries));

    // Valeur au-dessus de chaque barre
    svg.selectAll(".valeur-barre")
        .data(plotData)
        .join("text")
        .attr("class", "valeur-barre")
        .attr("x", d => x(d.gen) + x.bandwidth() / 2)
        .attr("y", d => y(d.legendaries) - 8)
        .attr("text-anchor", "middle")
        .text(d => d.legendaries);

    // 5. Clic : mettre en évidence la barre, afficher les noms
    function choisir(event, d) {
        barres.classed("active", b => b === d).attr("aria-pressed", b => b === d);
        racine.classed("graphique-selection", true);

        const zone = document.getElementById("legendary-details");
        zone.hidden = false;
        document.getElementById("details-title").innerHTML =
            `Légendaires de la génération ${d.gen} – ${NOMS_GEN[d.gen]} <span>(${d.legendaries} au total)</span>`;

        const grille = d3.select("#details-grid");
        if (d.names.length === 0) {
            grille.html("<p class='vide'>Aucun Pokémon légendaire dans cette génération.</p>");
        } else {
            grille.html("").selectAll("div")
                .data(d.names)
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
