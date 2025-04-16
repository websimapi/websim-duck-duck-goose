import { initThreeJS, scene, camera, renderer, controls } from './three-setup.js';
import { initGame, animate } from './game.js';
import { setupInputHandlers } from './input.js';

// Initialize the game components
async function init() {
    initThreeJS();
    setupInputHandlers();
    await initGame();
    animate();
    
    // Handle window resizing
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

init();