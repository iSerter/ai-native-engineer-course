/**
 * AI-Native Engineer — Zero-Dependency Slide Deck Controller
 * Controls: ArrowRight/Space (next), ArrowLeft (prev), O/G (overview), N (speaker notes), F (fullscreen).
 */

function initDeck() {
  const deck = document.querySelector(".deck");
  if (!deck) return;

  const slides = Array.from(deck.querySelectorAll(".slide"));
  if (slides.length === 0) return;

  let currentIndex = 0;

  // Build HUD and Notes Drawer
  const hud = document.createElement("footer");
  hud.className = "deck-hud";
  hud.innerHTML = `
    <div class="deck-progress"><div class="deck-progress-bar"></div></div>
    <div class="deck-hud-group">
      <strong class="deck-title"></strong>
    </div>
    <div class="deck-hud-group">
      <button type="button" class="deck-btn" data-action="prev" title="Previous (←)">← Prev</button>
      <span class="deck-counter">1 / ${slides.length}</span>
      <button type="button" class="deck-btn" data-action="next" title="Next (→ / Space)">Next →</button>
      <button type="button" class="deck-btn" data-action="overview" title="Overview Grid (O)">Grid (O)</button>
      <button type="button" class="deck-btn" data-action="notes" title="Speaker Notes (N)">Notes (N)</button>
    </div>
  `;
  document.body.appendChild(hud);

  const notesDrawer = document.createElement("aside");
  notesDrawer.className = "deck-notes-drawer";
  notesDrawer.innerHTML = `<h4>Speaker Notes</h4><p class="deck-notes-text"></p>`;
  document.body.appendChild(notesDrawer);

  const progressBar = hud.querySelector(".deck-progress-bar");
  const counterEl = hud.querySelector(".deck-counter");
  const titleEl = hud.querySelector(".deck-title");
  const notesTextEl = notesDrawer.querySelector(".deck-notes-text");

  titleEl.textContent = document.title || "AI-Native Engineer";

  function getUnrevealedSteps(slide) {
    return Array.from(slide.querySelectorAll(".step:not(.is-revealed)"));
  }

  function revealAllSteps(slide) {
    slide.querySelectorAll(".step").forEach((el) => el.classList.add("is-revealed"));
  }

  function resetSteps(slide) {
    slide.querySelectorAll(".step").forEach((el) => el.classList.remove("is-revealed"));
  }

  function updateNotes(slide) {
    const noteEl = slide.querySelector(".notes");
    notesTextEl.textContent = noteEl
      ? noteEl.textContent.trim()
      : "No speaker notes for this slide.";
  }

  function goTo(index, { revealSteps = false } = {}) {
    const clamped = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, idx) => {
      slide.classList.toggle("is-active", idx === clamped);
      if (idx === clamped) {
        if (revealSteps) revealAllSteps(slide);
        else resetSteps(slide);
      }
    });
    currentIndex = clamped;
    counterEl.textContent = `${currentIndex + 1} / ${slides.length}`;
    const pct = slides.length > 1 ? (currentIndex / (slides.length - 1)) * 100 : 100;
    progressBar.style.width = `${pct}%`;
    updateNotes(slides[currentIndex]);
    history.replaceState(null, "", `#slide-${currentIndex + 1}`);
  }

  function next() {
    if (document.body.classList.contains("is-overview")) {
      document.body.classList.remove("is-overview");
      return;
    }
    const pending = getUnrevealedSteps(slides[currentIndex]);
    if (pending.length > 0) {
      pending[0].classList.add("is-revealed");
      return;
    }
    if (currentIndex < slides.length - 1) {
      goTo(currentIndex + 1);
    }
  }

  function prev() {
    if (document.body.classList.contains("is-overview")) {
      document.body.classList.remove("is-overview");
      return;
    }
    const revealed = Array.from(slides[currentIndex].querySelectorAll(".step.is-revealed"));
    if (revealed.length > 0) {
      revealed[revealed.length - 1].classList.remove("is-revealed");
      return;
    }
    if (currentIndex > 0) {
      goTo(currentIndex - 1, { revealSteps: true });
    }
  }

  function toggleOverview() {
    document.body.classList.toggle("is-overview");
  }

  function toggleNotes() {
    notesDrawer.classList.toggle("is-open");
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  // Click slide in overview mode to jump directly
  slides.forEach((slide, idx) => {
    slide.addEventListener("click", () => {
      if (document.body.classList.contains("is-overview")) {
        document.body.classList.remove("is-overview");
        goTo(idx);
      }
    });
  });

  // HUD buttons
  hud.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action === "next") next();
    else if (action === "prev") prev();
    else if (action === "overview") toggleOverview();
    else if (action === "notes") toggleNotes();
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    switch (event.key) {
      case "ArrowRight":
      case "PageDown":
      case " ":
        event.preventDefault();
        next();
        break;
      case "ArrowLeft":
      case "PageUp":
        event.preventDefault();
        prev();
        break;
      case "Home":
        event.preventDefault();
        goTo(0);
        break;
      case "End":
        event.preventDefault();
        goTo(slides.length - 1, { revealSteps: true });
        break;
      case "o":
      case "O":
      case "g":
      case "G":
        event.preventDefault();
        toggleOverview();
        break;
      case "n":
      case "N":
        event.preventDefault();
        toggleNotes();
        break;
      case "f":
      case "F":
        event.preventDefault();
        toggleFullscreen();
        break;
      case "Escape":
        document.body.classList.remove("is-overview");
        notesDrawer.classList.remove("is-open");
        break;
      default:
        break;
    }
  });

  // Read initial slide from hash
  const match = window.location.hash.match(/^#slide-(\d+)$/);
  const initialIndex = match ? parseInt(match[1], 10) - 1 : 0;
  goTo(initialIndex);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDeck);
} else {
  initDeck();
}
