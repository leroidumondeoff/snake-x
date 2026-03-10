import { useState, useEffect, useCallback, useRef } from "react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const GRID = 20;
const CELL = 24;
const INITIAL_SPEED = 150;
const ADMIN_USER = "LeRoiDuMonde";
const ADMIN_PASS = "LeRoi48";

const DIRECTIONS = { UP: [0,-1], DOWN: [0,1], LEFT: [-1,0], RIGHT: [1,0] };
const KEY_MAP = {
  ArrowUp:"UP", ArrowDown:"DOWN", ArrowLeft:"LEFT", ArrowRight:"RIGHT",
  w:"UP", s:"DOWN", a:"LEFT", d:"RIGHT",
  z:"UP",q:"LEFT"
};

const APPLE_TYPES = [
  { id:"normal",  emoji:"🍎", pts:1,  color:"#ff3b3b", prob:0.65, label:"Normal"   },
  { id:"golden",  emoji:"🍏", pts:3,  color:"#ffd700", prob:0.20, label:"Golden"   },
  { id:"diamond", emoji:"💎", pts:5,  color:"#00d4ff", prob:0.10, label:"Diamond"  },
  { id:"skull",   emoji:"💀", pts:-2, color:"#ff6b00", prob:0.05, label:"Skull -2" },
];

