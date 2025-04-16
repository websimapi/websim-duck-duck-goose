import { gameState, castVote } from './game.js';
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
    
    // Show voting UI if consensus is active
    if (gameState.consensus.active && !gameState.consensus.votingComplete) {
        roleEl.textContent = `Vote for who should be IT (${gameState.timer.timeLeft}s remaining)`;
    }
    
    // Update player list and voting buttons
    playersEl.innerHTML = "";
    for (const clientId in gameState.players) {
        const player = gameState.players[clientId];
        const role = player.isIt ? "IT" : (player.isGoose ? "GOOSE" : "Sitting");
        
        const playerEl = document.createElement("div");
        playerEl.className = "player-entry";
        
        // Show votes count during consensus
        let votesInfo = "";
        if (gameState.consensus.active) {
            const votes = room.roomState.voting?.votes || {};
            let voteCount = 0;
            for (const voterId in votes) {
                if (votes[voterId] === clientId) {
                    voteCount++;
                }
            }
            
            // Highlight if you voted for this player
            const myVote = room.presence[room.clientId]?.vote;
            if (myVote === clientId) {
                votesInfo = ` - Your vote (${voteCount} votes)`;
                playerEl.className += " voted-for";
            } else {
                votesInfo = ` - ${voteCount} votes`;
            }
        }
        
        playerEl.textContent = `${player.username}: ${role}${votesInfo}`;
        
        // Add voting button if consensus is active and not for ourselves
        if (gameState.consensus.active && !gameState.consensus.votingComplete && clientId !== room.clientId) {
            const voteBtn = document.createElement("button");
            voteBtn.textContent = "Vote";
            voteBtn.onclick = () => castVote(clientId);
            
            // Disable if already voted for this player
            if (room.presence[room.clientId]?.vote === clientId) {
                voteBtn.disabled = true;
            }
            
            playerEl.appendChild(voteBtn);
        }
        
        playersEl.appendChild(playerEl);
    }
}