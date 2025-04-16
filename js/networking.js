import { gameState, positionPlayerInCircle, startChase, endChase } from './game.js';
import { createPlayerModel, updatePlayersFromPresence } from './player.js';
import { updateUI } from './ui.js';
import { playQuackSound, playGooseSound, showTapEffect } from './effects.js';

// WebSocket connection
export const room = new WebsimSocket();

export async function initNetworking() {
    await room.initialize();
}

// Subscribe to all necessary game events
export function subscribeToGameEvents() {
    // Subscribe to presence changes
    room.subscribePresence((presence) => {
        updatePlayersFromPresence();
    });
    
    // Subscribe to room state changes
    room.subscribeRoomState((roomState) => {
        updateGameFromRoomState();
    });
    
    // Handle presence update requests (getting tapped)
    room.subscribePresenceUpdateRequests((updateRequest, fromClientId) => {
        handlePresenceUpdateRequest(updateRequest, fromClientId);
    });
    
    // Handle game events
    room.onmessage = (event) => {
        const data = event.data;
        switch (data.type) {
            case "duck":
                playQuackSound();
                showTapEffect(data.targetId);
                break;
            case "goose":
                playGooseSound();
                startChase(data.targetId, data.clientId);
                break;
            case "caught":
                endChase(data.gooseId);
                break;
        }
    };
}

function updateGameFromRoomState() {
    // Update game state
    gameState.it = room.roomState.itPlayerId;
    gameState.goose = room.roomState.goosePlayerId;
    gameState.chaseActive = room.roomState.chaseActive || false;
    
    // Position players in the circle based on their slots
    const slots = room.roomState.playerSlots || {};
    for (const clientId in slots) {
        const slotIndex = slots[clientId];
        positionPlayerInCircle(clientId, slotIndex);
    }
    
    // Update UI
    updateUI();
}

export function handlePresenceUpdateRequest(updateRequest, fromClientId) {
    if (updateRequest.type === "becomeGoose") {
        // Change our state to be the goose
        room.updatePresence({
            isGoose: true,
            isSitting: false
        });
    } else if (updateRequest.type === "caught") {
        // We (the goose) were caught
        room.updatePresence({
            isGoose: false,
            isIt: true,
            isSitting: false
        });
    }
}