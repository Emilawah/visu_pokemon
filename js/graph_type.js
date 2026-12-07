// =====================================================================
//  Graphique en araignée : nombre de Pokémon par type, par génération
// =====================================================================
import {
    NOMS_TYPES, NOMS_GEN, couleurType, urlIcone, imgIcone, echapper,
    chargerPokemon, afficherErreur, creerInfobulle, brancherInfobulle, remplirGenerations
} from "./commun.js";

// ---------- Paramètres ----------
const TAILLE = 650;                 // viewBox carré
const CENTRE = TAILLE / 2;
const RAYON = 225;
const NB_GRADUATIONS = 5;
const TAILLE_ICONE = 30;

const angle = d3.scalePoint().domain(NOMS_TYPES).range([0, 2 * Math.PI * (1 - 1 / NOMS_TYPES.length)]);
const xy = (a, r) => [r * Math.sin(a), -r * Math.cos(a)];

const svg = d3.select("#graphique").append("svg")
    .attr("viewBox", `0 0 ${TAILLE} ${TAILLE}`)
    .attr("role", "img")
    .attr("aria-label", "Graphique araignée du nombre de Pokémon par type");
const g = svg.append("g").attr("transform", `translate(${CENTRE},${CENTRE})`);

const gGrille = g.append("g");
const gAxes = g.append("g");
const gForme = g.append("g");
const gPoints = g.append("g");
const gIcones = g.append("g");
const gLabels = g.append("g");

const infobulle = creerInfobulle();

// ---------- Éléments fixes : dessinés une seule fois ----------
gAxes.selectAll("line").data(NOMS_TYPES).join("line")
    .attr("class", "axe").attr("x1", 0).attr("y1", 0)
    .attr("x2", d => xy(angle(d), RAYON)[0]).attr("y2", d => xy(angle(d), RAYON)[1]);

gIcones.selectAll("image").data(NOMS_TYPES).join("image")
    .attr("href", urlIcone)
    .attr("width", TAILLE_ICONE).attr("height", TAILLE_ICONE)
    .attr("x", d => xy(angle(d), RAYON + 28)[0] - TAILLE_ICONE / 2)
    .attr("y", d => xy(angle(d), RAYON + 28)[1] - TAILLE_ICONE / 2)
    .on("error", function () { d3.select(this).attr("display", "none"); })
    .append("title").text(d => d);

gLabels.selectAll("text").data(NOMS_TYPES).join("text")
    .attr("class", "etiquette")
    .attr("x", d => xy(angle(d), RAYON + 58)[0])
    .attr("y", d => xy(angle(d), RAYON + 58)[1])
    .attr("text-anchor", d => { const x = xy(angle(d), 1)[0]; return Math.abs(x) < 0.15 ? "middle" : x > 0 ? "start" : "end"; })
    .attr("dominant-baseline", "middle")
    .attr("fill", d => d3.color(couleurType(d)).darker(0.8))
    .text(d => d);

// ---------- Calculs ----------
// mode : "tous" (Type 1 ou Type 2), "type1" (type principal) ou "type2" (type secondaire des doubles types)
function calculer(liste, mode) {
    return NOMS_TYPES.map(type => {
        const membres = liste.filter(d =>
            mode === "type1" ? d.type1 === type :
                mode === "type2" ? d.type2 === type :
                    d.type1 === type || d.type2 === type);
        return { type, valeur: membres.length, membres };
    });
}

function echelleRadiale(valeurs) {
    const maxi = Math.max(1, d3.max(valeurs, d => d.valeur));
    const pas = d3.tickStep(0, maxi, NB_GRADUATIONS);
    const haut = Math.max(pas, Math.ceil(maxi / pas) * pas);
    return { r: d3.scaleLinear().domain([0, haut]).range([0, RAYON]), pas, haut };
}

