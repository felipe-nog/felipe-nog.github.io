import * as THREE from "three";
import { loadingManager } from "../loading/loadingManager.js";

const SOUND_PATH = "./assets/sounds/";

const SOUNDS = {
  music: { file: "main_music.mp3", volume: 0.35 },
  crossbowShoot: { file: "crossbow_shoot.ogg", volume: 0.7 },
  playerHit: { file: "player_taking_damage.ogg", volume: 0.9 },
  shieldBlock: { file: "block_damage.ogg", volume: 0.9 },
  playerDeath: { file: "death_player.ogg", volume: 1 },
  collectKey: { file: "collect_key.ogg", volume: 0.8 },
  placeKey: { file: "placing_key_on_padestal.ogg", volume: 0.9 },
  door: {
    file: "door_opening.mp3",
    volume: 0.6,
  },
  beholderShoot: { file: "beholder_shoot.ogg", volume: 0.8 },
  beholderHit: { file: "beholder_taking_damage.ogg", volume: 0.8 },
  beholderDeath: { file: "beholder_death.ogg", volume: 0.9 },
  ghostShoot: { file: "ghost_shoot.ogg", volume: 0.9 },
  ghostHit: { file: "ghost_taking_damage.ogg", volume: 0.9 },
  ghostDeath: { file: "ghost_death.ogg", volume: 0.9 },
};

const HEARING_RANGE = 80; // sons posicionais somem além desta distância

const VOLUME_STORAGE_KEY = "dungeonCastle.volume";
const DEFAULT_VOLUMES = { master: 0.5, music: 0.6, sfx: 0.8 };
const volumes = { ...DEFAULT_VOLUMES };
try {
  const saved = JSON.parse(localStorage.getItem(VOLUME_STORAGE_KEY));
  for (const channel of Object.keys(volumes)) {
    const value = saved?.[channel];
    if (typeof value === "number" && value >= 0 && value <= 1) volumes[channel] = value;
  }
} catch {
  // localStorage indisponível ou corrompido: usa os padrões
}

const context = THREE.AudioContext.getContext();
const masterGain = context.createGain();
masterGain.connect(context.destination);

const musicGain = context.createGain();
musicGain.connect(masterGain);

const sfxGain = context.createGain();
sfxGain.connect(masterGain);

const buffers = {};
const loader = new THREE.AudioLoader(loadingManager);
Object.entries(SOUNDS).forEach(([name, { file }]) => {
  loader.load(SOUND_PATH + encodeURI(file), (buffer) => (buffers[name] = buffer));
});

let listener = null; // câmera, para atenuar sons por distância
const listenerPosition = new THREE.Vector3();

let musicSource = null;
let musicOn = true;
let musicStarted = false;

export function setAudioListener(camera) {
  listener = camera;
}

/**
 * Toca um efeito. Com `position` (THREE.Vector3) o volume cai com a distância
 */
export function playSound(name, position) {
  const buffer = buffers[name];
  if (!buffer) return;
  if (context.state === "suspended") context.resume();

  let volume = SOUNDS[name].volume;
  if (position && listener) {
    listener.getWorldPosition(listenerPosition);
    const falloff = 1 - listenerPosition.distanceTo(position) / HEARING_RANGE;
    if (falloff <= 0) return;
    volume *= falloff * falloff;
  }

  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.value = volume;
  source.connect(gain).connect(sfxGain);
  source.start();
}

function startMusic() {
  if (musicSource || !buffers.music) return;
  musicSource = context.createBufferSource();
  musicSource.buffer = buffers.music;
  musicSource.loop = true;
  musicSource.connect(musicGain);
  musicSource.start();
}

/** Chamado após o clique em START (liberação de áudio pelo navegador). */
export function startAudio() {
  if (context.state === "suspended") context.resume();
  musicStarted = true;
  startMusic();
}

function applyVolumes() {
  masterGain.gain.value = volumes.master;
  musicGain.gain.value = musicOn ? SOUNDS.music.volume * volumes.music : 0;
  sfxGain.gain.value = volumes.sfx;
}
applyVolumes();

/** Canais: "master", "music" ou "sfx". Valor entre 0 e 1, salvo entre sessões. */
export function setVolume(channel, value) {
  if (!(channel in volumes)) return;
  volumes[channel] = Math.min(1, Math.max(0, value));
  applyVolumes();
  try {
    localStorage.setItem(VOLUME_STORAGE_KEY, JSON.stringify(volumes));
  } catch {
    // sem persistência: o volume vale só para esta sessão
  }
}

export function getVolume(channel) {
  return volumes[channel];
}

export function isMusicOn() {
  return musicOn;
}

export function setMusicOn(on) {
  musicOn = on;
  applyVolumes();
}

window.addEventListener("keydown", (event) => {
  if (event.code !== "KeyQ" || event.repeat || !musicStarted) return;
  setMusicOn(!musicOn);
});
