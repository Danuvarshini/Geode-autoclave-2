import { Game } from "./game.js";

const canvas = document.getElementById("game-canvas");

const ui = {
  menuScreen: document.getElementById("menu-screen"),
  tutorialScreen: document.getElementById("tutorial-screen"),
  pauseScreen: document.getElementById("pause-screen"),
  winScreen: document.getElementById("win-screen"),
  winEyebrow: document.getElementById("win-eyebrow"),
  gameoverScreen: document.getElementById("gameover-screen"),
  winStats: document.getElementById("win-stats"),
  gameoverStats: document.getElementById("gameover-stats"),
  hud: document.getElementById("hud"),
  level: document.getElementById("hud-level"),
  objective: document.getElementById("hud-objective"),
  chamber: document.getElementById("hud-chamber"),
  pressure: document.getElementById("hud-pressure"),
  traysList: document.getElementById("hud-trays"),
  startBtn: document.getElementById("start-btn"),
  selectLvl1Btn: document.getElementById("select-lvl1-btn"),
  selectLvl2Btn: document.getElementById("select-lvl2-btn"),
  tutorialStartBtn: document.getElementById("tutorial-start-btn"),
  resumeBtn: document.getElementById("resume-btn"),
  nextLevelBtn: document.getElementById("next-level-btn"),
  winRestartBtn: document.getElementById("win-restart-btn"),
  gameoverRestartBtn: document.getElementById("gameover-restart-btn"),
};

const game = new Game(canvas, ui);
game.init();

ui.startBtn.addEventListener("click", () => game.openTutorial());
ui.selectLvl1Btn.addEventListener("click", () => game.openTutorial());
ui.selectLvl2Btn.addEventListener("click", () => game.loadLevel(2));
ui.tutorialStartBtn.addEventListener("click", () => game.start());
ui.resumeBtn.addEventListener("click", () => game.togglePause());
ui.nextLevelBtn.addEventListener("click", () => game.loadLevel(2));
ui.winRestartBtn.addEventListener("click", () => game.restart());
ui.gameoverRestartBtn.addEventListener("click", () => game.restart());