function getStorage(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function setStorage(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function randomAppleType(config) {
  const types = APPLE_TYPES.map(a => ({
    ...a,
    active: config[a.id] !== false,
    pts: config[`${a.id}_pts`] ?? a.pts
  })).filter(a => a.active);
  if (!types.length) return { ...APPLE_TYPES[0], active:true };
  const total = types.reduce((s,t) => s + t.prob, 0);
  let r = Math.random() * total;
  for (const t of types) { r -= t.prob; if (r <= 0) return t; }
  return types[0];
}

function randomPos(snake, apples) {
  const occupied = new Set([...snake, ...apples].map(([x,y]) => `${x},${y}`));
  let pos;
  do { pos = [Math.floor(Math.random()*GRID), Math.floor(Math.random()*GRID)]; }
  while (occupied.has(`${pos[0]},${pos[1]}`));
  return pos;
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const S = {
  app: {
    minHeight:"100vh", background:"#080b14",
    fontFamily:"'Orbitron', 'Courier New', monospace",
    color:"#e0f0ff", display:"flex", flexDirection:"column", alignItems:"center",
    overflowX:"hidden", padding:"0 0 40px"
  },
  header: {
    width:"100%", padding:"18px 32px", display:"flex", justifyContent:"space-between",
    alignItems:"center", borderBottom:"1px solid #1a2a4a",
    background:"linear-gradient(90deg,#0a0f1e 0%,#0d1b35 100%)",
    boxShadow:"0 2px 24px #00d4ff22"
  },
  logo: {
    fontSize:"clamp(1.2rem,3vw,1.8rem)", fontWeight:900, letterSpacing:4,
    background:"linear-gradient(90deg,#00d4ff,#7b2fff,#ff3b9a)",
    WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent"
  },
  nav: { display:"flex", gap:12 },
  btn: (active, color="#00d4ff") => ({
    padding:"8px 18px", borderRadius:6, border:`1px solid ${active?color:"#1e3a5f"}`,
    background: active ? `${color}22` : "transparent",
    color: active ? color : "#4a7a9b", cursor:"pointer",
    fontSize:"0.75rem", letterSpacing:2, transition:"all 0.2s",
    fontFamily:"inherit"
  }),
  section: {
    width:"100%", maxWidth:1100, padding:"0 16px"
  },
  // Game
  gameWrap: {
    display:"flex", gap:24, flexWrap:"wrap", justifyContent:"center",
    alignItems:"flex-start", marginTop:24
  },
  gameSide: {
    display:"flex", flexDirection:"column", gap:16, minWidth:180
  },
  board: {
    position:"relative",
    width: GRID*CELL, height: GRID*CELL,
    background:"#060a12",
    border:"2px solid #0d2a4a",
    boxShadow:"0 0 40px #00d4ff18, inset 0 0 60px #00050f",
    borderRadius:8, overflow:"hidden", flexShrink:0,
    imageRendering:"pixelated"
  },
  scoreBox: {
    background:"#0a1628", border:"1px solid #1a3a6a", borderRadius:8,
    padding:"12px 18px"
  },
  label: { fontSize:"0.6rem", letterSpacing:3, color:"#3a6a8a", marginBottom:4 },
  bigNum: { fontSize:"2rem", fontWeight:900, color:"#00d4ff", lineHeight:1 },
  // Leaderboard
  lbRow: (i, isMe) => ({
    display:"flex", alignItems:"center", gap:12, padding:"10px 14px",
    borderRadius:6, marginBottom:6,
    background: isMe ? "#00d4ff11" : i<3 ? "#ffffff05" : "transparent",
    border: isMe ? "1px solid #00d4ff44" : "1px solid #0d1f35",
    transition:"all 0.2s"
  }),
  rank: (i) => ({
    width:28, height:28, borderRadius:"50%", display:"flex", alignItems:"center",
    justifyContent:"center", fontSize:"0.75rem", fontWeight:900, flexShrink:0,
    background: i===0?"linear-gradient(135deg,#ffd700,#ff8c00)":
                i===1?"linear-gradient(135deg,#c0c0c0,#808080)":
                i===2?"linear-gradient(135deg,#cd7f32,#8b4513)":"#0d1f35",
    color: i<3?"#000":"#4a7a9b"
  }),
  // Admin
  adminCard: {
    background:"#0a1628", border:"1px solid #1a3a6a", borderRadius:10,
    padding:"20px", marginBottom:16
  },
  adminTitle: {
    fontSize:"0.7rem", letterSpacing:3, color:"#00d4ff", marginBottom:14,
    borderBottom:"1px solid #1a3a6a", paddingBottom:8
  },
  input: {
    background:"#060e1c", border:"1px solid #1a3a6a", borderRadius:6,
    color:"#e0f0ff", padding:"8px 12px", fontSize:"0.85rem",
    fontFamily:"inherit", outline:"none", width:"100%", boxSizing:"border-box"
  },
  dangerBtn: {
    padding:"8px 16px", borderRadius:6, border:"1px solid #ff3b3b44",
    background:"#ff3b3b11", color:"#ff3b3b", cursor:"pointer",
    fontSize:"0.72rem", letterSpacing:1, fontFamily:"inherit", transition:"all 0.2s"
  },
  successBtn: {
    padding:"8px 16px", borderRadius:6, border:"1px solid #00ff8844",
    background:"#00ff8811", color:"#00ff88", cursor:"pointer",
    fontSize:"0.72rem", letterSpacing:1, fontFamily:"inherit", transition:"all 0.2s"
  },
  grid2: { display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 },
  grid3: { display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10 },
  tag: (color) => ({
    display:"inline-block", padding:"2px 8px", borderRadius:4,
    background:`${color}22`, color, fontSize:"0.7rem", letterSpacing:1
  }),
  overlay: {
    position:"absolute", inset:0, display:"flex", flexDirection:"column",
    alignItems:"center", justifyContent:"center", zIndex:10,
    background:"#080b14ee", backdropFilter:"blur(4px)"
  }
};

// ─── SNAKE CELL RENDERER ──────────────────────────────────────────────────────
function BoardCanvas({ snake, apples, appleTypes, gameOver, paused }) {
  const canvasRef = useRef();

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    const W = GRID * CELL, H = GRID * CELL;
    ctx.clearRect(0,0,W,H);

    // Grid
    ctx.strokeStyle = "#0d1f2f";
    ctx.lineWidth = 0.5;
    for (let x=0;x<GRID;x++) { ctx.beginPath();ctx.moveTo(x*CELL,0);ctx.lineTo(x*CELL,H);ctx.stroke(); }
    for (let y=0;y<GRID;y++) { ctx.beginPath();ctx.moveTo(0,y*CELL);ctx.lineTo(W,y*CELL);ctx.stroke(); }

    // Apples
    apples.forEach(([ax,ay,type]) => {
      const at = appleTypes.find(t=>t.id===type) || appleTypes[0];
      ctx.font = `${CELL-4}px serif`;
      ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText(at.emoji, ax*CELL+CELL/2, ay*CELL+CELL/2);
    });

    // Snake body
    snake.forEach(([x,y],i) => {
      const isHead = i===0;
      const ratio = 1 - (i/snake.length)*0.5;
      if (isHead) {
        const grad = ctx.createLinearGradient(x*CELL,y*CELL,(x+1)*CELL,(y+1)*CELL);
        grad.addColorStop(0,"#00d4ff");
        grad.addColorStop(1,"#7b2fff");
        ctx.fillStyle = grad;
        ctx.shadowColor = "#00d4ff";
        ctx.shadowBlur = 14;
      } else {
        ctx.fillStyle = `rgba(${Math.round(0+ratio*40)},${Math.round(100+ratio*112)},${Math.round(180+ratio*75)},${0.4+ratio*0.6})`;
        ctx.shadowBlur = 0;
      }
      const pad = isHead ? 1 : 2;
      ctx.beginPath();
      ctx.roundRect(x*CELL+pad, y*CELL+pad, CELL-pad*2, CELL-pad*2, isHead?4:3);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Eyes on head
      if (isHead) {
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(x*CELL+7, y*CELL+7, 2.5, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x*CELL+CELL-7, y*CELL+7, 2.5, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = "#000";
        ctx.beginPath(); ctx.arc(x*CELL+7.5, y*CELL+7.5, 1.5, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x*CELL+CELL-6.5, y*CELL+7.5, 1.5, 0, Math.PI*2); ctx.fill();
      }
    });
  }, [snake, apples, appleTypes]);

  return (
    <canvas
      ref={canvasRef}
      width={GRID*CELL}
      height={GRID*CELL}
      style={{display:"block"}}
    />
  );
}

// ─── MAIN APP ────────────────────────────────────────────────────────────────
export default function App() {
  const [page, setPage] = useState("game"); // game | leaderboard | admin
  const [adminLoggedIn, setAdminLoggedIn] = useState(false);

  // Leaderboard persisted
  const [leaderboard, setLeaderboard] = useState(() => getStorage("snake_lb", []));
  const saveLeaderboard = (lb) => { setLeaderboard(lb); setStorage("snake_lb", lb); };

  // Apple config persisted
  const [appleConfig, setAppleConfig] = useState(() => getStorage("snake_apples", {
    normal:true, golden:true, diamond:true, skull:true,
    normal_pts:1, golden_pts:3, diamond_pts:5, skull_pts:-2,
    max_apples:3
  }));
  const saveAppleConfig = (cfg) => { setAppleConfig(cfg); setStorage("snake_apples", cfg); };

  // Game speed persisted
  const [gameSpeed, setGameSpeed] = useState(() => getStorage("snake_speed", INITIAL_SPEED));

  const addScore = useCallback((name, score) => {
    setLeaderboard(prev => {
      const existing = prev.findIndex(e => e.name === name);
      let next = [...prev];
      if (existing >= 0) {
        if (score > next[existing].score) next[existing] = { ...next[existing], score, date: Date.now() };
      } else {
        next.push({ name, score, date: Date.now() });
      }
      next.sort((a,b) => b.score - a.score);
      setStorage("snake_lb", next);
      return next;
    });
  }, []);

  return (
    <div style={S.app}>
      {/* Google Font */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&display=swap');
        * { box-sizing:border-box; margin:0; padding:0; }
        ::-webkit-scrollbar { width:6px; background:#060a12; }
        ::-webkit-scrollbar-thumb { background:#1a3a6a; border-radius:3px; }
        body { background:#080b14; }
        canvas { display:block; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes slideIn { from{transform:translateY(-10px);opacity:0} to{transform:translateY(0);opacity:1} }
        @keyframes glow { 0%,100%{box-shadow:0 0 10px #00d4ff44} 50%{box-shadow:0 0 30px #00d4ffaa} }
        .lb-row:hover { background:#00d4ff08 !important; transform:translateX(4px); }
        .nav-btn:hover { border-color:#00d4ff !important; color:#00d4ff !important; }
        .action-btn:hover { filter:brightness(1.3); }
      `}</style>

      {/* Header */}
      <header style={S.header}>
        <div style={S.logo}>🐍 SNAKE<span style={{color:"#7b2fff"}}>X</span></div>
        <nav style={S.nav}>
          {[["game","🎮 JEU"],["leaderboard","🏆 CLASSEMENT"],["admin","⚙️ ADMIN"]].map(([p,l]) => (
            <button key={p} className="nav-btn" style={S.btn(page===p)} onClick={() => setPage(p)}>{l}</button>
          ))}
        </nav>
      </header>

      <div style={S.section}>
        {page === "game" && (
          <GamePage appleConfig={appleConfig} gameSpeed={gameSpeed} onScore={addScore} leaderboard={leaderboard} />
        )}
        {page === "leaderboard" && (
          <LeaderboardPage leaderboard={leaderboard} />
        )}
        {page === "admin" && (
          <AdminPage
            loggedIn={adminLoggedIn}
            onLogin={() => setAdminLoggedIn(true)}
            onLogout={() => setAdminLoggedIn(false)}
            leaderboard={leaderboard}
            onSaveLeaderboard={saveLeaderboard}
            appleConfig={appleConfig}
            onSaveAppleConfig={saveAppleConfig}
            gameSpeed={gameSpeed}
            onSaveSpeed={(s) => { setGameSpeed(s); setStorage("snake_speed", s); }}
          />
        )}
      </div>
    </div>
  );
}

// ─── GAME PAGE ────────────────────────────────────────────────────────────────
function GamePage({ appleConfig, gameSpeed, onScore, leaderboard }) {
  const [playerName, setPlayerName] = useState(() => getStorage("snake_name","") || "");
  const [nameSet, setNameSet] = useState(() => !!getStorage("snake_name",""));
  const [gameState, setGameState] = useState("idle"); // idle | playing | paused | over
  const [snake, setSnake] = useState([[10,10],[9,10],[8,10]]);
  const [dir, setDir] = useState([1,0]);
  const [nextDir, setNextDir] = useState([1,0]);
  const [apples, setApples] = useState([]);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [scorePopups, setScorePopups] = useState([]);
  const [flash, setFlash] = useState(null); // color for board flash
  const tickRef = useRef();
  const snakeRef = useRef(snake);
  const dirRef = useRef([1,0]);
  const nextDirRef = useRef([1,0]);
  const applesRef = useRef([]);
  const scoreRef = useRef(0);
  const gameStateRef = useRef("idle");

  // Compute apple types with config
  const appleTypes = APPLE_TYPES.map(a => ({
    ...a,
    active: appleConfig[a.id] !== false,
    pts: appleConfig[`${a.id}_pts`] ?? a.pts
  }));
  const maxApples = appleConfig.max_apples ?? 3;

  // Sync refs
  useEffect(() => { snakeRef.current = snake; }, [snake]);
  useEffect(() => { applesRef.current = apples; }, [apples]);
  useEffect(() => { scoreRef.current = score; }, [score]);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);

  // Init apples
  const spawnApples = useCallback((currentSnake, currentApples) => {
    const arr = [...currentApples];
    while (arr.length < maxApples) {
      const type = randomAppleType(appleConfig);
      const pos = randomPos(currentSnake, arr);
      arr.push([...pos, type.id]);
    }
    return arr;
  }, [appleConfig, maxApples]);

  const startGame = useCallback(() => {
    const initSnake = [[10,10],[9,10],[8,10]];
    const initApples = spawnApples(initSnake, []);
    setSnake(initSnake); snakeRef.current = initSnake;
    setDir([1,0]); dirRef.current = [1,0];
    setNextDir([1,0]); nextDirRef.current = [1,0];
    setApples(initApples); applesRef.current = initApples;
    setScore(0); scoreRef.current = 0;
    setScorePopups([]);
    setGameState("playing"); gameStateRef.current = "playing";
  }, [spawnApples]);

  // Tick
  useEffect(() => {
    if (gameState !== "playing") { clearInterval(tickRef.current); return; }
    tickRef.current = setInterval(() => {
      const s = snakeRef.current;
      const d = nextDirRef.current;
      dirRef.current = d;
      const head = [s[0][0]+d[0], s[0][1]+d[1]];

      // Wall collision
      if (head[0]<0||head[0]>=GRID||head[1]<0||head[1]>=GRID) {
        clearInterval(tickRef.current);
        const finalScore = scoreRef.current;
        setGameState("over"); gameStateRef.current = "over";
        if (playerName) onScore(playerName, finalScore);
        setHighScore(p => Math.max(p, finalScore));
        return;
      }
      // Self collision
      if (s.some(([x,y]) => x===head[0]&&y===head[1])) {
        clearInterval(tickRef.current);
        const finalScore = scoreRef.current;
        setGameState("over"); gameStateRef.current = "over";
        if (playerName) onScore(playerName, finalScore);
        setHighScore(p => Math.max(p, finalScore));
        return;
      }

      const currentApples = applesRef.current;
      const hitIdx = currentApples.findIndex(([ax,ay]) => ax===head[0]&&ay===head[1]);
      let newSnake, newApples = [...currentApples];

      if (hitIdx >= 0) {
        const [,, typeId] = currentApples[hitIdx];
        const atype = appleTypes.find(t=>t.id===typeId) || appleTypes[0];
        const pts = atype.pts;
        newSnake = [head, ...s];
        newApples.splice(hitIdx, 1);
        newApples = spawnApples(newSnake, newApples);
        const newScore = Math.max(0, scoreRef.current + pts);
        setScore(newScore); scoreRef.current = newScore;
        setFlash(atype.color);
        setTimeout(() => setFlash(null), 120);
        setScorePopups(p => [...p, { id:Date.now(), pts, x:head[0], y:head[1] }]);
        setTimeout(() => setScorePopups(p => p.filter(sp => sp.id !== Date.now()-300)), 800);
      } else {
        newSnake = [head, ...s.slice(0,-1)];
      }

      setSnake(newSnake); snakeRef.current = newSnake;
      setApples(newApples); applesRef.current = newApples;
    }, gameSpeed);

    return () => clearInterval(tickRef.current);
  }, [gameState, gameSpeed, appleTypes, spawnApples, playerName, onScore]);

  // Keyboard
  useEffect(() => {
    const onKey = (e) => {
      const mapped = KEY_MAP[e.key];
      if (mapped) {
        e.preventDefault();
        if (gameStateRef.current === "playing") {
          const cur = dirRef.current;
          const nd = DIRECTIONS[mapped];
          if (cur[0]+nd[0]!==0 || cur[1]+nd[1]!==0) {
            nextDirRef.current = nd;
            setNextDir(nd);
          }
        }
        if (e.key === " " || e.key === "Escape") {
          if (gameStateRef.current === "playing") { setGameState("paused"); gameStateRef.current = "paused"; }
          else if (gameStateRef.current === "paused") { setGameState("playing"); gameStateRef.current = "playing"; }
        }
      }
      if (e.key === " ") {
        e.preventDefault();
        if (gameStateRef.current === "playing") { setGameState("paused"); gameStateRef.current = "paused"; }
        else if (gameStateRef.current === "paused") { setGameState("playing"); gameStateRef.current = "playing"; }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const playerRank = playerName ? leaderboard.findIndex(e=>e.name===playerName)+1 : 0;

  if (!nameSet) {
    return (
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:"70vh",gap:20}}>
        <div style={{fontSize:"3rem",marginBottom:8}}>🐍</div>
        <div style={{fontSize:"1.4rem",fontWeight:900,letterSpacing:4,color:"#00d4ff"}}>ENTREZ VOTRE PSEUDO</div>
        <input
          style={{...S.input, width:260, textAlign:"center", fontSize:"1.1rem", letterSpacing:3}}
          placeholder="VOTRE NOM..."
          value={playerName}
          onChange={e=>setPlayerName(e.target.value.toUpperCase())}
          maxLength={16}
          onKeyDown={e=>{ if(e.key==="Enter"&&playerName.trim()){setStorage("snake_name",playerName.trim());setNameSet(true);}}}
        />
        <button
          style={{...S.btn(true,"#00d4ff"), fontSize:"0.9rem", padding:"12px 36px", letterSpacing:3}}
          onClick={()=>{ if(playerName.trim()){setStorage("snake_name",playerName.trim());setNameSet(true);}}}
        >JOUER →</button>
      </div>
    );
  }

  const boardSize = GRID * CELL;

  return (
    <div style={{paddingTop:24}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,flexWrap:"wrap",gap:12}}>
        <div>
          <span style={{color:"#3a6a8a",fontSize:"0.7rem",letterSpacing:3}}>JOUEUR: </span>
          <span style={{color:"#00d4ff",fontWeight:900,letterSpacing:2}}>{playerName}</span>
          {playerRank>0 && <span style={{color:"#ffd700",fontSize:"0.75rem",marginLeft:10}}>#{playerRank} au classement</span>}
        </div>
        <div style={{display:"flex",gap:8}}>
          <button style={S.btn(false)} onClick={()=>{setStorage("snake_name","");setNameSet(false);}}>← CHANGER</button>
          {gameState==="playing"&&<button style={S.btn(true,"#ffd700")} onClick={()=>setGameState("paused")}>⏸ PAUSE</button>}
          {gameState==="paused"&&<button style={S.btn(true,"#00ff88")} onClick={()=>setGameState("playing")}>▶ REPRENDRE</button>}
        </div>
      </div>

      <div style={S.gameWrap}>
        {/* Left panel */}
        <div style={S.gameSide}>
          <div style={S.scoreBox}>
            <div style={S.label}>SCORE</div>
            <div style={S.bigNum}>{score}</div>
          </div>
          <div style={S.scoreBox}>
            <div style={S.label}>RECORD</div>
            <div style={{...S.bigNum, color:"#ffd700"}}>{Math.max(highScore, score)}</div>
          </div>
          <div style={S.scoreBox}>
            <div style={S.label}>LONGUEUR</div>
            <div style={{...S.bigNum, color:"#7b2fff"}}>{snake.length}</div>
          </div>
          <div style={{...S.scoreBox, marginTop:4}}>
            <div style={S.label}>LÉGENDE</div>
            {appleTypes.filter(a=>a.active).map(a=>(
              <div key={a.id} style={{display:"flex",alignItems:"center",gap:8,padding:"4px 0",borderBottom:"1px solid #0d1f35"}}>
                <span style={{fontSize:"1.1rem"}}>{a.emoji}</span>
                <span style={{fontSize:"0.7rem",color:"#4a7a9b",flex:1}}>{a.label}</span>
                <span style={{...S.tag(a.pts>0?"#00ff88":"#ff3b3b")}}>{a.pts>0?"+":""}{a.pts}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Board */}
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:16}}>
          <div style={{
            ...S.board,
            boxShadow: flash ? `0 0 60px ${flash}88, inset 0 0 40px ${flash}22` : S.board.boxShadow
          }}>
            <BoardCanvas snake={snake} apples={apples} appleTypes={appleTypes} gameOver={gameState==="over"} paused={gameState==="paused"} />

            {/* Score popups */}
            {scorePopups.map(p => (
              <div key={p.id} style={{
                position:"absolute", left:p.x*CELL, top:p.y*CELL,
                color: p.pts>0?"#00ff88":"#ff3b3b",
                fontWeight:900, fontSize:"1rem", letterSpacing:2,
                animation:"slideIn 0.8s forwards",pointerEvents:"none",
                textShadow:`0 0 10px ${p.pts>0?"#00ff88":"#ff3b3b"}`
              }}>{p.pts>0?"+":""}{p.pts}</div>
            ))}

            {/* Overlays */}
            {gameState==="idle" && (
              <div style={S.overlay}>
                <div style={{fontSize:"3rem",marginBottom:16,animation:"pulse 2s infinite"}}>🐍</div>
                <div style={{fontSize:"1.5rem",fontWeight:900,letterSpacing:4,color:"#00d4ff",marginBottom:8}}>SNAKE X</div>
                <div style={{color:"#4a7a9b",fontSize:"0.75rem",letterSpacing:2,marginBottom:24}}>FLÈCHES OU WASD POUR JOUER</div>
                <button style={{...S.btn(true,"#00d4ff"),fontSize:"1rem",padding:"14px 40px",letterSpacing:4}} onClick={startGame}>▶ JOUER</button>
              </div>
            )}
            {gameState==="paused" && (
              <div style={S.overlay}>
                <div style={{fontSize:"2rem",marginBottom:12}}>⏸</div>
                <div style={{fontSize:"1.2rem",fontWeight:900,letterSpacing:4,color:"#ffd700",marginBottom:20}}>PAUSE</div>
                <button style={{...S.btn(true,"#00d4ff"),padding:"12px 32px",letterSpacing:3}} onClick={()=>setGameState("playing")}>▶ REPRENDRE</button>
              </div>
            )}
            {gameState==="over" && (
              <div style={S.overlay}>
                <div style={{fontSize:"2.5rem",marginBottom:8}}>💀</div>
                <div style={{fontSize:"1.3rem",fontWeight:900,letterSpacing:4,color:"#ff3b3b",marginBottom:6}}>GAME OVER</div>
                <div style={{fontSize:"2rem",fontWeight:900,color:"#00d4ff",marginBottom:4}}>{score} pts</div>
                {score >= highScore && score > 0 && <div style={{color:"#ffd700",fontSize:"0.8rem",letterSpacing:2,marginBottom:12}}>🏆 NOUVEAU RECORD !</div>}
                <div style={{display:"flex",gap:12,marginTop:8}}>
                  <button style={{...S.btn(true,"#00d4ff"),padding:"10px 24px",letterSpacing:2}} onClick={startGame}>↺ REJOUER</button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile controls */}
          <MobileControls onDir={(d) => {
            if (gameStateRef.current !== "playing") return;
            const cur = dirRef.current;
            const nd = DIRECTIONS[d];
            if (cur[0]+nd[0]!==0 || cur[1]+nd[1]!==0) {
              nextDirRef.current = nd;
              setNextDir(nd);
            }
          }} onStart={() => {
            if (gameStateRef.current === "idle" || gameStateRef.current === "over") startGame();
            else if (gameStateRef.current === "paused") setGameState("playing");
            else if (gameStateRef.current === "playing") setGameState("paused");
          }} gameState={gameState} />
        </div>

        {/* Right: mini leaderboard */}
        <div style={{...S.gameSide, minWidth:200, maxWidth:240}}>
          <div style={{...S.scoreBox, flex:1}}>
            <div style={S.label}>TOP 10</div>
            {leaderboard.slice(0,10).map((e,i) => (
              <div key={e.name} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0",borderBottom:"1px solid #0d1f35"}}>
                <span style={{...S.rank(i), width:20,height:20,fontSize:"0.6rem"}}>{i+1}</span>
                <span style={{flex:1,fontSize:"0.75rem",color:e.name===playerName?"#00d4ff":"#7a9ab5",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.name}</span>
                <span style={{color:"#ffd700",fontSize:"0.8rem",fontWeight:700}}>{e.score}</span>
              </div>
            ))}
            {leaderboard.length===0 && <div style={{color:"#2a4a6a",fontSize:"0.75rem",padding:"8px 0"}}>Aucun score</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MOBILE CONTROLS ──────────────────────────────────────────────────────────
function MobileControls({ onDir, onStart, gameState }) {
  const btnStyle = {
    width:56, height:56, borderRadius:12,
    border:"1px solid #1a3a6a", background:"#0a1628",
    color:"#00d4ff", fontSize:"1.4rem", cursor:"pointer",
    display:"flex",alignItems:"center",justifyContent:"center",
    userSelect:"none", WebkitUserSelect:"none", touchAction:"manipulation",
    transition:"all 0.1s", fontFamily:"inherit"
  };
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:6}}>
      <div style={{fontSize:"0.6rem",letterSpacing:3,color:"#2a4a6a",marginBottom:2}}>CONTRÔLES MOBILE</div>
      <button style={btnStyle} onTouchStart={e=>{e.preventDefault();onDir("UP");}} onClick={()=>onDir("UP")}>↑</button>
      <div style={{display:"flex",gap:6}}>
        <button style={btnStyle} onTouchStart={e=>{e.preventDefault();onDir("LEFT");}} onClick={()=>onDir("LEFT")}>←</button>
        <button
          style={{...btnStyle, background: gameState==="playing"?"#ffd70022":"#00d4ff22", borderColor:gameState==="playing"?"#ffd700":"#00d4ff",color:gameState==="playing"?"#ffd700":"#00d4ff",fontSize:"0.9rem"}}
          onTouchStart={e=>{e.preventDefault();onStart();}}
          onClick={onStart}
        >{gameState==="playing"?"⏸":gameState==="paused"?"▶":"▶"}</button>
        <button style={btnStyle} onTouchStart={e=>{e.preventDefault();onDir("RIGHT");}} onClick={()=>onDir("RIGHT")}>→</button>
      </div>
      <button style={btnStyle} onTouchStart={e=>{e.preventDefault();onDir("DOWN");}} onClick={()=>onDir("DOWN")}>↓</button>
    </div>
  );
}

// ─── LEADERBOARD PAGE ─────────────────────────────────────────────────────────
function LeaderboardPage({ leaderboard }) {
  const medals = ["🥇","🥈","🥉"];
  return (
    <div style={{paddingTop:32, maxWidth:700, margin:"0 auto"}}>
      <div style={{textAlign:"center",marginBottom:32}}>
        <div style={{fontSize:"2.5rem",marginBottom:8}}>🏆</div>
        <div style={{fontSize:"1.6rem",fontWeight:900,letterSpacing:6,background:"linear-gradient(90deg,#ffd700,#ff8c00)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>CLASSEMENT MONDIAL</div>
        <div style={{color:"#2a4a6a",fontSize:"0.75rem",letterSpacing:3,marginTop:4}}>{leaderboard.length} JOUEURS ENREGISTRÉS</div>
      </div>

      {leaderboard.length === 0 ? (
        <div style={{textAlign:"center",color:"#2a4a6a",padding:60,border:"1px dashed #1a3a6a",borderRadius:12}}>
          <div style={{fontSize:"2rem",marginBottom:8}}>👻</div>
          <div style={{letterSpacing:3}}>AUCUN SCORE ENCORE</div>
          <div style={{fontSize:"0.75rem",marginTop:8}}>Jouez pour apparaître ici !</div>
        </div>
      ) : (
        <div>
          {/* Top 3 podium */}
          {leaderboard.length >= 1 && (
            <div style={{display:"flex",justifyContent:"center",gap:16,marginBottom:32,flexWrap:"wrap"}}>
              {leaderboard.slice(0,3).map((e,i) => (
                <div key={e.name} style={{
                  background:i===0?"linear-gradient(135deg,#3a2a00,#1a1400)":i===1?"linear-gradient(135deg,#2a2a2a,#111)":"linear-gradient(135deg,#2a1800,#110a00)",
                  border:`1px solid ${i===0?"#ffd700":i===1?"#c0c0c0":"#cd7f32"}`,
                  borderRadius:12, padding:"20px 28px", textAlign:"center",
                  minWidth:160, flex:1, maxWidth:200,
                  boxShadow:`0 0 24px ${i===0?"#ffd70033":i===1?"#c0c0c033":"#cd7f3233"}`
                }}>
                  <div style={{fontSize:"2rem"}}>{medals[i]}</div>
                  <div style={{fontWeight:900,letterSpacing:2,marginTop:6,color:i===0?"#ffd700":i===1?"#c0c0c0":"#cd7f32"}}>{e.name}</div>
                  <div style={{fontSize:"1.8rem",fontWeight:900,color:"#e0f0ff",marginTop:4}}>{e.score}</div>
                  <div style={{fontSize:"0.65rem",color:"#3a5a7a",marginTop:4}}>{new Date(e.date).toLocaleDateString("fr-FR")}</div>
                </div>
              ))}
            </div>
          )}

          {/* Full list */}
          {leaderboard.map((e,i) => (
            <div key={e.name} className="lb-row" style={{...S.lbRow(i,false),transition:"all 0.2s",cursor:"default"}}>
              <div style={S.rank(i)}>{i<3?medals[i]:i+1}</div>
              <div style={{flex:1}}>
                <div style={{fontWeight:700,letterSpacing:2,fontSize:"0.9rem"}}>{e.name}</div>
                <div style={{fontSize:"0.65rem",color:"#2a4a6a"}}>{new Date(e.date).toLocaleDateString("fr-FR")}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:"1.3rem",fontWeight:900,color:i===0?"#ffd700":i===1?"#c0c0c0":i===2?"#cd7f32":"#00d4ff"}}>{e.score}</div>
                <div style={{fontSize:"0.65rem",color:"#2a4a6a"}}>pts</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── ADMIN PAGE ───────────────────────────────────────────────────────────────
function AdminPage({ loggedIn, onLogin, onLogout, leaderboard, onSaveLeaderboard, appleConfig, onSaveAppleConfig, gameSpeed, onSaveSpeed }) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [editScores, setEditScores] = useState({});
  const [newPlayer, setNewPlayer] = useState({ name:"", score:"" });
  const [pointsEdit, setPointsEdit] = useState({ name:"", delta:"" });
  const [localConfig, setLocalConfig] = useState(appleConfig);
  const [localSpeed, setLocalSpeed] = useState(gameSpeed);
  const [toast, setToast] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => { setLocalConfig(appleConfig); }, [appleConfig]);
  useEffect(() => { setLocalSpeed(gameSpeed); }, [gameSpeed]);

  const showToast = (msg, color="#00ff88") => {
    setToast({ msg, color });
    setTimeout(() => setToast(null), 2500);
  };

  if (!loggedIn) {
    return (
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:"70vh",gap:16}}>
        <div style={{fontSize:"2rem",marginBottom:4}}>🔐</div>
        <div style={{fontSize:"1.2rem",fontWeight:900,letterSpacing:4,color:"#7b2fff",marginBottom:16}}>ACCÈS ADMIN</div>
        <input style={{...S.input,width:280}} placeholder="Identifiant" value={user} onChange={e=>setUser(e.target.value)} />
        <input style={{...S.input,width:280}} placeholder="Mot de passe" type="password" value={pass} onChange={e=>setPass(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"){if(user===ADMIN_USER&&pass===ADMIN_PASS){setLoginErr("");onLogin();}else setLoginErr("Identifiants incorrects.");}}} />
        {loginErr && <div style={{color:"#ff3b3b",fontSize:"0.8rem"}}>{loginErr}</div>}
        <button style={{...S.btn(true,"#7b2fff"),padding:"12px 36px",fontSize:"0.9rem",letterSpacing:3}}
          onClick={()=>{ if(user===ADMIN_USER&&pass===ADMIN_PASS){setLoginErr("");onLogin();}else setLoginErr("Identifiants incorrects."); }}>
          CONNEXION</button>
      </div>
    );
  }

  const tabs = [
    ["dashboard","📊 Dashboard"],
    ["scores","🏆 Classement"],
    ["apples","🍎 Pommes"],
    ["settings","⚙️ Paramètres"],
  ];

  return (
    <div style={{paddingTop:24,position:"relative"}}>
      {/* Toast */}
      {toast && (
        <div style={{position:"fixed",top:80,right:24,background:"#0a1628",border:`1px solid ${toast.color}`,color:toast.color,padding:"12px 20px",borderRadius:8,letterSpacing:2,fontSize:"0.8rem",zIndex:1000,animation:"slideIn 0.3s",boxShadow:`0 0 20px ${toast.color}44`}}>
          {toast.msg}
        </div>
      )}
      {/* Confirm delete */}
      {confirmDelete && (
        <div style={{position:"fixed",inset:0,background:"#080b14cc",display:"flex",alignItems:"center",justifyContent:"center",zIndex:999}}>
          <div style={{background:"#0a1628",border:"1px solid #ff3b3b44",borderRadius:12,padding:32,maxWidth:380,textAlign:"center"}}>
            <div style={{fontSize:"2rem",marginBottom:12}}>⚠️</div>
            <div style={{fontWeight:700,letterSpacing:2,marginBottom:8}}>CONFIRMER LA SUPPRESSION</div>
            <div style={{color:"#4a7a9b",fontSize:"0.85rem",marginBottom:24}}>{confirmDelete.msg}</div>
            <div style={{display:"flex",gap:12,justifyContent:"center"}}>
              <button style={S.dangerBtn} onClick={()=>{confirmDelete.fn();setConfirmDelete(null);}}>SUPPRIMER</button>
              <button style={S.btn(false)} onClick={()=>setConfirmDelete(null)}>ANNULER</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20,padding:"12px 20px",background:"#0a1628",border:"1px solid #1a3a6a",borderRadius:10}}>
        <div>
          <span style={{color:"#7b2fff",fontWeight:900,letterSpacing:2}}>⚙️ PANEL ADMIN</span>
          <span style={{color:"#2a4a6a",fontSize:"0.75rem",marginLeft:12}}>Connecté en tant que <span style={{color:"#00d4ff"}}>{ADMIN_USER}</span></span>
        </div>
        <button style={S.dangerBtn} onClick={onLogout}>DÉCONNEXION</button>
      </div>

      {/* Tabs */}
      <div style={{display:"flex",gap:8,marginBottom:20,flexWrap:"wrap"}}>
        {tabs.map(([id,label])=>(
          <button key={id} className="nav-btn" style={{...S.btn(activeTab===id,"#7b2fff"),padding:"10px 20px"}} onClick={()=>setActiveTab(id)}>{label}</button>
        ))}
      </div>

      {/* ── DASHBOARD ── */}
      {activeTab==="dashboard" && (
        <div style={{animation:"slideIn 0.3s"}}>
          <div style={S.grid3}>
            <StatCard icon="👥" label="Joueurs" value={leaderboard.length} color="#00d4ff"/>
            <StatCard icon="🏆" label="Meilleur score" value={leaderboard[0]?.score ?? 0} color="#ffd700"/>
            <StatCard icon="📊" label="Score moyen" value={leaderboard.length?Math.round(leaderboard.reduce((s,e)=>s+e.score,0)/leaderboard.length):0} color="#7b2fff"/>
            <StatCard icon="🍎" label="Types pommes actifs" value={APPLE_TYPES.filter(a=>appleConfig[a.id]!==false).length} color="#00ff88"/>
            <StatCard icon="⚡" label="Vitesse (ms)" value={gameSpeed} color="#ff3b9a"/>
            <StatCard icon="🎯" label="Max pommes" value={appleConfig.max_apples??3} color="#ff8c00"/>
          </div>

          <div style={{...S.adminCard, marginTop:20}}>
            <div style={S.adminTitle}>🏆 TOP 5 JOUEURS</div>
            {leaderboard.slice(0,5).map((e,i)=>(
              <div key={e.name} style={{display:"flex",gap:12,alignItems:"center",padding:"8px 0",borderBottom:"1px solid #0d1f35"}}>
                <div style={S.rank(i)}>{i+1}</div>
                <div style={{flex:1,fontWeight:700}}>{e.name}</div>
                <div style={{color:"#ffd700",fontWeight:900}}>{e.score} pts</div>
              </div>
            ))}
            {!leaderboard.length && <div style={{color:"#2a4a6a"}}>Aucun joueur</div>}
          </div>
        </div>
      )}

      {/* ── SCORES ── */}
      {activeTab==="scores" && (
        <div style={{animation:"slideIn 0.3s"}}>
          {/* Add player */}
          <div style={S.adminCard}>
            <div style={S.adminTitle}>➕ AJOUTER UN JOUEUR</div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
              <input style={{...S.input,flex:1,minWidth:140}} placeholder="Pseudo" value={newPlayer.name} onChange={e=>setNewPlayer(p=>({...p,name:e.target.value.toUpperCase()}))} maxLength={16}/>
              <input style={{...S.input,width:120}} placeholder="Score" type="number" min="0" value={newPlayer.score} onChange={e=>setNewPlayer(p=>({...p,score:e.target.value}))}/>
              <button className="action-btn" style={S.successBtn} onClick={()=>{
                if(!newPlayer.name.trim()||isNaN(+newPlayer.score)) return;
                const lb = [...leaderboard];
                const idx = lb.findIndex(e=>e.name===newPlayer.name);
                if(idx>=0) lb[idx]={...lb[idx],score:+newPlayer.score,date:Date.now()};
                else lb.push({name:newPlayer.name,score:+newPlayer.score,date:Date.now()});
                lb.sort((a,b)=>b.score-a.score);
                onSaveLeaderboard(lb);
                setNewPlayer({name:"",score:""});
                showToast("✅ Joueur ajouté !");
              }}>AJOUTER</button>
            </div>
          </div>

          {/* Add/remove points */}
          <div style={S.adminCard}>
            <div style={S.adminTitle}>🔧 MODIFIER LES POINTS</div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
              <select style={{...S.input,flex:1,minWidth:140}} value={pointsEdit.name} onChange={e=>setPointsEdit(p=>({...p,name:e.target.value}))}>
                <option value="">-- Choisir un joueur --</option>
                {leaderboard.map(e=><option key={e.name} value={e.name}>{e.name} ({e.score} pts)</option>)}
              </select>
              <input style={{...S.input,width:120}} placeholder="±Points (ex: +10 ou -5)" value={pointsEdit.delta} onChange={e=>setPointsEdit(p=>({...p,delta:e.target.value}))}/>
              <button className="action-btn" style={S.successBtn} onClick={()=>{
                if(!pointsEdit.name||isNaN(+pointsEdit.delta)) return;
                const lb = leaderboard.map(e => e.name===pointsEdit.name ? {...e, score:Math.max(0,e.score+(+pointsEdit.delta)), date:Date.now()} : e);
                lb.sort((a,b)=>b.score-a.score);
                onSaveLeaderboard(lb);
                setPointsEdit({name:"",delta:""});
                showToast(`✅ Points modifiés !`);
              }}>APPLIQUER</button>
            </div>
          </div>

          {/* Scores table */}
          <div style={S.adminCard}>
            <div style={{...S.adminTitle, display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span>📋 TOUS LES JOUEURS ({leaderboard.length})</span>
              <button style={S.dangerBtn} onClick={()=>setConfirmDelete({msg:"Supprimer TOUT le classement ?",fn:()=>{onSaveLeaderboard([]);showToast("🗑️ Classement effacé","#ff3b3b");}})}>TOUT EFFACER</button>
            </div>
            {leaderboard.length===0 && <div style={{color:"#2a4a6a"}}>Aucun joueur</div>}
            {leaderboard.map((e,i)=>(
              <div key={e.name} style={{display:"flex",gap:12,alignItems:"center",padding:"10px 0",borderBottom:"1px solid #0d1f35",flexWrap:"wrap"}}>
                <div style={S.rank(i)}>{i+1}</div>
                <div style={{flex:1,minWidth:100}}>
                  <div style={{fontWeight:700,letterSpacing:1}}>{e.name}</div>
                  <div style={{fontSize:"0.65rem",color:"#2a4a6a"}}>{new Date(e.date).toLocaleDateString("fr-FR")}</div>
                </div>
                {editScores[e.name]!==undefined ? (
                  <div style={{display:"flex",gap:8,alignItems:"center"}}>
                    <input style={{...S.input,width:90}} type="number" min="0"
                      value={editScores[e.name]}
                      onChange={ev=>setEditScores(s=>({...s,[e.name]:ev.target.value}))}/>
                    <button className="action-btn" style={S.successBtn} onClick={()=>{
                      const lb = leaderboard.map(p=>p.name===e.name?{...p,score:Math.max(0,+editScores[e.name]),date:Date.now()}:p);
                      lb.sort((a,b)=>b.score-a.score);
                      onSaveLeaderboard(lb);
                      setEditScores(s=>{const n={...s};delete n[e.name];return n;});
                      showToast("✅ Score mis à jour !");
                    }}>✓</button>
                    <button style={S.btn(false)} onClick={()=>setEditScores(s=>{const n={...s};delete n[e.name];return n;})}>✕</button>
                  </div>
                ) : (
                  <div style={{display:"flex",gap:8,alignItems:"center"}}>
                    <span style={{color:"#ffd700",fontWeight:900,fontSize:"1.1rem",minWidth:60,textAlign:"right"}}>{e.score}</span>
                    <button className="action-btn" style={{...S.btn(false),padding:"5px 10px",fontSize:"0.7rem"}} onClick={()=>setEditScores(s=>({...s,[e.name]:e.score}))}>✏️</button>
                    <button className="action-btn" style={S.dangerBtn} onClick={()=>setConfirmDelete({msg:`Supprimer ${e.name} ?`,fn:()=>{onSaveLeaderboard(leaderboard.filter(p=>p.name!==e.name));showToast("🗑️ Supprimé","#ff3b3b");}})}>🗑️</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── APPLES ── */}
      {activeTab==="apples" && (
        <div style={{animation:"slideIn 0.3s"}}>
          <div style={S.adminCard}>
            <div style={S.adminTitle}>🍎 CONFIGURATION DES POMMES</div>
            <div style={{marginBottom:16}}>
              <div style={S.label}>NOMBRE MAX DE POMMES SUR LE TERRAIN</div>
              <div style={{display:"flex",alignItems:"center",gap:12,marginTop:6}}>
                <input style={{...S.input,width:80}} type="number" min="1" max="10"
                  value={localConfig.max_apples??3}
                  onChange={e=>setLocalConfig(c=>({...c,max_apples:+e.target.value}))}/>
                <input type="range" min="1" max="10" value={localConfig.max_apples??3}
                  onChange={e=>setLocalConfig(c=>({...c,max_apples:+e.target.value}))}
                  style={{flex:1,accentColor:"#00d4ff"}}/>
                <span style={{color:"#00d4ff",fontWeight:900}}>{localConfig.max_apples??3}</span>
              </div>
            </div>
            <div style={{borderTop:"1px solid #0d1f35",paddingTop:16}}>
              {APPLE_TYPES.map(a => (
                <div key={a.id} style={{padding:"14px 0",borderBottom:"1px solid #0d1f35"}}>
                  <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:10}}>
                    <span style={{fontSize:"1.5rem"}}>{a.emoji}</span>
                    <div style={{flex:1}}>
                      <span style={{fontWeight:700,letterSpacing:2}}>{a.label}</span>
                      <span style={{...S.tag(a.color),marginLeft:8}}>prob: {Math.round(a.prob*100)}%</span>
                    </div>
                    <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer"}}>
                      <span style={{fontSize:"0.7rem",letterSpacing:2,color:"#4a7a9b"}}>ACTIF</span>
                      <div style={{position:"relative",width:40,height:22}} onClick={()=>setLocalConfig(c=>({...c,[a.id]:!(c[a.id]!==false)}))}>
                        <div style={{width:40,height:22,borderRadius:11,background:localConfig[a.id]!==false?"#00d4ff33":"#0d1f35",border:`1px solid ${localConfig[a.id]!==false?"#00d4ff":"#1a3a6a"}`,transition:"all 0.2s"}}/>
                        <div style={{position:"absolute",top:3,left:localConfig[a.id]!==false?20:3,width:16,height:16,borderRadius:"50%",background:localConfig[a.id]!==false?"#00d4ff":"#2a4a6a",transition:"all 0.2s"}}/>
                      </div>
                    </label>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:12}}>
                    <span style={{fontSize:"0.7rem",letterSpacing:2,color:"#4a7a9b",minWidth:80}}>POINTS:</span>
                    <input style={{...S.input,width:80}} type="number"
                      value={localConfig[`${a.id}_pts`]??a.pts}
                      onChange={e=>setLocalConfig(c=>({...c,[`${a.id}_pts`]:+e.target.value}))}/>
                    <input type="range" min="-10" max="20"
                      value={localConfig[`${a.id}_pts`]??a.pts}
                      onChange={e=>setLocalConfig(c=>({...c,[`${a.id}_pts`]:+e.target.value}))}
                      style={{flex:1,accentColor:a.color}}/>
                    <span style={{...S.tag(+localConfig[`${a.id}_pts`]>=0?"#00ff88":"#ff3b3b"),minWidth:40,textAlign:"center"}}>
                      {(localConfig[`${a.id}_pts`]??a.pts)>0?"+":(localConfig[`${a.id}_pts`]??a.pts)<0?"":" "}{localConfig[`${a.id}_pts`]??a.pts}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <button className="action-btn" style={{...S.successBtn,marginTop:16,width:"100%",padding:"12px"}} onClick={()=>{onSaveAppleConfig(localConfig);showToast("✅ Configuration pommes sauvegardée !");}}>
              💾 SAUVEGARDER LA CONFIGURATION
            </button>
          </div>

          {/* Quick reset */}
          <div style={S.adminCard}>
            <div style={S.adminTitle}>🔄 RÉINITIALISER</div>
            <button style={S.dangerBtn} onClick={()=>{
              const def = {normal:true,golden:true,diamond:true,skull:true,normal_pts:1,golden_pts:3,diamond_pts:5,skull_pts:-2,max_apples:3};
              setLocalConfig(def); onSaveAppleConfig(def); showToast("♻️ Config réinitialisée","#ffd700");
            }}>RESET VALEURS PAR DÉFAUT</button>
          </div>
        </div>
      )}

      {/* ── SETTINGS ── */}
      {activeTab==="settings" && (
        <div style={{animation:"slideIn 0.3s"}}>
          <div style={S.adminCard}>
            <div style={S.adminTitle}>⚡ VITESSE DU JEU</div>
            <div style={{color:"#4a7a9b",fontSize:"0.8rem",marginBottom:12}}>Délai entre chaque mouvement (ms). Moins = plus rapide.</div>
            <div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
              <input style={{...S.input,width:90}} type="number" min="50" max="500"
                value={localSpeed}
                onChange={e=>setLocalSpeed(+e.target.value)}/>
              <input type="range" min="50" max="500" step="10"
                value={localSpeed}
                onChange={e=>setLocalSpeed(+e.target.value)}
                style={{flex:1,minWidth:150,accentColor:"#ff3b9a"}}/>
              <span style={{...S.tag("#ff3b9a"),minWidth:80,textAlign:"center"}}>
                {localSpeed<=80?"ULTRA RAPIDE":localSpeed<=120?"RAPIDE":localSpeed<=180?"NORMAL":localSpeed<=280?"LENT":"TRÈS LENT"}
              </span>
            </div>
            <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>
              {[[400,"🐢 Débutant"],[200,"🐇 Normal"],[120,"⚡ Rapide"],[70,"🚀 Extrême"]].map(([v,l])=>(
                <button key={v} style={{...S.btn(localSpeed===v,"#ff3b9a"),fontSize:"0.7rem"}} onClick={()=>setLocalSpeed(v)}>{l}</button>
              ))}
            </div>
            <button className="action-btn" style={{...S.successBtn,marginTop:16,width:"100%",padding:"12px"}} onClick={()=>{onSaveSpeed(localSpeed);showToast("✅ Vitesse sauvegardée !");}}>
              💾 SAUVEGARDER
            </button>
          </div>

          <div style={S.adminCard}>
            <div style={S.adminTitle}>🗑️ ZONE DANGEREUSE</div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
              <button style={S.dangerBtn} onClick={()=>setConfirmDelete({msg:"Réinitialiser TOUT le classement ?",fn:()=>{onSaveLeaderboard([]);showToast("🗑️ Classement effacé","#ff3b3b");}})}>
                🗑️ EFFACER LE CLASSEMENT
              </button>
              <button style={S.dangerBtn} onClick={()=>setConfirmDelete({msg:"Réinitialiser TOUTE la configuration ?",fn:()=>{
                const def={normal:true,golden:true,diamond:true,skull:true,normal_pts:1,golden_pts:3,diamond_pts:5,skull_pts:-2,max_apples:3};
                onSaveAppleConfig(def); setLocalConfig(def);
                onSaveSpeed(INITIAL_SPEED); setLocalSpeed(INITIAL_SPEED);
                onSaveLeaderboard([]);
                showToast("♻️ Tout réinitialisé","#ffd700");
              }})}>
                ⚠️ RESET COMPLET
              </button>
            </div>
          </div>

          <div style={S.adminCard}>
            <div style={S.adminTitle}>ℹ️ INFORMATIONS</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {[["Admin","LeRoiDuMonde"],["Version","1.0.0"],["Grille",`${GRID}×${GRID}`],["Stockage","localStorage"]].map(([k,v])=>(
                <div key={k} style={{background:"#060e1c",borderRadius:6,padding:"8px 12px"}}>
                  <div style={{fontSize:"0.6rem",letterSpacing:2,color:"#2a4a6a"}}>{k}</div>
                  <div style={{color:"#00d4ff",fontWeight:700,fontSize:"0.85rem"}}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{background:"#0a1628",border:`1px solid ${color}22`,borderRadius:10,padding:"18px",textAlign:"center",boxShadow:`0 0 20px ${color}11`}}>
      <div style={{fontSize:"1.8rem",marginBottom:6}}>{icon}</div>
      <div style={{fontSize:"0.6rem",letterSpacing:3,color:"#3a6a8a",marginBottom:4}}>{label}</div>
      <div style={{fontSize:"2rem",fontWeight:900,color}}>{value}</div>
    </div>
  );
}
