// =====================================================
//  Carte des joueurs Pokémon TCG par pays et par période
//  Leaflet : fond de carte OpenStreetMap + navigation
//  D3      : lecture des CSV, bulles, clusters, frise, légende
// =====================================================
import { nombre, echapper, creerInfobulle, rendreActivable, afficherErreur } from "./commun.js";

const CSV_PAYS = "../csv/joueurs_par_mois_pays.csv";
const CSV_TOURNOIS = "../csv/tournois_pokemon_tcg.csv";

const DISTANCE_CLUSTER = 55; // en pixels : deux bulles plus proches que ça fusionnent
const RAYON_MAX = 48;        // rayon de la plus grosse bulle possible

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
    "août", "septembre", "octobre", "novembre", "décembre"];

// Nombres courts dans les bulles : 2,3 k
const court = n => n >= 1000 ? (n / 1000).toFixed(1).replace(".", ",").replace(",0", "") + " k" : String(n);
// "2024-05" -> "mai 2024", "2024" -> "2024"
const libelle = p => p.length === 4 ? p : `${NOMS_MOIS[+p.slice(5) - 1]} ${p.slice(0, 4)}`;

const infobulle = creerInfobulle();

// Couleurs de la charte : jaune Pikachu = un pays seul, rose des joues = regroupement
const COULEURS = {
    seul: { fond: "#ffd66b", bord: "#c9962a", texte: "#4a3208" },
    groupe: { fond: "#f28b93", bord: "#c64f5b", texte: "#3d0f14" },
    frise: { courant: "#eab43a", autre: "#ffeab0" }
};

// -----------------------------------------------------
// 1. Chargement des deux CSV (liés par code pays + période)
// -----------------------------------------------------
Promise.all([
    d3.csv(CSV_PAYS, d => ({
        mois: d.mois, annee: d.annee, code: d.code_pays, pays: d.pays,
        lat: +d.lat, lon: +d.lon, joueurs: +d.joueurs, nb: +d.nb_tournois
    })),
    d3.csv(CSV_TOURNOIS, d => ({
        date: d.date, mois: d.mois, annee: d.annee, code: d.code_pays,
        tournoi: d.tournoi, type: d.type, joueurs: +d.joueurs
    }))
]).then(([lignes, tournois]) => demarrer(lignes, tournois))
    .catch(erreur => {
        console.error("Erreur lors de la lecture des CSV :", erreur);
        afficherErreur("#carte");
    });

