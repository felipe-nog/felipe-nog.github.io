import { getVolume, setVolume, isMusicOn, setMusicOn } from "./audioControls.js";

const BUTTON_BG = "rgba(60, 25, 5, 0.85)";
const BUTTON_HOVER = "#b8400f";

function el(tag, css, parent) {
  const node = document.createElement(tag);
  node.style.cssText = css;
  parent?.appendChild(node);
  return node;
}

function createButton(label, parent) {
  const button = el(
    "button",
    `width: 260px; height: 46px; border: 2px solid #ffb347; border-radius: 8px;
     background: ${BUTTON_BG}; color: #ffe9b0; cursor: pointer;
     font: 700 19px Georgia, serif; letter-spacing: 3px;`,
    parent,
  );
  button.textContent = label;
  button.addEventListener("mouseenter", () => (button.style.background = BUTTON_HOVER));
  button.addEventListener("mouseleave", () => (button.style.background = BUTTON_BG));
  return button;
}

function createSlider(label, channel, parent) {
  const row = el(
    "label",
    `display: grid; grid-template-columns: 110px 1fr 48px; align-items: center;
     gap: 12px; font-size: 15px; letter-spacing: 1px; cursor: pointer;`,
    parent,
  );
  el("span", "", row).textContent = label;
  const input = el("input", "width: 100%; accent-color: #ffb347; cursor: pointer;", row);
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.step = "1";
  const value = el("span", "text-align: right; font-variant-numeric: tabular-nums;", row);

  const refresh = () => {
    const percent = Math.round(getVolume(channel) * 100);
    input.value = String(percent);
    value.textContent = `${percent}%`;
  };
  input.addEventListener("input", () => {
    setVolume(channel, Number(input.value) / 100);
    refresh();
  });
  refresh();
  return refresh;
}

/**
 * Menu de pausa com controle de volume.
 * O jogo é pausado de fora (main.js), quando o mouse é liberado (ESC) ou com P.
 * `onResumeRequest` é chamado ao clicar em CONTINUAR ou apertar P: quem chama
 * decide como retomar (ex.: recapturar o mouse) e depois chama `resume()`.
 */
export function setupPauseMenu({ onResumeRequest, onPauseRequest } = {}) {
  const root = el(
    "div",
    `position: fixed; inset: 0; z-index: 30; display: none; flex-direction: column;
     align-items: center; justify-content: center; gap: 14px;
     background: radial-gradient(ellipse at center, rgba(20, 14, 8, 0.72), rgba(0, 0, 0, 0.9));
     color: #ffe9b0; font-family: Georgia, "Times New Roman", serif; user-select: none;`,
    document.body,
  );
  const title = el(
    "h1",
    `margin: 0 0 6px; font-size: 56px; letter-spacing: 8px; color: #ffd24a;
     text-shadow: 0 0 22px rgba(255, 200, 60, 0.6), 0 3px 6px #000;`,
    root,
  );
  title.textContent = "PAUSADO";

  const panel = el(
    "div",
    `display: flex; flex-direction: column; gap: 12px; width: min(420px, 80vw);
     padding: 18px 22px; margin-bottom: 8px; border-radius: 10px;
     background: rgba(10, 6, 4, 0.7); border: 2px solid rgba(255, 200, 80, 0.45);`,
    root,
  );
  const panelTitle = el(
    "div",
    "font: 700 14px Georgia, serif; letter-spacing: 3px; color: #ffb347;",
    panel,
  );
  panelTitle.textContent = "SOM";
  const refreshers = [
    createSlider("Geral", "master", panel),
    createSlider("Música", "music", panel),
    createSlider("Efeitos", "sfx", panel),
  ];

  const musicToggle = el(
    "label",
    "display: flex; align-items: center; gap: 10px; font-size: 15px; cursor: pointer;",
    panel,
  );
  const musicCheckbox = el("input", "accent-color: #ffb347; cursor: pointer;", musicToggle);
  musicCheckbox.type = "checkbox";
  el("span", "", musicToggle).textContent = "Música ligada (Q)";
  musicCheckbox.addEventListener("change", () => setMusicOn(musicCheckbox.checked));

  const resumeButton = createButton("CONTINUAR", root);
  const restartButton = createButton("REINICIAR", root);

  const notice = el(
    "p",
    "margin: 4px 0 0; min-height: 18px; font-size: 14px; font-style: italic; color: #ffb347;",
    root,
  );
  const hint = el("p", "margin: 0; font-size: 13px; opacity: 0.7;", root);
  hint.textContent = "ESC ou P pausa o jogo · P continua";

  let paused = false;

  function pause() {
    if (paused) return;
    paused = true;
    refreshers.forEach((refresh) => refresh());
    musicCheckbox.checked = isMusicOn();
    notice.textContent = "";
    root.style.display = "flex";
  }

  function resume() {
    if (!paused) return;
    paused = false;
    root.style.display = "none";
    resumeButton.style.background = BUTTON_BG;
  }

  function requestResume() {
    if (paused && onResumeRequest) onResumeRequest();
  }

  resumeButton.addEventListener("click", requestResume);
  restartButton.addEventListener("click", () => window.location.reload());

  // Captura no window: roda antes dos outros atalhos do jogo e os bloqueia
  // enquanto pausado (C, H, K, G, pulo...). keyup continua passando para
  // que teclas soltas durante a pausa não fiquem "presas".
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.code === "KeyP" && !event.repeat) {
        if (paused) requestResume();
        else if (onPauseRequest) onPauseRequest();
        event.stopImmediatePropagation();
        return;
      }
      if (event.code === "Escape" && !event.repeat && !paused && onPauseRequest) {
        // Com o mouse capturado o navegador consome o ESC e dispara o unlock;
        // aqui cobre o caso sem captura (câmera orbital).
        onPauseRequest({ fromEscape: true });
      }
      if (paused) event.stopImmediatePropagation();
    },
    true,
  );

  return {
    pause,
    resume,
    isPaused: () => paused,
    /** Mensagem exibida quando o navegador recusa recapturar o mouse. */
    showNotice: (text) => (notice.textContent = text),
  };
}
