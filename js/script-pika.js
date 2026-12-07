// Animation du Pikachu et du fond de forêt au défilement
document.addEventListener("DOMContentLoaded", () => {
    const pikachu = document.getElementById("moving-pikachu");
    const section = document.getElementById("pikachu-animation-section");
    if (!pikachu || !section) return;

    // Si l'utilisateur préfère moins d'animations, Pikachu reste simplement visible
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pikachu.style.opacity = 1;
        pikachu.style.transform = "translateX(40vw)";
        return;
    }

    let enAttente = false;

    function animer() {
        enAttente = false;
        const rect = section.getBoundingClientRect();
        // progress = 0 quand la section entre par le bas de l'écran, 1 quand elle sort par le haut
        const total = window.innerHeight + rect.height;
        const progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / total));

        pikachu.style.opacity = progress > 0.05 && progress < 0.95 ? 1 : 0;
        pikachu.style.transform = `translateX(${progress * 85}vw)`;
        // Le fond défile en sens inverse : effet de parallaxe
        section.style.backgroundPosition = `${progress * -500}px 0`;
    }

    // Un seul calcul par image affichée, même si "scroll" se déclenche plus souvent
    window.addEventListener("scroll", () => {
        if (!enAttente) {
            enAttente = true;
            requestAnimationFrame(animer);
        }
    }, { passive: true });

    animer();
});
