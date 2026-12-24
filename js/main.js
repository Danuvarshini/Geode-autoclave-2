import { Game } from "./game.js";

const canvas = document.getElementById("game-canvas");

const ui = {
  menuScreen: document.getElementById("menu-screen"),
  pauseScreen: document.getElementById("pause-screen"),
  hud: document.getElementById("hud"),
  level: document.getElementById("hud-level"),
  objective: document.getElementById("hud-objective"),
  chamber: document.getElementById("hud-chamber"),
  pressure: document.getElementById("hud-pressure"),
  traysList: document.getElementById("hud-trays"),
  startBtn: document.getElementById("start-btn"),
  resumeBtn: document.getElementById("resume-btn"),
};

const game = new Game(canvas, ui);
game.init();

ui.startBtn.addEventListener("click", () => game.start());
ui.resumeBtn.addEventListener("click", () => game.togglePause());
