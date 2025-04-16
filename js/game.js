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
    chaseActive: false,
    timer: {
        active: false,
        endTime: 0,
        duration: 15, // 15 seconds for voting
        timeLeft: 0
    },
    consensus: {
        active: false,
        votes: {},
        votingComplete: false
    }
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
            playerSlots: {},
            voting: {
                active: false,
                votes: {},
                endTime: 0
            }
        });
    }
    
    // Initialize our presence
    room.updatePresence({
        position: { x: 0, y: 0, z: 0 },
        rotation: { y: 0 },
        isIt: false,
        isGoose: false,
        isSitting: true,
        slotIndex: -1, // Will be assigned when joining the circle
        vote: null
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
        
        // If no IT player exists and we have at least 3 players, start consensus vote
        if (!room.roomState.itPlayerId && Object.keys(updatedSlots).length >= 3 && !room.roomState.voting.active) {
            startConsensusVote();
        }
        
        console.log(`Joined game in slot ${mySlot}`);
        positionPlayerInCircle(room.clientId, mySlot);
    } else {
        console.log("No available slots!");
    }
}

// Start the consensus voting process
export function startConsensusVote() {
    // Only start the vote if one isn't already active
    if (room.roomState.voting && room.roomState.voting.active) return;
    
    const endTime = Date.now() + (gameState.timer.duration * 1000);
    
    // Update room state to start voting
    room.updateRoomState({
        voting: {
            active: true,
            votes: {},
            endTime: endTime
        }
    });
    
    gameState.timer.active = true;
    gameState.timer.endTime = endTime;
    gameState.consensus.active = true;
    gameState.consensus.votes = {};
    gameState.consensus.votingComplete = false;
    
    console.log("Consensus voting started!");
}

// Cast a vote for who should be IT
export function castVote(votedForId) {
    if (!gameState.consensus.active) return;
    
    // Update our presence with our vote
    room.updatePresence({
        vote: votedForId
    });
    
    // Update room state with our vote
    const votingState = room.roomState.voting || {};
    const votes = votingState.votes || {};
    votes[room.clientId] = votedForId;
    
    room.updateRoomState({
        voting: {
            ...votingState,
            votes: votes
        }
    });
    
    checkForConsensus();
}

// Check if we have a consensus on who should be IT
export function checkForConsensus() {
    if (!gameState.consensus.active) return;
    
    const votingState = room.roomState.voting || {};
    const votes = votingState.votes || {};
    const totalPlayers = Object.keys(room.peers).length;
    const votesNeeded = Math.ceil(totalPlayers / 2); // Majority
    
    // Count votes for each player
    const voteCounts = {};
    for (const clientId in votes) {
        const votedFor = votes[clientId];
        voteCounts[votedFor] = (voteCounts[votedFor] || 0) + 1;
    }
    
    // Check if any player has a majority
    for (const votedForId in voteCounts) {
        if (voteCounts[votedForId] >= votesNeeded) {
            // Consensus reached!
            endConsensusVote(votedForId);
            return;
        }
    }
    
    // Check if timer has expired (only one client should do this to avoid race conditions)
    if (room.clientId === Object.keys(room.peers)[0] && Date.now() >= votingState.endTime) {
        // Timer expired, select the player with the most votes or random if tied
        let maxVotes = 0;
        let candidates = [];
        
        for (const votedForId in voteCounts) {
            if (voteCounts[votedForId] > maxVotes) {
                maxVotes = voteCounts[votedForId];
                candidates = [votedForId];
            } else if (voteCounts[votedForId] === maxVotes) {
                candidates.push(votedForId);
            }
        }
        
        // If no votes, include all players as candidates
        if (candidates.length === 0) {
            candidates = Object.keys(room.peers);
        }
        
        // Select a random candidate from those with the most votes
        const selectedId = candidates[Math.floor(Math.random() * candidates.length)];
        endConsensusVote(selectedId);
    }
}

// End the consensus vote and assign the IT player
export function endConsensusVote(selectedId) {
    if (!gameState.consensus.active || gameState.consensus.votingComplete) return;
    
    gameState.consensus.votingComplete = true;
    gameState.consensus.active = false;
    gameState.timer.active = false;
    
    console.log(`Consensus vote complete! ${selectedId} is now IT`);
    
    // Update room state
    room.updateRoomState({
        voting: {
            active: false,
            votes: {},
            endTime: 0
        },
        itPlayerId: selectedId,
        gameStarted: true
    });
    
    // If we were selected, update our presence
    if (selectedId === room.clientId) {
        room.updatePresence({
            isIt: true,
            isSitting: false,
            vote: null
        });
    } else {
        room.updatePresence({
            vote: null
        });
    }
}

export function updateTimer() {
    if (!gameState.timer.active) return;
    
    const now = Date.now();
    const timeLeft = Math.max(0, Math.floor((gameState.timer.endTime - now) / 1000));
    
    gameState.timer.timeLeft = timeLeft;
    
    // Check for timer expiration
    if (timeLeft <= 0 && gameState.consensus.active && !gameState.consensus.votingComplete) {
        checkForConsensus();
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
    console.log(`Chase started! ${gooseId} is the goose running from ${itId}`);
}

export function endChase(gooseId) {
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
        // Update timer
        updateTimer();
        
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