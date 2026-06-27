import { useState, useEffect, useRef, useCallback } from "react";

const DEFAULT_MAX_SPEED = 200;
const API_THROTTLE_MS = 150; // increased from 80ms — ESP8266 needs breathing room

const DEFAULT_IP = "10.142.146.100";

function computeMotors(x, y, maxSpeed) {
  const left  = Math.round(Math.max(-1, Math.min(1, y + x)) * maxSpeed);
  const right = Math.round(Math.max(-1, Math.min(1, y - x)) * maxSpeed);
  return { A: left, B: right, C: left, D: right };
}

function dirLabel(v) {
  if (v > 20)  return "FWD";
  if (v < -20) return "REV";
  return "STOP";
}

function dirColor(v) {
  if (v > 20)  return "#4ade80";
  if (v < -20) return "#f87171";
  return "#6b7280";
}

function CarSVG({ x, y }) {
  const arrowLen = Math.sqrt(x * x + y * y);
  const angle = Math.atan2(x, y) * (180 / Math.PI);
  return (
    <svg viewBox="0 0 120 180" width="120" height="180" style={{ display: "block", margin: "0 auto" }}>
      <rect x="20" y="30" width="80" height="120" rx="14" fill="#1e293b" stroke="#334155" strokeWidth="2"/>
      <rect x="28" y="38" width="64" height="36" rx="8" fill="#0f172a" stroke="#475569" strokeWidth="1"/>
      <rect x="28" y="110" width="64" height="28" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="1"/>
      <rect x="4"  y="36"  width="18" height="28" rx="5" fill="#374151" stroke="#4b5563" strokeWidth="1.5"/>
      <rect x="98" y="36"  width="18" height="28" rx="5" fill="#374151" stroke="#4b5563" strokeWidth="1.5"/>
      <rect x="4"  y="116" width="18" height="28" rx="5" fill="#374151" stroke="#4b5563" strokeWidth="1.5"/>
      <rect x="98" y="116" width="18" height="28" rx="5" fill="#374151" stroke="#4b5563" strokeWidth="1.5"/>
      <rect x="26" y="32" width="20" height="8" rx="3" fill={y > 0.1 ? "#fde68a" : "#1e293b"} stroke="#475569" strokeWidth="1"/>
      <rect x="74" y="32" width="20" height="8" rx="3" fill={y > 0.1 ? "#fde68a" : "#1e293b"} stroke="#475569" strokeWidth="1"/>
      <rect x="26" y="140" width="20" height="8" rx="3" fill={y < -0.1 ? "#f87171" : "#1e293b"} stroke="#475569" strokeWidth="1"/>
      <rect x="74" y="140" width="20" height="8" rx="3" fill={y < -0.1 ? "#f87171" : "#1e293b"} stroke="#475569" strokeWidth="1"/>
      {arrowLen > 0.08 && (
        <g transform={`translate(60,90) rotate(${angle})`}>
          <line x1="0" y1="0" x2="0" y2={-arrowLen * 38} stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round"/>
          <polygon points="0,-4 -4,4 4,4" transform={`translate(0,${-arrowLen * 38})`} fill="#38bdf8"/>
        </g>
      )}
    </svg>
  );
}

