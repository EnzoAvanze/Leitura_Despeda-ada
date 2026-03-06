const videoElement = document.querySelector(".input_video");
const canvasElement = document.querySelector(".output_canvas");
const canvasCtx = canvasElement.getContext("2d");
const cursor = document.getElementById("cursor");

canvasElement.width = 1280;
canvasElement.height = 720;

let lastClick = 0;
let lastX = 0;
let iceBroken = false;

/* VARIÁVEIS DE PERSONALIZAÇÃO */
let userColor = "cyan";
let userSize = 30;
let palmRadius = 80;

/* ESTADOS DO SISTEMA */
let appState = "menu"; // Pode ser: "menu", "ice", "book"
let hoverTarget = null;
let hoverTimer = 0;
const HOVER_THRESHOLD = 25; // Aprox 1 segundo

const menuBtns = Array.from(document.querySelectorAll('.menu-btn'));

const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.6,
    minTrackingConfidence: 0.6
});

hands.onResults(onResults);

function onResults(results) {
    document.querySelector(".loading").style.display = "none";

    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiHandLandmarks) {
        for (const landmarks of results.multiHandLandmarks) {
            
            // 1. DESENHAR O CÍRCULO NA PALMA DA MÃO
            let palmX = 0, palmY = 0;
            landmarks.forEach(p => {
                palmX += p.x;
                palmY += p.y;
            });
            palmX = (palmX / landmarks.length) * canvasElement.width;
            palmY = (palmY / landmarks.length) * canvasElement.height;

            canvasCtx.beginPath();
            canvasCtx.arc(palmX, palmY, palmRadius, 0, 2 * Math.PI);
            canvasCtx.strokeStyle = userColor;
            canvasCtx.lineWidth = 4;
            canvasCtx.stroke();

            // 2. CONTROLAR O CURSOR (Correção Matemática Aplicada Aqui!)
            const finger = landmarks[8];
            const rect = canvasElement.getBoundingClientRect(); // Pega a área real do vídeo na tela
            
            let cx = rect.left + (1 - finger.x) * rect.width;
            let cy = rect.top + finger.y * rect.height;

            cursor.style.left = cx + "px";
            cursor.style.top = cy + "px";
            cursor.style.width = userSize + "px";
            cursor.style.height = userSize + "px";
            cursor.style.background = `radial-gradient(circle, ${userColor}, transparent)`;
            cursor.style.boxShadow = `0 0 10px ${userColor}, 0 0 20px ${userColor}`;

            // 3. LÓGICA DO MENU INICIAL
            if (appState === "menu") {
                checkMenuHover(cx, cy, (1 - finger.x) * canvasElement.width, finger.y * canvasElement.height);
            }

            // 4. LÓGICA DO LIVRO (Swipe)
            if (appState === "book" && lastX !== 0) {
                let movement = cx - lastX;
                if (movement > 120) {
                    nextPage();
                } else if (movement < -120) {
                    prevPage();
                }
            }
            lastX = cx;

            // 5. LÓGICA DO SOCO NO GELO
            if (appState === "ice") {
                const fingerTips = [8, 12, 16, 20];
                let closed = true;

                fingerTips.forEach(tip => {
                    if (landmarks[tip].y < landmarks[tip - 2].y) {
                        closed = false;
                    }
                });

                if (closed && (Date.now() - lastClick > 900)) {
                    if (document.getElementById("iceScreen")) {
                        breakIce();
                    }
                    lastClick = Date.now();
                }
            }
        }
    }
    canvasCtx.restore();
}

/* FUNÇÃO DE COLISÃO DO MENU CORRIGIDA */
function checkMenuHover(cursorX, cursorY, canvasFingerX, canvasFingerY) {
    let hoveringAny = false;

    for (let btn of menuBtns) {
        let rect = btn.getBoundingClientRect();
        
        if (cursorX >= rect.left && cursorX <= rect.right && cursorY >= rect.top && cursorY <= rect.bottom) {
            hoveringAny = true;
            
            if (hoverTarget !== btn) {
                hoverTarget = btn;
                hoverTimer = 0;
            }
            
            hoverTimer++;
            btn.style.transform = "scale(1.1)";
            btn.style.borderColor = "white";

            // Anel de carregamento
            canvasCtx.beginPath();
            canvasCtx.arc(canvasFingerX, canvasFingerY, 40, 0, (hoverTimer / HOVER_THRESHOLD) * 2 * Math.PI);
            canvasCtx.strokeStyle = "white";
            canvasCtx.lineWidth = 6;
            canvasCtx.stroke();

            if (hoverTimer >= HOVER_THRESHOLD) {
                executeMenuAction(btn);
                hoverTimer = 0; 
            }
            break;
        } else {
            btn.style.transform = "scale(1)";
            btn.style.borderColor = "transparent";
        }
    }

    if (!hoveringAny) {
        hoverTarget = null;
        hoverTimer = 0;
    }
}

