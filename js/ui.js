import { gameState } from './game.js';
import { room } from './networking.js';

export function updateUI() {
    const statusEl = document.getElementById("status");
    const roleEl = document.getElementById("role");
    const playersEl = document.getElementById("players");
    
    // Update connection status
    statusEl.textContent = `Connected as: ${room.peers[room.clientId]?.username || 'Unknown'}`;
    
    // Update role
    if (gameState.it === room.clientId) {
        roleEl.textContent = "You are IT - Tap players' heads!";
    } else if (gameState.goose === room.clientId) {
        roleEl.textContent = "You are the GOOSE - Run!";
    } else {
        roleEl.textContent = "You are sitting in the circle. Wait to be tapped.";
    }
    
    // Update player list
    playersEl.innerHTML = "";
    for (const clientId in gameState.players) {
        const player = gameState.players[clientId];
        const role = player.isIt ? "IT" : (player.isGoose ? "GOOSE" : "Sitting");
        const playerEl = document.createElement("div");
        playerEl.textContent = `${player.username}: ${role}`;
        playersEl.appendChild(playerEl);
    }
}