function Joystick({ onChange }) {
  const pad = useRef(null);
  const dragging = useRef(false);
  const knob = useRef(null);
  const R = 70, KR = 24;

  function setKnob(cx, cy) {
    const dist = Math.sqrt(cx * cx + cy * cy);
    if (dist > R - KR) { const s = (R - KR) / dist; cx *= s; cy *= s; }
    onChange(cx / (R - KR), -cy / (R - KR));
    if (knob.current) knob.current.style.transform = `translate(${cx}px,${cy}px)`;
  }

  function reset() {
    dragging.current = false;
    onChange(0, 0);
    if (knob.current) knob.current.style.transform = "translate(0px,0px)";
  }

  function getXY(e) {
    const rect = pad.current.getBoundingClientRect();
    const client = e.touches ? e.touches[0] : e;
    return { x: client.clientX - (rect.left + rect.width / 2), y: client.clientY - (rect.top + rect.height / 2) };
  }

  function onStart(e) { e.preventDefault(); dragging.current = true; const {x,y} = getXY(e); setKnob(x,y); }
  function onMove(e)  { if (!dragging.current) return; e.preventDefault(); const {x,y} = getXY(e); setKnob(x,y); }
  function onEnd()    { reset(); }

  return (
    <div
      ref={pad}
      onMouseDown={onStart} onMouseMove={onMove} onMouseUp={onEnd} onMouseLeave={onEnd}
      onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}
      style={{ position:"relative", width:R*2, height:R*2, borderRadius:"50%", background:"#0f172a", border:"2px solid #1e3a5f", cursor:"grab", touchAction:"none", userSelect:"none", flexShrink:0 }}
    >
      <div style={{ position:"absolute", left:"50%", top:"50%", transform:"translate(-50%,-50%)", width:"100%", height:"1px", background:"#1e3a5f" }}/>
      <div style={{ position:"absolute", left:"50%", top:"50%", transform:"translate(-50%,-50%)", width:"1px", height:"100%", background:"#1e3a5f" }}/>
      <div style={{ position:"absolute", left:"50%", top:"50%", transform:"translate(-50%,-50%)", width:R*0.8, height:R*0.8, borderRadius:"50%", border:"1px solid #1e3a5f" }}/>
      <div ref={knob} style={{ position:"absolute", left:"50%", top:"50%", marginLeft:-KR, marginTop:-KR, width:KR*2, height:KR*2, borderRadius:"50%", background:"#1d4ed8", border:"2px solid #3b82f6", boxSizing:"border-box", pointerEvents:"none" }}/>
    </div>
  );
}

function MotorBar({ label, value, maxSpeed }) {
  const pct = Math.abs(value) / maxSpeed * 100;
  const col = value > 20 ? "#4ade80" : value < -20 ? "#f87171" : "#374151";
  return (
    <div style={{ marginBottom:8 }}>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginBottom:3, color:"#94a3b8" }}>
        <span>Motor {label}</span>
        <span style={{ color:col, fontWeight:500 }}>{dirLabel(value)} {value !== 0 ? Math.abs(value) : ""}</span>
      </div>
      <div style={{ height:6, background:"#0f172a", borderRadius:3, overflow:"hidden", position:"relative" }}>
        <div style={{ position:"absolute", height:"100%", borderRadius:3, background:col, width:pct+"%", left: value >= 0 ? "50%" : `${50-pct}%`, transition:"all 0.1s" }}/>
        <div style={{ position:"absolute", left:"50%", top:0, width:1, height:"100%", background:"#1e293b" }}/>
      </div>
    </div>
  );
}

