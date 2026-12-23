        const guessInput = document.getElementById("guess");
        const checkBtn = document.getElementById("check");
        const restartBtn = document.getElementById("restart");
        const hintEl = document.getElementById("hint");
        const triesEl = document.getElementById("tries");
        const bestEl = document.getElementById("best");

        let secret = 0;
        let tries = 0;
        let finished = false;

        // Завантажуємо рекорд із браузера (якщо він є)
        let best = localStorage.getItem("guessBest");
        bestEl.textContent = best ? best : "-";

        function newGame() {
            secret = Math.floor(Math.random() * 100) + 1;
            tries = 0;
            finished = false;
            triesEl.textContent = tries;
            hintEl.textContent = "";
            guessInput.value = "";
            guessInput.disabled = false;
            checkBtn.disabled = false;
            guessInput.focus();
        }

        function checkGuess() {
            if (finished) return;

            const value = Number(guessInput.value);

            if (!Number.isInteger(value) || value < 1 || value > 100) {
                hintEl.textContent = "Введи число від 1 до 100";
                return;
            }

            tries++;
            triesEl.textContent = tries;

            if (value < secret) {
                hintEl.textContent = "Більше ⬆";
            } else if (value > secret) {
                hintEl.textContent = "Менше ⬇";
            } else {
                finished = true;
                hintEl.textContent = `Вгадав за ${tries} спроб! 🎉`;
                guessInput.disabled = true;
                checkBtn.disabled = true;

                // Оновлюємо рекорд, якщо він кращий
                if (!best || tries < Number(best)) {
                    best = tries;
                    localStorage.setItem("guessBest", best);
                    bestEl.textContent = best;
                }
            }

            guessInput.value = "";
            guessInput.focus();
        }

        checkBtn.addEventListener("click", checkGuess);
        restartBtn.addEventListener("click", newGame);
        guessInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter") checkGuess();
        });

        newGame();