const polygone = r => d3.lineRadial()
    .curve(d3.curveLinearClosed)
    .angle(d => angle(d.type))
    .radius(d => r(d.valeur));

function contenuInfobulle(d) {
    const exemples = d.membres.slice(0, 4).map(m => echapper(m.nom)).join(", ");
    return `<div class="titre-infobulle">${imgIcone(d.type)}${d.type}</div>` +
        `<div class="infobulle-valeur">${d.valeur} Pokémon</div>` +
        (exemples ? `<div class="infobulle-note">${exemples}${d.membres.length > 4 ? "…" : ""}</div>` : "");
}

// ---------- Rendu ----------
chargerPokemon().then(donnees => {
    const generations = [...new Set(donnees.map(d => d.generation))].sort((a, b) => a - b);
    remplirGenerations("#select-gen", generations);

    const parGen = gen => gen === "tout" ? donnees : donnees.filter(d => d.generation === +gen);
    let premierRendu = true;

    function dessiner() {
        const gen = d3.select("#select-gen").property("value");
        const mode = d3.select("#select-types").property("value");
        const t = d3.transition().duration(premierRendu ? 0 : 700).ease(d3.easeCubicInOut);
        premierRendu = false;

        const liste = parGen(gen);
        const valeurs = calculer(liste, mode);
        const { r, pas, haut } = echelleRadiale(valeurs);

        const niveaux = d3.range(pas, haut + pas / 2, pas);
        gGrille.selectAll("circle").data(niveaux).join("circle").attr("class", "anneau").attr("r", d => r(d));
        gGrille.selectAll("text").data(niveaux).join("text")
            .attr("class", "graduation").attr("x", 4).attr("y", d => -r(d) - 3)
            .text(d => d);

        const zero = valeurs.map(v => ({ type: v.type, valeur: 0 }));
        gForme.selectAll("path").data([valeurs]).join(
            enter => enter.append("path").attr("class", "forme").attr("d", polygone(r)(zero))
        ).transition(t).attr("d", d => polygone(r)(d));

        gPoints.selectAll("circle").data(valeurs, d => d.type).join(
            enter => enter.append("circle").attr("class", "point").attr("r", 7)
                .attr("fill", d => couleurType(d.type)).attr("cx", 0).attr("cy", 0)
                .attr("tabindex", 0)
                .on("mouseenter.taille focus.taille", function () {
                    d3.select(this).transition("survol").duration(150).attr("r", 12);
                })
                .on("mouseleave.taille blur.taille", function () {
                    d3.select(this).transition("survol").duration(150).attr("r", 7);
                })
                .call(sel => brancherInfobulle(sel, infobulle, contenuInfobulle))
        )
            .attr("aria-label", d => `${d.type} : ${d.valeur} Pokémon`)
            .transition(t)
            .attr("cx", d => xy(angle(d.type), r(d.valeur))[0])
            .attr("cy", d => xy(angle(d.type), r(d.valeur))[1]);

        const top = [...valeurs].sort((a, b) => b.valeur - a.valeur)[0];
        const libelle = { tous: "types 1 et 2", type1: "type 1 uniquement", type2: "doubles types (type 2)" }[mode];
        const titre = gen === "tout" ? "Toutes générations" : `Génération ${gen} (${NOMS_GEN[gen]})`;
        // En mode "doubles types", seuls les Pokémon qui ont un type 2 sont comptés
        const nbPokemon = mode === "type2" ? liste.filter(d => d.type2).length : liste.length;
        d3.select("#resume").html(
            `<strong>${titre}</strong> – ${libelle} : ${nbPokemon} Pokémon. ` +
            `Type le plus représenté : <strong>${top.type}</strong> (${top.valeur} Pokémon).`
        );
    }

    d3.selectAll("#select-gen, #select-types").on("change", dessiner);
    dessiner();
}).catch(erreur => {
    console.error("Erreur lors de la lecture du CSV :", erreur);
    afficherErreur("#graphique");
});