export default function RCCar() {
  const [ip, setIp] = useState(DEFAULT_IP);
  const [maxSpeed, setMaxSpeed] = useState(DEFAULT_MAX_SPEED);
  const [jx, setJx] = useState(0);
  const [jy, setJy] = useState(0);
  const [motors, setMotors] = useState({ A:0, B:0, C:0, D:0 });
  const [log, setLog] = useState("Ready");
  const [connected, setConnected] = useState(null);
  const [ping, setPing] = useState(null);

  const lastSent = useRef(0);
  const pending = useRef(null);
  const inflight = useRef(false); // prevent overlapping requests
  const keys = useRef({});

  // Single /drive call for all 4 motors
  const sendMotors = useCallback(async (m) => {
    if (inflight.current) return; // drop if previous still in progress
    inflight.current = true;
    const url = `http://${ip}/drive?a=${m.A}&b=${m.B}&c=${m.C}&d=${m.D}`;
    const t0 = Date.now();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      await res.text();
      const ms = Date.now() - t0;
      setPing(ms);
      setConnected(true);
      setLog(`a=${m.A} b=${m.B} c=${m.C} d=${m.D}  (${ms}ms)`);
    } catch {
      setConnected(false);
      setLog("No response");
      setPing(null);
    } finally {
      inflight.current = false;
    }
  }, [ip]);

  // Throttle + drop-if-inflight
  const dispatch = useCallback((x, y) => {
    const m = computeMotors(x, y, maxSpeed);
    setMotors(m);
    const now = Date.now();
    if (now - lastSent.current > API_THROTTLE_MS && !inflight.current) {
      lastSent.current = now;
      sendMotors(m);
      if (pending.current) { clearTimeout(pending.current); pending.current = null; }
    } else {
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => {
        lastSent.current = Date.now();
        sendMotors(m);
      }, API_THROTTLE_MS);
    }
  }, [sendMotors, maxSpeed]);

  const onJoystick = useCallback((x, y) => {
    setJx(x); setJy(y);
    dispatch(x, y);
  }, [dispatch]);

  useEffect(() => {
    dispatch(jx, jy);
  }, [maxSpeed, jx, jy, dispatch]);

  useEffect(() => {
    function update() {
      const w = keys.current["w"] || keys.current["arrowup"]    ? 1 : 0;
      const s = keys.current["s"] || keys.current["arrowdown"]  ? 1 : 0;
      const a = keys.current["a"] || keys.current["arrowleft"]  ? 1 : 0;
      const d = keys.current["d"] || keys.current["arrowright"] ? 1 : 0;
      const x = d - a, y = w - s;
      setJx(x * 0.85); setJy(y * 0.85);
      dispatch(x * 0.85, y * 0.85);
    }
    function down(e) {
      const k = e.key.toLowerCase();
      if (["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) {
        e.preventDefault(); keys.current[k] = true; update();
      }
    }
    function up(e) { keys.current[e.key.toLowerCase()] = false; update(); }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [dispatch]);

  const speed = Math.round(Math.sqrt(jx * jx + jy * jy) * maxSpeed);

  return (
    <div style={{ minHeight:"100vh", background:"#030712", color:"#e2e8f0", fontFamily:"'Inter','Segoe UI',sans-serif", display:"flex", flexDirection:"column", alignItems:"center", padding:"24px 16px", boxSizing:"border-box" }}>

      {/* Header */}
      <div style={{ width:"100%", maxWidth:520, marginBottom:20 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
          <span style={{ fontSize:18, fontWeight:600, letterSpacing:"-0.3px" }}>RC Controller</span>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            {ping !== null && (
              <span style={{ fontSize:11, color: ping < 100 ? "#4ade80" : ping < 300 ? "#fde68a" : "#f87171" }}>
                {ping}ms
              </span>
            )}
            <span style={{ fontSize:11, fontWeight:500, padding:"3px 10px", borderRadius:20,
              background: connected === true ? "#14532d" : connected === false ? "#450a0a" : "#1e293b",
              color:       connected === true ? "#4ade80" : connected === false ? "#f87171" : "#64748b",
              border:`1px solid ${connected === true ? "#166534" : connected === false ? "#7f1d1d" : "#334155"}` }}>
              {connected === true ? "● Connected" : connected === false ? "● No signal" : "○ Not tested"}
            </span>
          </div>
        </div>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
          <input value={ip} onChange={e => setIp(e.target.value)} placeholder="ESP8266 IP address"
            style={{ flex:1, minWidth:160, padding:"7px 10px", borderRadius:8, fontSize:13, background:"#0f172a", border:"1px solid #1e3a5f", color:"#e2e8f0", outline:"none" }} />
          <div style={{ display:"flex", flexDirection:"column", minWidth:160 }}>
            <label style={{ fontSize:11, color:"#94a3b8", marginBottom:4 }}>Max Speed: {maxSpeed}</label>
            <input type="range" value={maxSpeed} min={50} max={1000} step={10}
              onChange={e => setMaxSpeed(Number(e.target.value))}
              style={{ width:"100%" }} />
          </div>
          <button onClick={() => sendMotors(motors)}
            style={{ padding:"7px 14px", borderRadius:8, fontSize:13, cursor:"pointer", background:"#1d4ed8", border:"none", color:"#fff", fontWeight:500 }}>
            Test
          </button>
        </div>
      </div>

      {/* Main panel */}
      <div style={{ width:"100%", maxWidth:520, background:"#0b1120", border:"1px solid #1e3a5f", borderRadius:20, padding:"20px", boxSizing:"border-box" }}>

        {/* Speed + car + direction */}
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:11, color:"#64748b", marginBottom:2 }}>Speed</div>
            <div style={{ fontSize:40, fontWeight:700, lineHeight:1, color: speed > 0 ? "#38bdf8" : "#475569" }}>{speed}</div>
            <div style={{ fontSize:11, color:"#64748b", marginTop:2 }}>/ {maxSpeed}</div>
          </div>
          <CarSVG x={jx} y={jy} />
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:11, color:"#64748b", marginBottom:2 }}>Direction</div>
            <div style={{ fontSize:15, fontWeight:600, color: dirColor(jy * maxSpeed) }}>
              {jy > 0.1 ? "Forward" : jy < -0.1 ? "Reverse" : "Idle"}
            </div>
            <div style={{ fontSize:12, color:"#64748b", marginTop:4 }}>
              {jx > 0.1 ? "▶ Right" : jx < -0.1 ? "◀ Left" : "Straight"}
            </div>
          </div>
        </div>

        {/* Motor bars */}
        <div style={{ background:"#0f172a", borderRadius:12, padding:"14px 16px", marginBottom:20 }}>
          <div style={{ fontSize:11, color:"#475569", marginBottom:10, fontWeight:500, letterSpacing:"0.05em" }}>MOTOR OUTPUT</div>
          <MotorBar label="A  (D1+D2)" value={motors.A} maxSpeed={maxSpeed} />
          <MotorBar label="B  (D3+D5)" value={motors.B} maxSpeed={maxSpeed} />
          <MotorBar label="C  (D6+D7)" value={motors.C} maxSpeed={maxSpeed} />
          <MotorBar label="D  (RX+TX)" value={motors.D} maxSpeed={maxSpeed} />
        </div>

        {/* Joystick */}
        <div style={{ display:"flex", justifyContent:"center", marginBottom:20 }}>
          <Joystick onChange={onJoystick} />
        </div>

        {/* D-pad */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, maxWidth:200, margin:"0 auto 16px" }}>
          {[
            { label:"↑", col:1, row:1, x:0,  y:1  },
            { label:"←", col:0, row:2, x:-1, y:0  },
            { label:"●", col:1, row:2, x:0,  y:0  },
            { label:"→", col:2, row:2, x:1,  y:0  },
            { label:"↓", col:1, row:3, x:0,  y:-1 },
          ].map(b => (
            <button key={b.label}
              onPointerDown={() => { setJx(b.x); setJy(b.y); dispatch(b.x, b.y); }}
              onPointerUp={()   => { setJx(0);   setJy(0);   dispatch(0, 0);     }}
              onPointerLeave={() => { setJx(0);   setJy(0);   dispatch(0, 0);     }}
              style={{ gridColumn:b.col+1, gridRow:b.row, height:44, borderRadius:10, border:"1px solid #1e3a5f",
                background: b.label === "●" ? "#0f172a" : "#111827",
                color: b.label === "●" ? "#dc2626" : "#94a3b8",
                fontSize: b.label === "●" ? 18 : 20, cursor:"pointer", fontWeight:500, touchAction:"none" }}>
              {b.label}
            </button>
          ))}
        </div>

        {/* Log */}
        <div style={{ background:"#030712", borderRadius:8, padding:"8px 12px", fontFamily:"monospace", fontSize:12, color:"#475569", border:"1px solid #1e293b" }}>
          {log}
        </div>
        <div style={{ textAlign:"center", fontSize:11, color:"#334155", marginTop:12 }}>
          WASD or arrow keys also work
        </div>
      </div>
    </div>
  );
}