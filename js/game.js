import * as THREE from 'three';
import { scene, camera, renderer, controls } from './three-setup.js';
import { room, initNetworking, subscribeToGameEvents } from './networking.js';
import { createPlayerModel, updatePlayerAppearance, updatePlayersFromPresence } from './player.js';
import { updateUI } from './ui.js';
import { isMoving, getPlayerMovement } from './input.js';

// Game state
export const gameState = {
    isInitialized: false,
    players: {},
    circle: {
        radius: 5,
        positions: {}
    },
    it: null,
    goose: null,
    chaseActive: false
};

export async function initGame() {
    await initNetworking();
    console.log("Connected with client ID:", room.clientId);
    document.getElementById("status").textContent = `Connected as: ${room.peers[room.clientId].username}`;
    
    // Initialize room state if we're the first player
    if (Object.keys(room.roomState).length === 0) {
        room.updateRoomState({
            gameStarted: false,
            itPlayerId: null,
            goosePlayerId: null,
            chaseActive: false,
            playerPositions: {},
            playerSlots: {}
        });
    }
    
    // Initialize our presence
    room.updatePresence({
        position: { x: 0, y: 0, z: 0 },
        rotation: { y: 0 },
        isIt: false,
        isGoose: false,
        isSitting: true,
        slotIndex: -1 // Will be assigned when joining the circle
    });
    
    subscribeToGameEvents();
    createPlayerModel();
    joinGame();
    gameState.isInitialized = true;
}

// Join the game and get assigned to a slot in the circle
export function joinGame() {
    const slots = room.roomState.playerSlots || {};
    const availableSlots = [];
    
    // Find available slots (0 to maximum players)
    const maxPlayers = 12;
    for (let i = 0; i < maxPlayers; i++) {
        let taken = false;
        for (const clientId in slots) {
            if (slots[clientId] === i) {
                taken = true;
                break;
            }
        }
        if (!taken) {
            availableSlots.push(i);
        }
    }
    
    // Assign a slot to this player
    if (availableSlots.length > 0) {
        const mySlot = availableSlots[0];
        
        // Update room state with our slot
        const updatedSlots = { ...slots };
        updatedSlots[room.clientId] = mySlot;
        room.updateRoomState({ playerSlots: updatedSlots });
        
        // Update our presence with slot info
        room.updatePresence({ slotIndex: mySlot });
        
        // If no IT player exists and we have at least 3 players, assign someone to be IT
        if (!room.roomState.itPlayerId && Object.keys(updatedSlots).length >= 3) {
            // Select a random player to be IT
            const players = Object.keys(updatedSlots);
            const randomPlayer = players[Math.floor(Math.random() * players.length)];
            room.updateRoomState({ 
                itPlayerId: randomPlayer,
                gameStarted: true 
            });
            
            // If we are selected, update our presence
            if (randomPlayer === room.clientId) {
                room.updatePresence({ 
                    isIt: true,
                    isSitting: false
                });
            }
        }
        
        console.log(`Joined game in slot ${mySlot}`);
        positionPlayerInCircle(room.clientId, mySlot);
    } else {
        console.log("No available slots!");
    }
}

// Position a player in the circle based on their slot
export function positionPlayerInCircle(clientId, slotIndex) {
    const totalSlots = 12; // Maximum number of players
    const angle = (slotIndex / totalSlots) * Math.PI * 2;
    const x = Math.sin(angle) * gameState.circle.radius;
    const z = Math.cos(angle) * gameState.circle.radius;
    
    // Store the position in the game state
    gameState.circle.positions[clientId] = { x, z, angle };
    
    // Update the player mesh position
    if (gameState.players[clientId]) {
        gameState.players[clientId].mesh.position.set(x, 0.75, z);
        gameState.players[clientId].mesh.rotation.y = angle + Math.PI; // Face center
        gameState.players[clientId].slotIndex = slotIndex;
        
        // If this is our player, update presence
        if (clientId === room.clientId) {
            room.updatePresence({ 
                position: { x, y: 0.75, z },
                rotation: { y: angle + Math.PI }
            });
        }
    }
}

// Check for collision between IT and the GOOSE
export function checkCollision() {
    if (!gameState.chaseActive || !gameState.it || !gameState.goose) return;
    
    const itPlayer = gameState.players[gameState.it];
    const goosePlayer = gameState.players[gameState.goose];
    
    if (!itPlayer || !goosePlayer) return;
    
    const itPos = itPlayer.mesh.position;
    const goosePos = goosePlayer.mesh.position;
    
    const distance = itPos.distanceTo(goosePos);
    
    // If they're close enough, collision occurred
    if (distance < 1.2) {
        // IT caught the goose!
        room.send({
            type: "caught",
            gooseId: gameState.goose
        });
        
        if (gameState.it === room.clientId) {
            // If we're IT, we caught the goose, so we sit down in the goose's spot
            const gooseSlot = goosePlayer.slotIndex;
            room.updatePresence({
                isIt: false,
                isSitting: true,
                slotIndex: gooseSlot
            });
            
            // Request the goose to become IT
            room.requestPresenceUpdate(gameState.goose, {
                type: "caught"
            });
        }
    }
}

export function startChase(gooseId, itId) {
    // Logic for starting the chase
    console.log(`Chase started! ${gooseId} is the goose running from ${itId}`);
}

export function endChase(gooseId) {
    // Logic for ending the chase
    console.log(`Chase ended! ${gooseId} was caught`);
    room.updateRoomState({
        itPlayerId: gooseId,
        goosePlayerId: null,
        chaseActive: false
    });
}

// Animation loop
export function animate() {
    requestAnimationFrame(animate);
    
    if (gameState.isInitialized) {
        // Handle player movement
        if (isMoving()) {
            updatePlayerMovement();
        }
        
        // Check for collision between IT and Goose
        checkCollision();
        
        // Update visuals
        updatePlayersFromPresence();
    }
    
    controls.update();
    renderer.render(scene, camera);
}

function updatePlayerMovement() {
    // Update player movement if we're IT or Goose
    const clientPresence = room.presence[room.clientId] || {};
    if (!clientPresence.isSitting) {
        const { position, rotation, moved } = getPlayerMovement();
        
        // Update our presence if we moved
        if (moved) {
            room.updatePresence({
                position,
                rotation
            });
        }
    }
}