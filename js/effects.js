import * as THREE from 'three';
import { gameState } from './game.js';

export function playQuackSound() {
    const quack = new Audio("https://freesound.org/data/previews/418/418509_7909707-lq.mp3");
    quack.volume = 0.5;
    quack.play();
}

export function playGooseSound() {
    // Use the Web Speech API for TTS
    const msg = new SpeechSynthesisUtterance("Goose!");
    msg.volume = 1;
    window.speechSynthesis.speak(msg);
}

export function showTapEffect(targetId) {
    if (gameState.players[targetId]) {
        const head = gameState.players[targetId].head;
        // Simple scale animation for the tap effect
        const originalScale = { x: 1, y: 1, z: 1 };
        const expandedScale = { x: 1.3, y: 1.3, z: 1.3 };
        
        head.scale.set(expandedScale.x, expandedScale.y, expandedScale.z);
        
        setTimeout(() => {
            head.scale.set(originalScale.x, originalScale.y, originalScale.z);
        }, 200);
    }
}

