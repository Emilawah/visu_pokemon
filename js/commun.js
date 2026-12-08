// =====================================================================
//  commun.js : outils partagés par toutes les pages de visualisation.
//  Chargé en module ES ("import ... from './commun.js'") : chaque page
//  garde ainsi ses variables pour elle, sans polluer l'espace global.
//  D3 est chargé avant, en script classique (variable globale d3).
// =====================================================================

// ---------- Les 18 types : nom, couleur officielle, fichier d'icône ----------
export const TYPES = [
    { nom: "Normal", couleur: "#a8a77a", icone: "normal" },
    { nom: "Feu", couleur: "#ee8130", icone: "feu" },
    { nom: "Eau", couleur: "#6390f0", icone: "eau" },
    { nom: "Électrik", couleur: "#f7d02c", icone: "electrik" },
    { nom: "Plante", couleur: "#7ac74c", icone: "plante" },
    { nom: "Glace", couleur: "#96d9d6", icone: "glace" },
    { nom: "Combat", couleur: "#c22e28", icone: "combat" },
    { nom: "Poison", couleur: "#a33ea1", icone: "poison" },
    { nom: "Sol", couleur: "#e2bf65", icone: "sol" },
    { nom: "Vol", couleur: "#a98ff3", icone: "vol" },
    { nom: "Psy", couleur: "#f95587", icone: "psy" },
    { nom: "Insecte", couleur: "#a6b91a", icone: "insecte" },
    { nom: "Roche", couleur: "#b6a136", icone: "roche" },
    { nom: "Spectre", couleur: "#735797", icone: "spectre" },
    { nom: "Dragon", couleur: "#6f35fc", icone: "dragon" },
    { nom: "Ténèbres", couleur: "#705746", icone: "tenebres" },
    { nom: "Acier", couleur: "#b7b7ce", icone: "acier" },
    { nom: "Fée", couleur: "#d685ad", icone: "fee" }
];
export const NOMS_TYPES = TYPES.map(t => t.nom);
export const couleurType = d3.scaleOrdinal().domain(NOMS_TYPES).range(TYPES.map(t => t.couleur));

const FICHIERS_ICONES = new Map(TYPES.map(t => [t.nom, t.icone]));
export const urlIcone = type => `../assets/pokemon-types/${FICHIERS_ICONES.get(type)}.png`;
export const imgIcone = (type, classe = "icone-infobulle") =>
    `<img src="${urlIcone(type)}" alt="" class="${classe}" onerror="this.remove()">`;

// ---------- Générations et statistiques ----------
export const NOMS_GEN = {
    1: "Kanto", 2: "Johto", 3: "Hoenn", 4: "Sinnoh", 5: "Unys",
    6: "Kalos", 7: "Alola", 8: "Galar", 9: "Paldea"
};
export const libelleGen = g => `Génération ${g} – ${NOMS_GEN[g]}`;

export const STATS = ["PV", "Attaque", "Défense", "Atq. Spé.", "Déf. Spé.", "Vitesse"];

// ---------- Format des nombres à la française : 12 345 / 12,5 ----------
const locale = d3.formatLocale({ decimal: ",", thousands: "\u202f", grouping: [3], currency: ["", "\u202f€"] });
export const nombre = locale.format(",d");
export const decimal = locale.format(",.1f");
export const pourcent = locale.format(".1%");

// ---------- Sécurité : on n'injecte jamais de texte brut dans du HTML ----------
export const echapper = texte => String(texte ?? "").replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Chargement des données ----------
// pokemon.csv contient aussi les formes alternatives (Méga, Primo, formes de Motisma...),
// qui partagent le numéro "#" de l'espèce. Dans le fichier, la forme de base est TOUJOURS
// la première ligne d'un numéro : on garde donc la première occurrence de chaque numéro.
export async function chargerPokemon() {
    const lignes = await d3.csv("../csv/pokemon.csv", d => ({
        numero: +d["#"],
        nom: d["Nom"],
        type1: d["Type 1"],
        type2: d["Type 2"] || null,
        Total: +d["Total"],
        PV: +d["PV"],
        Attaque: +d["Attaque"],
        "Défense": +d["Défense"],
        "Atq. Spé.": +d["Atq. Spé."],
        "Déf. Spé.": +d["Déf. Spé."],
        Vitesse: +d["Vitesse"],
        generation: +d["Génération"],
        legendaire: d["Légendaire"] === "VRAI"
    }));
    const vus = new Set();
    return lignes.filter(d => {
        if (!d.generation || vus.has(d.numero)) return false;
        vus.add(d.numero);
        return true;
    });
}