function executeMenuAction(btn) {
    if (btn.classList.contains('color-btn')) {
        userColor = btn.getAttribute('data-color');
        document.querySelectorAll('.ui-panel').forEach(p => p.style.borderColor = userColor);
    } 
    else if (btn.id === "sizeMinus") {
        userSize = Math.max(15, userSize - 10);
        palmRadius = Math.max(40, palmRadius - 15);
    } 
    else if (btn.id === "sizePlus") {
        userSize = Math.min(80, userSize + 10);
        palmRadius = Math.min(150, palmRadius + 15);
    } 
    else if (btn.id === "startBtn") {
        document.getElementById("customUI").style.opacity = "0";
        setTimeout(() => {
            document.getElementById("customUI").style.display = "none";
            document.getElementById("iceScreen").style.display = "flex";
            appState = "ice";
        }, 500);
    }
}

/* SISTEMA DE PÁGINAS DO LIVRO */
const nextBtn = document.getElementById("nextPageBtn");
const prevBtn = document.getElementById("prevPageBtn");
const pages = document.querySelectorAll(".page");
let currentPage = 0; 

pages.forEach((page, index) => {
    page.style.zIndex = pages.length - index;
});

nextBtn.addEventListener("click", nextPage);
prevBtn.addEventListener("click", prevPage);

function updatePageButtons() {
    if(appState !== "book") {
        prevBtn.style.display = "none";
        nextBtn.style.display = "none";
        return;
    }
    prevBtn.style.display = (currentPage === 0) ? "none" : "flex";
    nextBtn.style.display = (currentPage === pages.length) ? "none" : "flex";
}

function nextPage() {
    if (appState !== "book" || currentPage >= pages.length) return;
    pages[currentPage].classList.add("flipped");
    pages[currentPage].style.zIndex = currentPage + 1; 
    currentPage++;
    updatePageButtons();
}

function prevPage() {
    if (appState !== "book" || currentPage <= 0) return;
    currentPage--; 
    pages[currentPage].classList.remove("flipped");
    pages[currentPage].style.zIndex = pages.length - currentPage;
    updatePageButtons();
}
updatePageButtons();

/* SISTEMA DO GELO */
let clicks = 0;
const maxClicks = 5;
const ice = document.getElementById("iceScreen");
const text = document.getElementById("iceText");
const crackCanvas = document.getElementById("crackCanvas");
const crackCtx = crackCanvas.getContext("2d");

if(crackCanvas) {
    crackCanvas.width = window.innerWidth;
    crackCanvas.height = window.innerHeight;
}

function drawCrack() {
    const cx = crackCanvas.width / 2;
    const cy = crackCanvas.height / 2;
    crackCtx.strokeStyle = "rgba(255,255,255,0.95)";
    crackCtx.lineWidth = 8;
    crackCtx.shadowColor = "white";
    crackCtx.shadowBlur = 10;
    const patterns = [
        [[0,0],[150,-50],[300,-80],[500,-30],[700,-100]],
        [[0,0],[-150,70],[-320,140],[-520,200],[-720,260]],
        [[0,0],[100,150],[180,320],[260,520],[340,720]],
        [[0,0],[-100,-150],[-180,-320],[-260,-520],[-340,-720]],
        [[0,0],[200,40],[360,160],[560,240],[760,320]],
        [[0,0],[-200,-40],[-360,-160],[-560,-240],[-760,-320]]
    ];
    const pattern = patterns[clicks % patterns.length];
    crackCtx.beginPath();
    pattern.forEach((p, i) => {
        const x = cx + p[0];
        const y = cy + p[1];
        if (i === 0) crackCtx.moveTo(x, y);
        else crackCtx.lineTo(x, y);
    });
    crackCtx.stroke();
}

function breakIce() {
    document.body.classList.add("shake");
    setTimeout(() => document.body.classList.remove("shake"), 350);
    clicks++;
    drawCrack();
    ice.style.background = `linear-gradient(rgba(200,230,255,${0.7 - clicks * 0.08}), rgba(150,200,255,${0.8 - clicks * 0.08}))`;
    text.innerText = `Quebrando o gelo... (${clicks}/${maxClicks})`;

    if (clicks >= maxClicks) {
        iceBroken = true;
        ice.style.transition = "opacity 1s";
        ice.style.opacity = "0";
        setTimeout(() => {
            ice.remove();
            appState = "book"; // Libera o livro
            document.getElementById("book").style.display = "block"; // Revela o livro apenas agora
            updatePageButtons();
        }, 1000);
    }
}
if(ice) ice.addEventListener("click", breakIce);

/* INICIALIZAR CÂMERA DO MEDIAPIPE */
const camera = new Camera(videoElement, {
    onFrame: async () => {
        await hands.send({ image: videoElement });
    },
    width: 1280,
    height: 720
});
camera.start();