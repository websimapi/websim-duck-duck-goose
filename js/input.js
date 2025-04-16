import * as THREE from 'three';
import { camera, renderer } from './three-setup.js';
import { gameState } from './game.js';
import { room } from './networking.js';

// Input state
let moveForward = false;
let moveBackward = false;
let moveLeft = false;
let moveRight = false;
let rotateLeft = false;
let rotateRight = false;

export function setupInputHandlers() {
    // Keyboard movement
    document.addEventListener('keydown', (event) => {
        switch (event.code) {
            case 'KeyW': moveForward = true; break;
            case 'KeyS': moveBackward = true; break;
            case 'KeyA': moveLeft = true; break;
            case 'KeyD': moveRight = true; break;
            case 'ArrowLeft': rotateLeft = true; break;
            case 'ArrowRight': rotateRight = true; break;
        }
    });

    document.addEventListener('keyup', (event) => {
        switch (event.code) {
            case 'KeyW': moveForward = false; break;
            case 'KeyS': moveBackward = false; break;
            case 'KeyA': moveLeft = false; break;
            case 'KeyD': moveRight = false; break;
            case 'ArrowLeft': rotateLeft = false; break;
            case 'ArrowRight': rotateRight = false; break;
        }
    });
    
    // Mouse clicking for tapping players
    renderer.domElement.addEventListener('mousedown', handleMouseDown);
    
    // Prevent context menu on right-click
    renderer.domElement.addEventListener('contextmenu', (event) => {
        event.preventDefault();
    });
}

function handleMouseDown(event) {
    // Only allow tapping if you're IT
    if (gameState.it !== room.clientId) return;
    
    // Determine if it's a right or left click
    const isRightClick = event.button === 2;
    
    // Raycast to find clicked player
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(
        (event.clientX / window.innerWidth) * 2 - 1,
        -(event.clientY / window.innerHeight) * 2 + 1
    );
    
    raycaster.setFromCamera(mouse, camera);
    
    // Get all heads of sitting players
    const tappableHeads = [];
    for (const clientId in gameState.players) {
        if (clientId !== room.clientId && gameState.players[clientId].isSitting) {
            tappableHeads.push(gameState.players[clientId].head);
        }
    }
    
    const intersects = raycaster.intersectObjects(tappableHeads);
    
    if (intersects.length > 0) {
        const targetHead = intersects[0].object;
        const targetPlayer = Object.keys(gameState.players).find(
            id => gameState.players[id].head === targetHead
        );
        
        if (targetPlayer) {
            if (isRightClick) {
                // Right click = Goose!
                room.send({
                    type: "goose",
                    targetId: targetPlayer
                });
                // Send update request to the goose
                room.requestPresenceUpdate(targetPlayer, {
                    type: "becomeGoose"
                });
                // Update room state
                room.updateRoomState({
                    goosePlayerId: targetPlayer,
                    chaseActive: true
                });
            } else {
                // Left click = Duck
                room.send({
                    type: "duck",
                    targetId: targetPlayer
                });
            }
        }
    }
}

export function isMoving() {
    return moveForward || moveBackward || moveLeft || moveRight || rotateLeft || rotateRight;
}

export function getPlayerMovement() {
    let moved = false;
    let position = {
        x: gameState.players[room.clientId]?.mesh.position.x || 0,
        y: gameState.players[room.clientId]?.mesh.position.y || 0.75,
        z: gameState.players[room.clientId]?.mesh.position.z || 0
    };
    
    let rotation = {
        y: gameState.players[room.clientId]?.mesh.rotation.y || 0
    };
    
    // Handle rotation
    if (rotateLeft) {
        rotation.y += 0.05;
        moved = true;
    }
    if (rotateRight) {
        rotation.y -= 0.05;
        moved = true;
    }
    
    // Handle movement
    const speed = 0.1;
    const direction = new THREE.Vector3();
    
    if (moveForward) {
        direction.z = -1;
    }
    if (moveBackward) {
        direction.z = 1;
    }
    if (moveLeft) {
        direction.x = -1;
    }
    if (moveRight) {
        direction.x = 1;
    }
    
    if (direction.length() > 0) {
        direction.normalize();
        moved = true;
        
        // Apply rotation to movement direction
        direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation.y);
        
        position.x += direction.x * speed;
        position.z += direction.z * speed;
        
        // Keep players within the game area
        const maxDistance = 9;
        const distanceFromCenter = Math.sqrt(position.x * position.x + position.z * position.z);
        
        if (distanceFromCenter > maxDistance) {
            const scale = maxDistance / distanceFromCenter;
            position.x *= scale;
            position.z *= scale;
        }
    }
    
    return { position, rotation, moved };
}