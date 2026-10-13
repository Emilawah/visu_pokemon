const tooltip = d3.select("body").append("div").attr("class", "tooltip");

// Configuration des dimensions
const margin = { top: 40, right: 30, bottom: 60, left: 50 };
const width = 800 - margin.left - margin.right;
const height = 400 - margin.top - margin.bottom;

const svg = d3.select("#chart-container")
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .style("width", "100%")
    .style("max-width", "800px")
    .style("height", "auto")
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

d3.csv("../csv/pokemon.csv").then(function (data) {

    // 1. Préparer les données par génération
    const genDataMap = {};

    data.forEach(d => {
        const gen = d["Génération"];
        if (!gen) return; // Ignorer les lignes vides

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
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x))
        .attr("font-size", "14px")
        .selectAll("text")
        .attr("y", 15)
        .style("fill", "#6b7280"); // Gris Tailwind

    // Label de l'axe X
    svg.append("text")
        .attr("text-anchor", "middle")
        .attr("x", width / 2)
        .attr("y", height + margin.bottom - 5)
        .style("fill", "#4b5563")
        .style("font-weight", "600")
        .text("Génération");

    svg.append("g")
        .call(d3.axisLeft(y).ticks(5))
        .attr("font-size", "12px")
        .style("color", "#6b7280");

    // Lignes de grille horizontales
    svg.append("g")
        .attr("class", "grid")
        .call(d3.axisLeft(y)
            .tickSize(-width)
            .tickFormat("")
            .ticks(5)
        )
        .style("stroke", "#f3f4f6")
        .style("stroke-opacity", "0.7")
        .selectAll(".domain").remove();

    // 4. Dessiner les barres
    svg.selectAll(".bar")
        .data(plotData)
        .join("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.gen))
        .attr("y", d => y(d.legendaries))
        .attr("width", x.bandwidth())
        .attr("height", d => height - y(d.legendaries))
        .attr("fill", "#eab308") // Jaune/Or
        .attr("rx", 6) // Bords arrondis

        .on("mouseover", function (event, d) {
            const percentage = ((d.legendaries / d.total) * 100).toFixed(1);
            d3.select(this).attr("fill", "#ca8a04");

            tooltip
                .html(`
            <div class="font-bold text-gray-900 mb-1">Génération ${d.gen}</div>
            <div class="text-yellow-600 font-semibold text-lg">${d.legendaries} Légendaires</div>
            <div class="text-sm text-gray-500 mt-1">sur ${d.total} Pokémon au total</div>
            <div class="text-xs bg-gray-100 text-gray-700 rounded px-2 py-1 mt-2 inline-block">Proportion : ${percentage}%</div>
        `)
                .style("left", (event.pageX + 15) + "px")
                .style("top", (event.pageY - 40) + "px");

            tooltip.transition().duration(200).style("opacity", 1);
        })
        .on("mousemove", function (event) {
            tooltip.style("left", (event.pageX + 15) + "px")
                .style("top", (event.pageY - 40) + "px");
        })
        .on("mouseout", function () {
            if (this.getAttribute("data-active") !== "true") {
                d3.select(this).attr("fill", "#eab308");
            }
            tooltip.interrupt().transition().duration(300).style("opacity", 0);
        })
        // --- CLIC ---
        .on("click", function (event, d) {
            // Réinitialiser toutes les barres
            svg.selectAll(".bar")
                .attr("fill", "#fef08a") // Couleur très claire pour les non-sélectionnés
                .attr("data-active", "false");

            // Mettre en évidence la barre cliquée
            d3.select(this)
                .attr("fill", "#ca8a04") // Couleur forte
                .attr("data-active", "true");

            // Mettre à jour l'interface en bas
            const detailsDiv = document.getElementById("legendary-details");
            const title = document.getElementById("details-title");
            const grid = document.getElementById("details-grid");

            detailsDiv.classList.remove("hidden");

            title.innerHTML = `
                        Légendaires de la Génération ${d.gen} 
                        <span class="text-gray-400 font-normal text-lg">(${d.legendaries} au total)</span>
                    `;

            // Vider la grille précédente
            grid.innerHTML = "";

            // Créer un badge pour chaque Pokémon légendaire
            if (d.names.length === 0) {
                grid.innerHTML = "<p class='text-gray-500 italic'>Aucun Pokémon légendaire dans cette génération.</p>";
            } else {
                d.names.forEach(name => {
                    const badge = document.createElement("div");
                    badge.className = "px-4 py-2 bg-yellow-50 text-yellow-700 border border-yellow-200 rounded-xl font-semibold shadow-sm hover:bg-yellow-100 hover:-translate-y-0.5 transition-transform cursor-default";
                    badge.textContent = name;
                    grid.appendChild(badge);
                });
            }
        });

}).catch(function (error) {
    console.error("Erreur lors de la lecture du CSV:", error);
    document.getElementById('chart-container').innerHTML = `
                <div class="bg-red-50 text-red-600 p-6 rounded-xl border border-red-200 w-full text-center">
                    <p class="font-bold mb-2">Impossible de charger les données.</p>
                    <p class="text-sm">Vérifiez que le fichier pokemon.csv est accessible.</p>
                </div>`;
});