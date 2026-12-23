document.addEventListener("DOMContentLoaded", () => {
    const cards = document.querySelectorAll(".game-card");

    cards.forEach((card, index) => {
        card.style.setProperty("--i", index);

        if (card.classList.contains("empty")) {
            const label = card.textContent;
            let timer = null;

            card.setAttribute("aria-disabled", "true");
            card.addEventListener("click", (event) => {
                event.preventDefault();
                card.textContent = "Скоро буде!";
                clearTimeout(timer);
                timer = setTimeout(() => {
                    card.textContent = label;
                }, 1200);
            });
        }
    });
});