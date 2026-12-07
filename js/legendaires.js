const tooltip = d3.select("body").append("div").attr("class", "infobulle");

// Configuration des dimensions
const margin = { top: 40, right: 30, bottom: 60, left: 50 };
const width = 800 - margin.left - margin.right;
const height = 400 - margin.top - margin.bottom;

const racine = d3.select("#chart-container")
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .attr("preserveAspectRatio", "xMidYMid meet");
const svg = racine.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

d3.csv("../csv/pokemon.csv").then(function (data) {

    // 1. Préparer les données par génération
    // Les formes alternatives (Méga, Alola...) partagent le même numéro : on ne garde que la première
    const vus = new Set();
    const genDataMap = {};

    data.forEach(d => {
        const gen = d["Génération"];
        if (!gen || vus.has(d["#"])) return; // Ignorer les lignes vides et les doublons
        vus.add(d["#"]);

        if (!genDataMap[gen]) {
            genDataMap[gen] = { gen: gen, total: 0, legendaries: 0, names: [] };
        }

        genDataMap[gen].total += 1;

        if (d["Légendaire"] === "VRAI" || d["Légendaire"] === "True") {
            genDataMap[gen].legendaries += 1;
            genDataMap[gen].names.push(d["Nom"]);
        }
    });

    // Convertir en tableau et trier par numéro de génération
    const plotData = Object.values(genDataMap).sort((a, b) => +a.gen - +b.gen);

    // 2. Créer les échelles (Scales)
    const x = d3.scaleBand()
        .domain(plotData.map(d => d.gen))
        .range([0, width])
        .padding(0.3);

    const y = d3.scaleLinear()
        .domain([0, d3.max(plotData, d => d.legendaries)])
        .nice()
        .range([height, 0]);

    // 3. Ajouter les axes
    svg.append("g")
        .attr("class", "axe-graphique")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x))
        .attr("font-size", "14px")
        .selectAll("text")
        .attr("y", 15);

    // Label de l'axe X
    svg.append("text")
        .attr("class", "axe-titre")
        .attr("text-anchor", "middle")
        .attr("x", width / 2)
        .attr("y", height + margin.bottom - 5)
        .text("Génération");

    svg.append("g")
        .attr("class", "axe-graphique")
        .call(d3.axisLeft(y).ticks(5))
        .attr("font-size", "12px");

    // Lignes de grille horizontales
    svg.append("g")
        .attr("class", "grille")
        .call(d3.axisLeft(y)
            .tickSize(-width)
            .tickFormat("")
            .ticks(5)
        )
        .selectAll(".domain").remove();

    // 4. Dessiner les barres (couleurs gérées par legendaires.css)
    svg.selectAll(".bar")
        .data(plotData)
        .join("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.gen))
        .attr("y", d => y(d.legendaries))
        .attr("width", x.bandwidth())
        .attr("height", d => height - y(d.legendaries))
        .attr("rx", 6) // Bords arrondis

        .on("mouseover", function (event, d) {
            const percentage = ((d.legendaries / d.total) * 100).toFixed(1);
            tooltip.html(`
                <div class="titre-infobulle">Génération ${d.gen}</div>
                <div class="infobulle-valeur">${d.legendaries} Légendaires</div>
                <div>sur ${d.total} Pokémon au total</div>
                <div class="infobulle-note">Proportion : ${percentage}%</div>
            `);
            deplacer(event);
            tooltip.interrupt().transition().duration(200).style("opacity", 1);
        })
        .on("mousemove", deplacer)
        .on("mouseout", function () {
            tooltip.interrupt().transition().duration(300).style("opacity", 0);
        })
        // --- CLIC ---
        .on("click", function (event, d) {
            // Mettre en évidence la barre cliquée, les autres pâlissent (voir legendaires.css)
            svg.selectAll(".bar").classed("active", false);
            d3.select(this).classed("active", true);
            racine.classed("graphique-selection", true);

            // Mettre à jour la zone en bas
            const detailsDiv = document.getElementById("legendary-details");
            const title = document.getElementById("details-title");
            const grid = d3.select("#details-grid");

            detailsDiv.hidden = false;
            title.innerHTML = `Légendaires de la Génération ${d.gen} <span>(${d.legendaries} au total)</span>`;

            // Créer un badge pour chaque Pokémon légendaire
            if (d.names.length === 0) {
                grid.html("<p class='vide'>Aucun Pokémon légendaire dans cette génération.</p>");
            } else {
                grid.html("").selectAll("div")
                    .data(d.names)
                    .join("div")
                    .attr("class", "badge-nom")
                    .text(name => name);
            }
        });

}).catch(function (error) {
    console.error("Erreur lors de la lecture du CSV:", error);
    document.getElementById("chart-container").innerHTML = `
        <div class="erreur">
            <p><strong>Impossible de charger les données.</strong></p>
            <p>Vérifiez que le fichier pokemon.csv est accessible.</p>
        </div>`;
});

function deplacer(event) {
    tooltip.style("left", (event.clientX + 15) + "px")
        .style("top", (event.clientY - 40) + "px");
}
