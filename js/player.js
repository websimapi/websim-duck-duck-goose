import * as THREE from 'three';
import { scene } from './three-setup.js';
import { gameState } from './game.js';
import { room } from './networking.js';
import { updateUI } from './ui.js';

// Create player meshes
export function createPlayerModel() {
    // Simple player model for now - can be replaced with actual 3D models
    const playerGeometry = new THREE.CapsuleGeometry(0.5, 1, 4, 8);
    const playerMaterial = new THREE.MeshStandardMaterial({ color: 0x2194ce });
    
    Object.keys(room.peers).forEach(clientId => {
        if (!(clientId in gameState.players)) {
            const playerMesh = new THREE.Mesh(playerGeometry, playerMaterial.clone());
            playerMesh.name = clientId;
            scene.add(playerMesh);
            
            // Add a head to tap
            const headGeometry = new THREE.SphereGeometry(0.35, 16, 16);
            const headMaterial = new THREE.MeshStandardMaterial({ color: 0xffa500 });
            const head = new THREE.Mesh(headGeometry, headMaterial);
            head.position.y = 1;
            playerMesh.add(head);
            
            gameState.players[clientId] = {
                mesh: playerMesh,
                head: head,
                username: room.peers[clientId].username,
                isIt: false,
                isGoose: false,
                isSitting: true,
                slotIndex: -1
            };
        }
    });
}

export function updatePlayersFromPresence() {
    for (const clientId in room.presence) {
        const playerPresence = room.presence[clientId];
        
        // Create player if they don't exist
        if (!gameState.players[clientId] && room.peers[clientId]) {
            createPlayerModel();
        }
        
        // Update existing player
        if (gameState.players[clientId]) {
            // Update role
            gameState.players[clientId].isIt = playerPresence.isIt || false;
            gameState.players[clientId].isGoose = playerPresence.isGoose || false;
            gameState.players[clientId].isSitting = playerPresence.isSitting !== false;
            
            // Update position if they're moving (IT or Goose)
            if (!gameState.players[clientId].isSitting && playerPresence.position) {
                gameState.players[clientId].mesh.position.x = playerPresence.position.x;
                gameState.players[clientId].mesh.position.y = playerPresence.position.y;
                gameState.players[clientId].mesh.position.z = playerPresence.position.z;
            }
            
            // Update rotation
            if (playerPresence.rotation) {
                gameState.players[clientId].mesh.rotation.y = playerPresence.rotation.y;
            }
            
            // Update appearance based on role
            updatePlayerAppearance(clientId);
        }
    }
    
    // Update UI
    updateUI();
}

export function updatePlayerAppearance(clientId) {
    const player = gameState.players[clientId];
    if (!player) return;
    
    // IT is red
    if (player.isIt) {
        player.mesh.material.color.set(0xff0000);
        player.mesh.position.y = 0.75;
    } 
    // Goose is yellow
    else if (player.isGoose) {
        player.mesh.material.color.set(0xffff00);
        player.mesh.position.y = 0.75;
    } 
    // Sitting players are blue and lower to the ground
    else {
        player.mesh.material.color.set(0x2194ce);
        player.mesh.position.y = 0.5;
    }
}