function demarrer(lignes, tournois) {

    // Clé de période selon le mode affiché
    const cle = { mois: d => d.mois, annee: d => d.annee };

    // Toutes les périodes, y compris celles sans tournoi (ex. 2020-2021)
    const lireMois = d3.utcParse("%Y-%m"), ecrireMois = d3.utcFormat("%Y-%m");
    const [debut, fin] = d3.extent(lignes, d => lireMois(d.mois));
    const periodes = {
        mois: d3.utcMonth.range(debut, d3.utcMonth.offset(fin, 1)).map(ecrireMois),
        annee: d3.range(debut.getUTCFullYear(), fin.getUTCFullYear() + 1).map(String)
    };

    // Agrégats : période -> code pays -> { joueurs, nb }
    const parPeriode = {}, totaux = {}, rayons = {};
    for (const mode of ["mois", "annee"]) {
        parPeriode[mode] = d3.rollup(lignes,
            v => ({ joueurs: d3.sum(v, d => d.joueurs), nb: d3.sum(v, d => d.nb) }),
            cle[mode], d => d.code);
        totaux[mode] = new Map(periodes[mode].map(p => [p,
            d3.sum(parPeriode[mode].get(p)?.values() ?? [], d => d.joueurs)]));
        // Échelle racine carrée : la SURFACE de la bulle est proportionnelle aux joueurs
        rayons[mode] = d3.scaleSqrt()
            .domain([0, d3.max(totaux[mode].values())])
            .range([0, RAYON_MAX]);
    }

    // Tournois en ligne (2020-2021) : pas de pays, donc pas de bulle, mais on les signale dans l'en-tête
    const enLigne = {};
    for (const mode of ["mois", "annee"]) {
        enLigne[mode] = d3.rollup(tournois.filter(t => t.code === "ONLINE"), v => d3.sum(v, t => t.joueurs), cle[mode]);
    }

    const infosPays = new Map(lignes.map(d => [d.code, { code: d.code, pays: d.pays, lat: d.lat, lon: d.lon }]));

    const etat = {
        mode: "mois",
        index: periodes.mois.length - 1, // on démarre sur le mois le plus récent
        paysSelectionne: null
    };
    const periodeCourante = () => periodes[etat.mode][etat.index];

    // -------------------------------------------------
    // 2. Carte OpenStreetMap (Leaflet) + calque SVG pour D3
    // -------------------------------------------------
    const carte = L.map("carte", { minZoom: 2, maxZoom: 8, worldCopyJump: true }).setView([25, 10], 2);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(carte);

    // Leaflet crée un <svg> dans le calque des overlays, on y dessine avec D3
    L.svg().addTo(carte);
    const gBulles = d3.select(carte.getPanes().overlayPane).select("svg").append("g");

    // Les positions en pixels changent au zoom : on recalcule les clusters
    carte.on("zoomend viewreset", () => dessinerCarte(false));

    // -------------------------------------------------
    // 3. Clustering : fusionne les pays trop proches à l'écran
    // -------------------------------------------------
    function regrouper(points, distance) {
        const tries = points.slice().sort((a, b) => b.joueurs - a.joueurs);
        const pris = new Set();
        const clusters = [];

        for (const p of tries) {
            if (pris.has(p)) continue;
            // Le plus gros pays restant "aspire" ses voisins proches
            const membres = tries.filter(q => !pris.has(q) && Math.hypot(q.x - p.x, q.y - p.y) < distance);
            membres.forEach(q => pris.add(q));

            const total = d3.sum(membres, m => m.joueurs);
            clusters.push({
                id: membres.map(m => m.code).sort().join("-"),
                membres,
                joueurs: total,
                nb: d3.sum(membres, m => m.nb),
                // Centre pondéré par le nombre de joueurs
                x: d3.sum(membres, m => m.x * m.joueurs) / total,
                y: d3.sum(membres, m => m.y * m.joueurs) / total
            });
        }
        return clusters;
    }

    // -------------------------------------------------
    // 4. Dessin des bulles
    // -------------------------------------------------
    function dessinerCarte(animer = true) {
        const donnees = parPeriode[etat.mode].get(periodeCourante()) ?? new Map();

        const points = [...donnees].map(([code, v]) => {
            const info = infosPays.get(code);
            const pixel = carte.latLngToLayerPoint([info.lat, info.lon]);
            return { ...info, ...v, x: pixel.x, y: pixel.y };
        });

        const clusters = regrouper(points, DISTANCE_CLUSTER);
        const r = rayons[etat.mode];
        const t = d3.transition().duration(animer ? 400 : 0);

        gBulles.selectAll("g.bulle")
            .data(clusters, d => d.id)
            .join(
                enter => {
                    const g = enter.append("g")
                        .attr("class", "bulle")
                        .attr("transform", d => `translate(${d.x},${d.y})`)
                        .style("cursor", "pointer")
                        .style("pointer-events", "auto")
                        .call(sel => rendreActivable(sel, cliquerBulle, d => d.membres.length > 1
                            ? `${d.membres.length} pays regroupés, ${d.joueurs} joueurs : zoomer`
                            : `${d.membres[0].pays}, ${d.joueurs} joueurs : voir les tournois`))
                        .on("focus", afficherInfobulle)
                        .on("blur", cacherInfobulle);
                    g.append("circle").attr("r", 0);
                    g.append("text")
                        .attr("text-anchor", "middle")
                        .attr("dy", "0.35em")
                        .style("font-size", "11px")
                        .style("font-weight", "700")
                        .style("pointer-events", "none");
                    return g;
                },
                update => update,
                exit => exit.transition(t).style("opacity", 0).remove()
            )
            .interrupt()
            .style("opacity", 1)
            .attr("transform", d => `translate(${d.x},${d.y})`)
            .sort((a, b) => b.joueurs - a.joueurs) // les petites bulles passent devant
            .on("mouseover", afficherInfobulle)
            .on("mousemove", deplacerInfobulle)
            .on("mouseout", cacherInfobulle)
            .on("click", cliquerBulle)
            .call(g => g.select("circle").transition(t)
                .attr("r", d => Math.max(4, r(d.joueurs)))
                .attr("fill", d => d.membres.length > 1 ? COULEURS.groupe.fond : COULEURS.seul.fond)
                .attr("fill-opacity", 0.85)
                .attr("stroke", d => d.membres.length > 1 ? COULEURS.groupe.bord : COULEURS.seul.bord)
                .attr("stroke-width", d => d.membres.some(m => m.code === etat.paysSelectionne) ? 3.5 : 1.5))
            .call(g => g.select("text")
                .text(d => r(d.joueurs) >= 16 ? court(d.joueurs) : "")
                .attr("fill", d => d.membres.length > 1 ? COULEURS.groupe.texte : COULEURS.seul.texte));
    }

    // -------------------------------------------------
    // 5. Interactions sur les bulles
    // -------------------------------------------------
    function afficherInfobulle(event, d) {
        const groupe = d.membres.length > 1;
        const lignesPays = d.membres.slice(0, 6).map(m => `
            <div class="infobulle-ligne">
                <span>${echapper(m.pays)}</span><strong>${nombre(m.joueurs)}</strong>
            </div>`).join("");
        const reste = d.membres.length > 6 ? `<div class="infobulle-note">+ ${d.membres.length - 6} autres pays</div>` : "";

        infobulle.montrer(event, `
            <div class="titre-infobulle">${groupe ? `${d.membres.length} pays regroupés` : echapper(d.membres[0].pays)}</div>
            <div class="infobulle-valeur">${nombre(d.joueurs)} joueurs</div>
            <div>${d.nb} tournoi${d.nb > 1 ? "s" : ""} · ${libelle(periodeCourante())}</div>
            ${groupe
                ? `${lignesPays}${reste}<div class="infobulle-note">Cliquez pour zoomer</div>`
                : `<div class="infobulle-note">Cliquez pour voir les tournois</div>`}
        `);
    }

    function deplacerInfobulle(event) {
        infobulle.deplacer(event);
    }

    function cacherInfobulle() {
        infobulle.cacher();
    }

    function cliquerBulle(event, d) {
        event.stopPropagation();
        cacherInfobulle();

        if (d.membres.length > 1) {
            // Cluster : on zoome sur les pays qu'il contient pour les séparer
            const bornes = L.latLngBounds(d.membres.map(m => [m.lat, m.lon]));
            carte.flyToBounds(bornes.pad(0.6), { maxZoom: 6, duration: 0.8 });
        } else {
            // Pays seul : on affiche ses tournois (lien avec le 2e CSV)
            etat.paysSelectionne = d.membres[0].code;
            afficherDetails();
            dessinerCarte(false);
            document.getElementById("details").scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    }

    // -------------------------------------------------
    // 6. Détail des tournois d'un pays (tournois_pokemon_tcg.csv)
    // -------------------------------------------------
    function afficherDetails() {
        const zone = document.getElementById("details");
        if (!etat.paysSelectionne) {
            zone.hidden = true;
            return;
        }

        const p = periodeCourante();
        const info = infosPays.get(etat.paysSelectionne);
        const liste = tournois
            .filter(t => t.code === etat.paysSelectionne && cle[etat.mode](t) === p)
            .sort((a, b) => d3.ascending(a.date, b.date));

        zone.hidden = false;
        document.getElementById("details-titre").innerHTML =
            `${echapper(info.pays)} <span>· ${libelle(p)}</span>`;

        const conteneur = d3.select("#details-liste").html("");
        if (liste.length === 0) {
            conteneur.html(`<p class="vide">Aucun tournoi dans ce pays sur cette période. Changez de période avec la frise.</p>`);
            return;
        }

        const formatDate = d3.utcFormat("%d/%m/%Y");
        conteneur.selectAll("div.tournoi")
            .data(liste)
            .join("div")
            .attr("class", "tournoi")
            .html(t => `
                <div>
                    <div class="tournoi-nom" title="${echapper(t.tournoi)}">${echapper(t.tournoi)}</div>
                    <div class="tournoi-infos">${formatDate(new Date(t.date))} · ${echapper(t.type)}</div>
                </div>
                <div class="tournoi-joueurs">${nombre(t.joueurs)} joueurs</div>`);
    }

    document.getElementById("details-fermer").addEventListener("click", () => {
        etat.paysSelectionne = null;
        afficherDetails();
        dessinerCarte(false);
    });

    // -------------------------------------------------
    // 7. Frise temporelle (diagramme en barres cliquable)
    // -------------------------------------------------
    const frise = { largeur: 900, hauteur: 130, marge: { top: 10, right: 10, bottom: 24, left: 10 } };
    const svgFrise = d3.select("#frise").append("svg")
        .attr("viewBox", `0 0 ${frise.largeur} ${frise.hauteur}`)
        .style("display", "block")
        .style("width", "100%")
        .style("height", "auto");
    const gBarres = svgFrise.append("g");
    const gAxe = svgFrise.append("g").attr("transform", `translate(0,${frise.hauteur - frise.marge.bottom})`);

    function dessinerFrise() {
        const liste = periodes[etat.mode];
        const tot = totaux[etat.mode];
        const courant = periodeCourante();
        const bas = frise.hauteur - frise.marge.bottom;

        const x = d3.scaleBand()
            .domain(liste)
            .range([frise.marge.left, frise.largeur - frise.marge.right])
            .padding(etat.mode === "mois" ? 0.15 : 0.3);
        const y = d3.scaleLinear()
            .domain([0, d3.max(tot.values())])
            .range([bas, frise.marge.top]);

        const groupes = gBarres.selectAll("g.periode")
            .data(liste, d => d)
            .join(enter => {
                const g = enter.append("g").attr("class", "periode").style("cursor", "pointer");
                g.append("rect").attr("class", "zone").attr("fill", "transparent"); // zone cliquable même si 0
                g.append("rect").attr("class", "barre");
                g.append("title");
                return g;
            })
            .on("click", (event, d) => allerA(liste.indexOf(d)));

        groupes.select(".zone")
            .attr("x", d => x(d) - (x.step() - x.bandwidth()) / 2)
            .attr("width", x.step())
            .attr("y", 0)
            .attr("height", bas);

        groupes.select(".barre")
            .attr("x", d => x(d))
            .attr("width", x.bandwidth())
            .attr("rx", Math.min(3, x.bandwidth() / 2))
            .transition().duration(200)
            .attr("y", d => y(tot.get(d)))
            .attr("height", d => bas - y(tot.get(d)))
            .attr("fill", d => d === courant ? COULEURS.frise.courant : COULEURS.frise.autre);

        groupes.select("title").text(d => `${libelle(d)} : ${nombre(tot.get(d))} joueurs`);

        // En mode mois, une graduation par année (sur janvier)
        const graduations = etat.mode === "mois" ? liste.filter(p => p.endsWith("-01")) : liste;
        gAxe.call(d3.axisBottom(x).tickValues(graduations).tickFormat(p => p.slice(0, 4)).tickSizeOuter(0))
            .attr("class", "axe-graphique")
            .call(a => a.selectAll("text").attr("font-size", "12px"));
    }

    // -------------------------------------------------
    // 8. Légende des tailles (cercles imbriqués)
    // -------------------------------------------------
    function dessinerLegende() {
        const r = rayons[etat.mode];
        const max = r.domain()[1];
        const valeurs = [max, max * 0.35, max * 0.08].map(v => +d3.format(".2r")(v));
        const base = RAYON_MAX * 2 + 4;
        const cx = RAYON_MAX + 2;

        const legende = d3.select("#legende").html(`<div class="legende-titre">Joueurs en tournoi</div>`);
        const svg = legende.append("svg").attr("width", base + 60).attr("height", base + 2);

        const g = svg.selectAll("g").data(valeurs).join("g");
        g.append("circle")
            .attr("cx", cx)
            .attr("cy", v => base - r(v))
            .attr("r", v => r(v))
            .attr("fill", "none")
            .attr("stroke", "#8a8a93");
        g.append("line")
            .attr("x1", cx).attr("x2", base + 6)
            .attr("y1", v => base - 2 * r(v)).attr("y2", v => base - 2 * r(v))
            .attr("stroke", "rgba(60,60,67,.2)").attr("stroke-dasharray", "2 2");
        g.append("text")
            .attr("x", base + 8)
            .attr("y", v => base - 2 * r(v))
            .attr("dy", "0.35em")
            .attr("font-size", 10)
            .attr("fill", "#5e5e66")
            .text(v => court(v));

        legende.append("div").attr("class", "legende-couleurs").html(`
            <span><i style="background:${COULEURS.seul.fond}"></i>1 pays</span>
            <span><i style="background:${COULEURS.groupe.fond}"></i>Regroupement</span>`);
    }

    // -------------------------------------------------
    // 9. Navigation dans le temps
    // -------------------------------------------------
    const curseur = document.getElementById("curseur");

    // Bornes du curseur selon le mode (mois ou année)
    function majCurseur() {
        const liste = periodes[etat.mode];
        curseur.max = liste.length - 1;
        document.getElementById("curseur-debut").textContent = libelle(liste[0]);
        document.getElementById("curseur-fin").textContent = libelle(liste[liste.length - 1]);
    }

    function mettreAJourEntete() {
        const p = periodeCourante();
        const total = totaux[etat.mode].get(p);
        const enLigneP = enLigne[etat.mode].get(p);
        document.getElementById("periode").textContent = libelle(p).replace(/^./, c => c.toUpperCase());
        document.getElementById("total").textContent =
            (total ? `${nombre(total)} joueurs en tournoi` : "Aucun tournoi en présentiel") +
            (enLigneP ? ` · ${nombre(enLigneP)} en ligne` : "");
    }

    function allerA(index) {
        etat.index = Math.max(0, Math.min(periodes[etat.mode].length - 1, index));
        curseur.value = etat.index;
        mettreAJourEntete();
        dessinerCarte();
        dessinerFrise();
        afficherDetails();
    }

    function changerMode(mode) {
        if (mode === etat.mode) return;
        const p = periodeCourante();
        etat.mode = mode;
        // On garde la même époque : mai 2024 -> 2024, et 2024 -> janvier 2024
        etat.index = mode === "annee"
            ? periodes.annee.indexOf(p.slice(0, 4))
            : Math.max(0, periodes.mois.findIndex(m => m.startsWith(p)));
        majBoutonsMode();
        majCurseur();
        dessinerLegende();
        allerA(etat.index);
    }

    function majBoutonsMode() {
        document.querySelectorAll("[data-mode]").forEach(b => {
            b.classList.toggle("actif", b.dataset.mode === etat.mode);
        });
    }

    document.querySelectorAll("[data-mode]").forEach(b =>
        b.addEventListener("click", () => changerMode(b.dataset.mode)));
    // "input" se déclenche en continu pendant qu'on fait glisser le curseur
    curseur.addEventListener("input", () => allerA(+curseur.value));
    document.getElementById("precedent").addEventListener("click", () => allerA(etat.index - 1));
    document.getElementById("suivant").addEventListener("click", () => allerA(etat.index + 1));
    document.addEventListener("keydown", e => {
        // Le curseur et les menus gèrent déjà les flèches ; sur la carte, elles servent à la déplacer
        if (e.target.closest?.("input, select, textarea, #carte")) return;
        if (e.key === "ArrowLeft") allerA(etat.index - 1);
        if (e.key === "ArrowRight") allerA(etat.index + 1);
    });

    // Premier affichage
    majBoutonsMode();
    majCurseur();
    dessinerLegende();
    allerA(etat.index);
}