// Table des efficacités : efficacite[attaquant][défenseur] = multiplicateur
export async function chargerEfficacites() {
    const lignes = await d3.csv("../csv/tableau_types_pokemon.csv");
    const table = {};
    for (const ligne of lignes) {
        const attaquant = ligne["ATT \\ DEF"];
        table[attaquant] = {};
        for (const defenseur of NOMS_TYPES) table[attaquant][defenseur] = +ligne[defenseur];
    }
    return table;
}

export function afficherErreur(selecteur, message = "Vérifiez que le site est servi par un serveur local (voir README).") {
    const zone = document.querySelector(selecteur);
    if (zone) zone.innerHTML = `
        <div class="erreur">
            <p><strong>Impossible de charger les données.</strong></p>
            <p>${echapper(message)}</p>
        </div>`;
}

// ---------- Infobulle partagée ----------
// montrer(event, html) : à la souris on suit le pointeur ; au clavier (focus) on se place
// à côté de l'élément. L'infobulle ne sort jamais de l'écran.
export function creerInfobulle() {
    let el = document.getElementById("infobulle");
    if (!el) {
        el = document.createElement("div");
        el.id = "infobulle";
        el.className = "infobulle";
        el.setAttribute("role", "tooltip");
        document.body.appendChild(el);
    }

    function placer(event) {
        let x, y;
        // Événement souris : il a une position (clientX/clientY).
        // Événement clavier (focus) : pas de position utile (0, 0), on prend celle de l'élément.
        const souris = event && event.clientX !== undefined && !(event.clientX === 0 && event.clientY === 0);
        if (souris) {
            x = event.clientX; y = event.clientY;
        } else {
            const r = (event?.currentTarget ?? event?.target)?.getBoundingClientRect?.();
            if (!r) return;
            x = r.right; y = r.top + r.height / 2;
        }
        const l = el.offsetWidth, h = el.offsetHeight, marge = 8;
        let gauche = x + 14, haut = y + 14;
        if (gauche + l > innerWidth - marge) gauche = x - 14 - l;
        if (haut + h > innerHeight - marge) haut = y - 14 - h;
        el.style.left = Math.max(marge, gauche) + "px";
        el.style.top = Math.max(marge, haut) + "px";
    }

    return {
        montrer(event, html) {
            el.innerHTML = html;
            placer(event);
            el.style.opacity = 1;
        },
        deplacer: placer,
        cacher() { el.style.opacity = 0; }
    };
}

// ---------- Accessibilité ----------
// Rend une sélection D3 utilisable au clavier : Tab pour l'atteindre,
// Entrée ou Espace pour l'activer (comme un clic).
export function rendreActivable(selection, action, libelle) {
    selection
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr("aria-label", libelle)
        .on("keydown.activable", function (event, d) {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                action.call(this, event, d);
            }
        });
    return selection;
}

// Branche une infobulle sur une sélection, à la souris ET au clavier
export function brancherInfobulle(selection, infobulle, contenu) {
    selection
        .on("mouseenter.info focus.info", (event, d) => infobulle.montrer(event, contenu(d)))
        .on("mousemove.info", event => infobulle.deplacer(event))
        .on("mouseleave.info blur.info", () => infobulle.cacher());
    return selection;
}

// Si l'image d'une icône est introuvable, on la cache au lieu d'afficher une image cassée
export function masquerSiErreur(selection) {
    return selection.on("error", function () { d3.select(this).attr("display", "none"); });
}

// ---------- Aides pour les pages ----------
// Liste triée des générations présentes dans les données : [1, 2, ..., 9]
export const listeGenerations = pokemon =>
    [...new Set(pokemon.map(d => d.generation))].sort((a, b) => a - b);

// Renvoie une fonction qui crée la transition d'un rendu :
// instantanée au premier affichage, animée ensuite (quand on change un filtre).
export function creerTransitions(duree) {
    let premiere = true;
    return () => {
        const t = d3.transition().duration(premiere ? 0 : duree).ease(d3.easeCubicInOut);
        premiere = false;
        return t;
    };
}

// Remplit un <select> de générations (avec l'option "Toutes")
export function remplirGenerations(select, generations) {
    d3.select(select).selectAll("option")
        .data(["tout", ...generations])
        .join("option")
        .attr("value", d => d)
        .text(d => d === "tout" ? "Toutes les générations" : libelleGen(d));
}
