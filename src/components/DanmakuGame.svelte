<script lang="ts">
import { onDestroy, onMount } from "svelte";
import { decodeEggPassword } from "../data/easter-egg";

const WIDTH = 600;
const HEIGHT = 720;
const MAX_HP = 1350;
const PLAYER_HITBOX_R = 3.5;
const GRAZE_R = 20;

interface CharacterDef {
	id: string;
	name: string;
	title: string;
	sprite: string;
	accent: string;
	shotColor: string;
	spellName: string;
	trait: string;
	speed: number;
	focusSpeed: number;
	fireRate: number;
	optionCount: number;
}

const CHARACTERS: CharacterDef[] = [
	{
		id: "reimu",
		name: "博丽灵梦",
		title: "乐园的巫女",
		sprite: "/assets/touhou/reimu.png",
		accent: "#f43f5e",
		shotColor: "#fda4af",
		spellName: "灵符「梦想封印」",
		trait: "诱导御札 · 均衡稳健",
		speed: 275,
		focusSpeed: 132,
		fireRate: 0.082,
		optionCount: 2,
	},
	{
		id: "marisa",
		name: "雾雨魔理沙",
		title: "普通的魔法使",
		sprite: "/assets/touhou/marisa.png",
		accent: "#facc15",
		shotColor: "#fde047",
		spellName: "恋符「极限火花」",
		trait: "高速移动 · 高伤魔炮",
		speed: 315,
		focusSpeed: 152,
		fireRate: 0.078,
		optionCount: 2,
	},
	{
		id: "sakuya",
		name: "十六夜咲夜",
		title: "红魔馆女仆长",
		sprite: "/assets/touhou/sakuya.png",
		accent: "#94a3b8",
		shotColor: "#e2e8f0",
		spellName: "幻符「杀人玩偶」",
		trait: "广角银刃 · 速射压制",
		speed: 288,
		focusSpeed: 138,
		fireRate: 0.074,
		optionCount: 2,
	},
	{
		id: "sanae",
		name: "东风谷早苗",
		title: "祀风的人类",
		sprite: "/assets/touhou/sanae.png",
		accent: "#34d399",
		shotColor: "#6ee7b7",
		spellName: "秘术「九字切」",
		trait: "星风御币 · 追踪星弹",
		speed: 280,
		focusSpeed: 135,
		fireRate: 0.082,
		optionCount: 2,
	},
	{
		id: "youmu",
		name: "魂魄妖梦",
		title: "半人半灵庭师",
		sprite: "/assets/touhou/youmu.png",
		accent: "#2dd4bf",
		shotColor: "#99f6e4",
		spellName: "人符「现世斩」",
		trait: "疾风剑气 · 超高弹速",
		speed: 300,
		focusSpeed: 142,
		fireRate: 0.076,
		optionCount: 2,
	},
	{
		id: "reisen",
		name: "铃仙·因幡",
		title: "狂气的月兔",
		sprite: "/assets/touhou/reisen.png",
		accent: "#c084fc",
		shotColor: "#e879f9",
		spellName: "狂符「幻胧月睨」",
		trait: "幻视脉冲 · 波浪连射",
		speed: 286,
		focusSpeed: 136,
		fireRate: 0.075,
		optionCount: 2,
	},
	{
		id: "alice",
		name: "爱丽丝",
		title: "七色人偶使",
		sprite: "/assets/touhou/alice.png",
		accent: "#60a5fa",
		shotColor: "#93c5fd",
		spellName: "咒符「上海人偶」",
		trait: "四人偶齐射 · 火力密集",
		speed: 272,
		focusSpeed: 128,
		fireRate: 0.085,
		optionCount: 4,
	},
];

interface Bullet {
	x: number;
	y: number;
	vx: number;
	vy: number;
	r: number;
	color: string;
	kind: "orb" | "petal" | "big";
	grazed?: boolean;
}

interface PlayerShot {
	x: number;
	y: number;
	vx: number;
	vy: number;
	dmg: number;
	focused: boolean;
	color: string;
	w: number;
	h: number;
	homing?: boolean;
	wavePhase?: number;
}

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	maxLife: number;
	r: number;
	color: string;
}

interface Star {
	x: number;
	y: number;
	speed: number;
	size: number;
	alpha: number;
}

type GameState = "ready" | "playing" | "paused" | "victory" | "gameover";

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D | null = null;
let rafId = 0;
let lastTs = 0;

let gameState: GameState = "ready";
let selectedCharId = "reimu";
$: selectedChar =
	CHARACTERS.find((c) => c.id === selectedCharId) ?? CHARACTERS[0];

const spriteImages = new Map<string, HTMLImageElement>();

let unlockedPassword = "";
let copied = false;

// UI reactive stats
let uiLives = 3;
let uiBombs = 3;
let uiGraze = 0;
let uiElapsed = 0;
let uiPhaseName = "通常弹幕「星尘涟漪」";
let autoFire = true;
let touchFocus = false;

// Internal mutable game state
const keys = new Set<string>();
let pointerActive = false;
let lastPointerX = 0;
let lastPointerY = 0;
let animTime = 0;

let player = {
	x: WIDTH / 2,
	y: HEIGHT - 96,
	lives: 3,
	bombs: 3,
	invuln: 0,
	fireCd: 0,
	bombFlash: 0,
	bombWaveR: 0,
	cutInTimer: 0,
	tilt: 0,
};

let boss = {
	x: WIDTH / 2,
	y: 136,
	hp: MAX_HP,
	phase: 1,
	phasePause: 0,
	angle: 0,
	t: 0,
	cd1: 0,
	cd2: 0,
	cd3: 0,
	hitFlash: 0,
};

let enemyBullets: Bullet[] = [];
let playerShots: PlayerShot[] = [];
let particles: Particle[] = [];
let stars: Star[] = [];
let elapsed = 0;
let graze = 0;
let bannerText = "";
let bannerTimer = 0;

function preloadSprites() {
	for (const ch of CHARACTERS) {
		const img = new Image();
		img.src = ch.sprite;
		spriteImages.set(ch.id, img);
	}
}

function initStars() {
	stars = [];
	for (let i = 0; i < 90; i++) {
		stars.push({
			x: Math.random() * WIDTH,
			y: Math.random() * HEIGHT,
			speed: 22 + Math.random() * 55,
			size: 0.8 + Math.random() * 2.0,
			alpha: 0.25 + Math.random() * 0.65,
		});
	}
}

function getPhaseName(phase: number): string {
	if (phase === 1) return "通常弹幕「星尘涟漪」";
	if (phase === 2) return "符卡「苍穹折光 · 交错星环」";
	return "终符「深海星轨 · 芙卡的回响」";
}

function showBanner(text: string, duration = 2.1) {
	bannerText = text;
	bannerTimer = duration;
}

function spawnParticles(
	x: number,
	y: number,
	color: string,
	count: number,
	speed = 135,
) {
	for (let i = 0; i < count; i++) {
		const a = Math.random() * Math.PI * 2;
		const sp = speed * (0.3 + Math.random() * 0.9);
		const life = 0.25 + Math.random() * 0.45;
		particles.push({
			x,
			y,
			vx: Math.cos(a) * sp,
			vy: Math.sin(a) * sp,
			life,
			maxLife: life,
			r: 1.5 + Math.random() * 2.6,
			color,
		});
	}
}

function clearBulletsWithParticles(
	centerX?: number,
	centerY?: number,
	radius?: number,
) {
	const kept: Bullet[] = [];
	for (const b of enemyBullets) {
		if (
			centerX !== undefined &&
			centerY !== undefined &&
			radius !== undefined
		) {
			const dx = b.x - centerX;
			const dy = b.y - centerY;
			if (dx * dx + dy * dy > radius * radius) {
				kept.push(b);
				continue;
			}
		}
		if (particles.length < 280) {
			spawnParticles(b.x, b.y, b.color, 2, 80);
		}
	}
	enemyBullets = kept;
}

function startBattle() {
	player = {
		x: WIDTH / 2,
		y: HEIGHT - 96,
		lives: 3,
		bombs: 3,
		invuln: 1.3,
		fireCd: 0,
		bombFlash: 0,
		bombWaveR: 0,
		cutInTimer: 0,
		tilt: 0,
	};
	boss = {
		x: WIDTH / 2,
		y: 136,
		hp: MAX_HP,
		phase: 1,
		phasePause: 0.75,
		angle: 0,
		t: 0,
		cd1: 0.3,
		cd2: 1.3,
		cd3: 1.9,
		hitFlash: 0,
	};
	enemyBullets = [];
	playerShots = [];
	particles = [];
	elapsed = 0;
	graze = 0;
	unlockedPassword = "";
	copied = false;
	uiLives = player.lives;
	uiBombs = player.bombs;
	uiGraze = 0;
	uiElapsed = 0;
	uiPhaseName = getPhaseName(1);
	showBanner(uiPhaseName, 2.0);
	gameState = "playing";
}

function backToSelect() {
	gameState = "ready";
	enemyBullets = [];
	playerShots = [];
	particles = [];
}

function triggerBomb() {
	if (gameState !== "playing") return;
	if (player.bombs <= 0 || player.bombFlash > 0.2) return;
	const ch = selectedChar;
	player.bombs -= 1;
	uiBombs = player.bombs;
	player.invuln = Math.max(player.invuln, 2.0);
	player.bombFlash = 0.85;
	player.bombWaveR = 14;
	player.cutInTimer = 1.35;
	clearBulletsWithParticles();
	spawnParticles(player.x, player.y, ch.accent, 34, 260);
	boss.hp = Math.max(1, boss.hp - 58);
	boss.hitFlash = 0.24;
	showBanner(`${ch.name} · ${ch.spellName}`, 1.5);
}

function togglePause() {
	if (gameState === "playing") {
		gameState = "paused";
	} else if (gameState === "paused") {
		gameState = "playing";
		lastTs = performance.now();
	}
}

function fireAimedFan(
	count: number,
	spreadRad: number,
	speed: number,
	color: string,
	kind: Bullet["kind"],
	r: number,
) {
	const base = Math.atan2(player.y - boss.y, player.x - boss.x);
	const half = (count - 1) / 2;
	for (let i = 0; i < count; i++) {
		const a = base + (i - half) * spreadRad;
		enemyBullets.push({
			x: boss.x,
			y: boss.y,
			vx: Math.cos(a) * speed,
			vy: Math.sin(a) * speed,
			r,
			color,
			kind,
		});
	}
}

function fireRing(
	count: number,
	angleOffset: number,
	speed: number,
	color: string,
	kind: Bullet["kind"],
	r: number,
) {
	for (let i = 0; i < count; i++) {
		const a = angleOffset + (i * Math.PI * 2) / count;
		enemyBullets.push({
			x: boss.x,
			y: boss.y,
			vx: Math.cos(a) * speed,
			vy: Math.sin(a) * speed,
			r,
			color,
			kind,
		});
	}
}

function firePlayerPattern(ch: CharacterDef, focused: boolean) {
	const c = ch.shotColor;
	const a = ch.accent;

	if (ch.id === "reimu") {
		// Center needles + homing amulets
		playerShots.push(
			{
				x: player.x - 6,
				y: player.y - 16,
				vx: 0,
				vy: -740,
				dmg: 2.8,
				focused,
				color: c,
				w: 4,
				h: 16,
			},
			{
				x: player.x + 6,
				y: player.y - 16,
				vx: 0,
				vy: -740,
				dmg: 2.8,
				focused,
				color: c,
				w: 4,
				h: 16,
			},
		);
		const spread = focused ? 18 : 95;
		playerShots.push(
			{
				x: player.x - 18,
				y: player.y - 6,
				vx: -spread,
				vy: -520,
				dmg: 1.65,
				focused,
				color: a,
				w: 5,
				h: 12,
				homing: true,
			},
			{
				x: player.x + 18,
				y: player.y - 6,
				vx: spread,
				vy: -520,
				dmg: 1.65,
				focused,
				color: a,
				w: 5,
				h: 12,
				homing: true,
			},
		);
	} else if (ch.id === "marisa") {
		// High-power laser/star beam
		if (focused) {
			playerShots.push(
				{
					x: player.x,
					y: player.y - 18,
					vx: 0,
					vy: -840,
					dmg: 5.2,
					focused: true,
					color: a,
					w: 7,
					h: 24,
				},
				{
					x: player.x - 12,
					y: player.y - 10,
					vx: 0,
					vy: -800,
					dmg: 2.2,
					focused: true,
					color: c,
					w: 4,
					h: 18,
				},
				{
					x: player.x + 12,
					y: player.y - 10,
					vx: 0,
					vy: -800,
					dmg: 2.2,
					focused: true,
					color: c,
					w: 4,
					h: 18,
				},
			);
		} else {
			playerShots.push(
				{
					x: player.x,
					y: player.y - 18,
					vx: 0,
					vy: -780,
					dmg: 3.6,
					focused: false,
					color: a,
					w: 6,
					h: 20,
				},
				{
					x: player.x - 14,
					y: player.y - 10,
					vx: -70,
					vy: -730,
					dmg: 2.3,
					focused: false,
					color: c,
					w: 4,
					h: 16,
				},
				{
					x: player.x + 14,
					y: player.y - 10,
					vx: 70,
					vy: -730,
					dmg: 2.3,
					focused: false,
					color: c,
					w: 4,
					h: 16,
				},
			);
		}
	} else if (ch.id === "sakuya") {
		// 5-way silver knives
		const angles = focused
			? [-0.07, -0.035, 0, 0.035, 0.07]
			: [-0.26, -0.13, 0, 0.13, 0.26];
		for (const ang of angles) {
			playerShots.push({
				x: player.x + Math.sin(ang) * 14,
				y: player.y - 14,
				vx: Math.sin(ang) * 760,
				vy: -Math.cos(ang) * 760,
				dmg: 1.65,
				focused,
				color: c,
				w: 3.5,
				h: 16,
			});
		}
	} else if (ch.id === "sanae") {
		// Wind stream + gentle homing stars
		playerShots.push(
			{
				x: player.x - 7,
				y: player.y - 16,
				vx: 0,
				vy: -730,
				dmg: 2.7,
				focused,
				color: c,
				w: 4.5,
				h: 16,
			},
			{
				x: player.x + 7,
				y: player.y - 16,
				vx: 0,
				vy: -730,
				dmg: 2.7,
				focused,
				color: c,
				w: 4.5,
				h: 16,
			},
			{
				x: player.x - 16,
				y: player.y - 6,
				vx: focused ? -25 : -110,
				vy: -580,
				dmg: 1.75,
				focused,
				color: a,
				w: 5,
				h: 13,
				homing: true,
			},
			{
				x: player.x + 16,
				y: player.y - 6,
				vx: focused ? 25 : 110,
				vy: -580,
				dmg: 1.75,
				focused,
				color: a,
				w: 5,
				h: 13,
				homing: true,
			},
		);
	} else if (ch.id === "youmu") {
		// Ultra-fast twin sword slashes
		const spread = focused ? 8 : 18;
		playerShots.push(
			{
				x: player.x - spread,
				y: player.y - 18,
				vx: 0,
				vy: -920,
				dmg: 3.3,
				focused,
				color: c,
				w: 4.5,
				h: 22,
			},
			{
				x: player.x + spread,
				y: player.y - 18,
				vx: 0,
				vy: -920,
				dmg: 3.3,
				focused,
				color: c,
				w: 4.5,
				h: 22,
			},
			{
				x: player.x,
				y: player.y - 22,
				vx: 0,
				vy: -860,
				dmg: 2.4,
				focused,
				color: a,
				w: 5,
				h: 18,
			},
		);
	} else if (ch.id === "reisen") {
		// Lunatic wave pulse shots
		const amp = focused ? 0.5 : 1.0;
		playerShots.push(
			{
				x: player.x,
				y: player.y - 16,
				vx: 0,
				vy: -760,
				dmg: 3.0,
				focused,
				color: a,
				w: 5,
				h: 18,
			},
			{
				x: player.x - 12,
				y: player.y - 10,
				vx: -35 * amp,
				vy: -720,
				dmg: 2.3,
				focused,
				color: c,
				w: 4.5,
				h: 15,
				wavePhase: animTime * 12,
			},
			{
				x: player.x + 12,
				y: player.y - 10,
				vx: 35 * amp,
				vy: -720,
				dmg: 2.3,
				focused,
				color: c,
				w: 4.5,
				h: 15,
				wavePhase: animTime * 12 + Math.PI,
			},
		);
	} else {
		// Alice: 4 synchronized doll cannons
		const offsets = focused ? [-18, -6, 6, 18] : [-32, -12, 12, 32];
		for (let i = 0; i < offsets.length; i++) {
			const ox = offsets[i];
			playerShots.push({
				x: player.x + ox,
				y: player.y - (i === 1 || i === 2 ? 16 : 8),
				vx: focused ? 0 : ox * 1.4,
				vy: -760,
				dmg: 2.25,
				focused,
				color: i % 2 === 0 ? a : c,
				w: 4,
				h: 17,
			});
		}
	}
}

function updateBossPatterns(dt: number) {
	boss.t += dt;
	if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);

	// Boss floating movement across wider 600px arena
	const targetX =
		WIDTH / 2 + Math.sin(boss.t * (0.85 + boss.phase * 0.16)) * 165;
	const targetY = 132 + Math.sin(boss.t * 1.55) * 20;
	boss.x += (targetX - boss.x) * Math.min(1, dt * 3.4);
	boss.y += (targetY - boss.y) * Math.min(1, dt * 3.4);

	if (boss.phasePause > 0) {
		boss.phasePause = Math.max(0, boss.phasePause - dt);
		return;
	}

	boss.cd1 -= dt;
	boss.cd2 -= dt;
	boss.cd3 -= dt;

	if (boss.phase === 1) {
		// Phase 1: 3-arm rotating spiral + 5-way aimed petal fan
		if (boss.cd1 <= 0) {
			boss.cd1 = 0.13;
			boss.angle += 0.25;
			for (let arm = 0; arm < 3; arm++) {
				const a = boss.angle + (arm * Math.PI * 2) / 3;
				enemyBullets.push({
					x: boss.x,
					y: boss.y,
					vx: Math.cos(a) * 158,
					vy: Math.sin(a) * 158,
					r: 4.8,
					color: "#38bdf8",
					kind: "orb",
				});
			}
		}
		if (boss.cd2 <= 0) {
			boss.cd2 = 1.75;
			fireAimedFan(5, 0.19, 205, "#f472b6", "petal", 4.6);
		}
	} else if (boss.phase === 2) {
		// Phase 2: Dual-layer counter-offset petal rings + golden big orbs + occasional sniper fan
		if (boss.cd1 <= 0) {
			boss.cd1 = 0.95;
			boss.angle += 0.21;
			fireRing(16, boss.angle, 156, "#c084fc", "petal", 4.7);
			fireRing(12, -boss.angle * 0.8, 122, "#38bdf8", "orb", 4.3);
		}
		if (boss.cd2 <= 0) {
			boss.cd2 = 2.05;
			fireAimedFan(5, 0.23, 124, "#fbbf24", "big", 8.5);
		}
		if (boss.cd3 <= 0) {
			boss.cd3 = 2.6;
			fireAimedFan(3, 0.14, 220, "#fb7185", "petal", 4.5);
		}
	} else {
		// Phase 3: Reversing 5-arm starlight stream + 16-bullet golden ring + 7-way crimson fan
		if (boss.cd1 <= 0) {
			boss.cd1 = 0.12;
			boss.angle += Math.sin(boss.t * 1.05) * 0.36;
			for (let arm = 0; arm < 5; arm++) {
				const a = boss.angle + (arm * Math.PI * 2) / 5;
				enemyBullets.push({
					x: boss.x,
					y: boss.y,
					vx: Math.cos(a) * 168,
					vy: Math.sin(a) * 168,
					r: 4.6,
					color: arm % 2 === 0 ? "#38bdf8" : "#e879f9",
					kind: "orb",
				});
			}
		}
		if (boss.cd2 <= 0) {
			boss.cd2 = 1.75;
			fireRing(16, boss.t * 0.65, 132, "#fbbf24", "petal", 4.9);
		}
		if (boss.cd3 <= 0) {
			boss.cd3 = 2.25;
			fireAimedFan(7, 0.17, 198, "#fb7185", "petal", 4.6);
		}
	}
}

function update(dt: number) {
	animTime += dt;

	// Background stars
	for (const s of stars) {
		s.y += s.speed * dt;
		if (s.y > HEIGHT) {
			s.y = -2;
			s.x = Math.random() * WIDTH;
		}
	}

	// Particles
	for (let i = particles.length - 1; i >= 0; i--) {
		const p = particles[i];
		p.x += p.vx * dt;
		p.y += p.vy * dt;
		p.life -= dt;
		if (p.life <= 0) {
			particles.splice(i, 1);
		}
	}

	if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
	if (player.cutInTimer > 0)
		player.cutInTimer = Math.max(0, player.cutInTimer - dt);

	if (gameState !== "playing") return;

	const ch = selectedChar;
	elapsed += dt;
	uiElapsed = Math.floor(elapsed);

	const focused = keys.has("ShiftLeft") || keys.has("ShiftRight") || touchFocus;
	const moveSpeed = focused ? ch.focusSpeed : ch.speed;

	let dx = 0;
	let dy = 0;
	if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
	if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
	if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
	if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

	// Smooth procedural lean/tilt based on horizontal movement
	const targetTilt = dx * 0.19;
	player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 12);

	if (dx !== 0 && dy !== 0) {
		const inv = 1 / Math.SQRT2;
		dx *= inv;
		dy *= inv;
	}

	player.x = Math.max(22, Math.min(WIDTH - 22, player.x + dx * moveSpeed * dt));
	player.y = Math.max(
		54,
		Math.min(HEIGHT - 26, player.y + dy * moveSpeed * dt),
	);

	if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
	if (player.bombFlash > 0) {
		player.bombFlash = Math.max(0, player.bombFlash - dt);
		player.bombWaveR += 820 * dt;
	}

	// Shooting
	player.fireCd -= dt;
	const firing = autoFire || keys.has("KeyZ") || keys.has("Space");
	if (firing && player.fireCd <= 0) {
		player.fireCd = ch.fireRate;
		firePlayerPattern(ch, focused);
	}

	// Update player shots & boss hit detection
	for (let i = playerShots.length - 1; i >= 0; i--) {
		const s = playerShots[i];
		if (s.homing) {
			const toBossX = boss.x - s.x;
			const toBossY = boss.y - s.y;
			const len = Math.hypot(toBossX, toBossY) || 1;
			s.vx += (toBossX / len) * 1450 * dt;
			s.vy += (toBossY / len) * 1450 * dt;
			const sp = Math.hypot(s.vx, s.vy);
			if (sp > 680) {
				s.vx = (s.vx / sp) * 680;
				s.vy = (s.vy / sp) * 680;
			}
		}
		if (s.wavePhase !== undefined) {
			s.wavePhase += dt * 18;
			s.x += Math.sin(s.wavePhase) * 165 * dt;
		}
		s.x += s.vx * dt;
		s.y += s.vy * dt;
		if (s.y < -25 || s.x < -25 || s.x > WIDTH + 25) {
			playerShots.splice(i, 1);
			continue;
		}
		const bdx = s.x - boss.x;
		const bdy = s.y - boss.y;
		if (bdx * bdx + bdy * bdy <= 34 * 34) {
			boss.hp = Math.max(0, boss.hp - s.dmg);
			boss.hitFlash = 0.07;
			if (particles.length < 240) {
				spawnParticles(s.x, s.y, s.color, 1, 85);
			}
			playerShots.splice(i, 1);
		}
	}

	// Check phase transitions or victory
	if (boss.hp <= 0) {
		clearBulletsWithParticles();
		spawnParticles(boss.x, boss.y, "#38bdf8", 55, 280);
		spawnParticles(boss.x, boss.y, "#f472b6", 40, 230);
		unlockedPassword = decodeEggPassword();
		gameState = "victory";
		return;
	}
	if (boss.phase === 1 && boss.hp <= MAX_HP * 0.68) {
		boss.phase = 2;
		boss.phasePause = 1.2;
		boss.cd1 = 0.45;
		boss.cd2 = 1.3;
		boss.cd3 = 2.0;
		uiPhaseName = getPhaseName(2);
		clearBulletsWithParticles();
		spawnParticles(boss.x, boss.y, "#c084fc", 34, 210);
		showBanner(`SPELL CARD! ${uiPhaseName}`, 2.2);
	} else if (boss.phase === 2 && boss.hp <= MAX_HP * 0.34) {
		boss.phase = 3;
		boss.phasePause = 1.3;
		boss.cd1 = 0.35;
		boss.cd2 = 1.15;
		boss.cd3 = 1.85;
		uiPhaseName = getPhaseName(3);
		clearBulletsWithParticles();
		spawnParticles(boss.x, boss.y, "#fb7185", 40, 230);
		showBanner(`FINAL SPELL! ${uiPhaseName}`, 2.4);
	}

	updateBossPatterns(dt);

	// Update enemy bullets & collision / graze
	for (let i = enemyBullets.length - 1; i >= 0; i--) {
		const b = enemyBullets[i];
		b.x += b.vx * dt;
		b.y += b.vy * dt;

		if (b.x < -36 || b.x > WIDTH + 36 || b.y < -36 || b.y > HEIGHT + 36) {
			enemyBullets.splice(i, 1);
			continue;
		}

		const pdx = b.x - player.x;
		const pdy = b.y - player.y;
		const distSq = pdx * pdx + pdy * pdy;
		const hitR = PLAYER_HITBOX_R + b.r * 0.74;

		if (
			!b.grazed &&
			distSq <= (GRAZE_R + b.r) * (GRAZE_R + b.r) &&
			distSq > hitR * hitR
		) {
			b.grazed = true;
			graze += 1;
			uiGraze = graze;
			spawnParticles(player.x, player.y, "#ffffff", 2, 95);
		}

		if (player.invuln <= 0 && distSq <= hitR * hitR) {
			player.lives -= 1;
			uiLives = player.lives;
			player.invuln = 2.1;
			spawnParticles(player.x, player.y, "#fb7185", 28, 200);
			clearBulletsWithParticles(player.x, player.y, 175);
			if (player.lives <= 0) {
				gameState = "gameover";
				return;
			}
			break;
		}
	}
}

function draw() {
	if (!ctx) return;

	// Deep sea night sky background
	const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
	grad.addColorStop(0, "#06091a");
	grad.addColorStop(0.55, "#0c1433");
	grad.addColorStop(1, "#111c45");
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, WIDTH, HEIGHT);

	// Starfield
	for (const s of stars) {
		ctx.fillStyle = `rgba(191, 219, 254, ${s.alpha})`;
		ctx.beginPath();
		ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
		ctx.fill();
	}

	const ch = selectedChar;

	// Bomb shockwave
	if (player.bombFlash > 0) {
		ctx.save();
		ctx.strokeStyle = ch.accent;
		ctx.globalAlpha = Math.min(1, player.bombFlash);
		ctx.lineWidth = 5;
		ctx.beginPath();
		ctx.arc(player.x, player.y, player.bombWaveR, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();
	}

	// Boss magic circle & emblem
	if (gameState !== "victory") {
		ctx.save();
		ctx.translate(boss.x, boss.y);
		ctx.rotate(boss.t * (boss.phase === 3 ? -1.2 : 0.75));
		ctx.strokeStyle =
			boss.phase === 1
				? "rgba(56, 189, 248, 0.34)"
				: boss.phase === 2
					? "rgba(192, 132, 252, 0.42)"
					: "rgba(251, 113, 133, 0.48)";
		ctx.lineWidth = 1.6;
		ctx.beginPath();
		ctx.arc(0, 0, 52, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		for (let i = 0; i < 6; i++) {
			const a = (i * Math.PI) / 3;
			const x = Math.cos(a) * 52;
			const y = Math.sin(a) * 52;
			if (i === 0) ctx.moveTo(x, y);
			else ctx.lineTo(x, y);
		}
		ctx.closePath();
		ctx.stroke();
		ctx.restore();

		ctx.save();
		ctx.translate(boss.x, boss.y);
		const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 38);
		glow.addColorStop(0, boss.hitFlash > 0 ? "#ffffff" : "#e0f2fe");
		glow.addColorStop(0.5, boss.phase === 3 ? "#f472b6" : "#38bdf8");
		glow.addColorStop(1, "rgba(56, 189, 248, 0)");
		ctx.fillStyle = glow;
		ctx.beginPath();
		ctx.arc(0, 0, 38, 0, Math.PI * 2);
		ctx.fill();

		ctx.fillStyle = boss.hitFlash > 0 ? "#ffffff" : "#f8fafc";
		ctx.beginPath();
		ctx.moveTo(0, -21);
		ctx.lineTo(16, 0);
		ctx.lineTo(0, 21);
		ctx.lineTo(-16, 0);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	// Player shots
	for (const s of playerShots) {
		ctx.fillStyle = s.color;
		ctx.globalAlpha = s.focused ? 0.92 : 0.78;
		ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
	}
	ctx.globalAlpha = 1;

	// Player animated character sprite + aura + orbiting options + hitbox
	const focused = keys.has("ShiftLeft") || keys.has("ShiftRight") || touchFocus;
	const blinkSkip =
		player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0;
	if (!blinkSkip && gameState !== "gameover") {
		ctx.save();
		ctx.translate(player.x, player.y);

		// Rotating focus/character aura
		ctx.save();
		ctx.rotate(animTime * (focused ? 2.4 : 1.1));
		ctx.strokeStyle = ch.accent;
		ctx.globalAlpha = focused ? 0.55 : 0.25;
		ctx.lineWidth = 1.5;
		ctx.setLineDash([6, 6]);
		ctx.beginPath();
		ctx.arc(0, 0, focused ? 24 : 30, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();

		// Orbiting options (2 or 4 depending on character)
		const optSpread = focused ? 19 : 34;
		for (let i = 0; i < ch.optionCount; i++) {
			const side = i % 2 === 0 ? -1 : 1;
			const tier = Math.floor(i / 2);
			const ox = side * (optSpread + tier * 14);
			const oy =
				(focused ? -10 : 6) + tier * 10 + Math.sin(animTime * 6 + i * 1.6) * 3;
			ctx.fillStyle = ch.accent;
			ctx.beginPath();
			ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#ffffff";
			ctx.beginPath();
			ctx.arc(ox, oy, 2.0, 0, Math.PI * 2);
			ctx.fill();
		}

		// Character sprite with procedural hover + breathing + movement tilt
		const bobY = Math.sin(animTime * 5.2) * 2.8;
		const breathY = 1 + Math.sin(animTime * 5.2) * 0.038;
		const breathX = 1 - Math.sin(animTime * 5.2) * 0.025;
		const img = spriteImages.get(ch.id);

		ctx.save();
		ctx.translate(0, bobY);
		ctx.rotate(player.tilt);
		ctx.scale(breathX, breathY);

		if (img?.complete && img.naturalWidth > 0) {
			const targetH = 54;
			const targetW = (img.naturalWidth / img.naturalHeight) * targetH;
			ctx.shadowColor = ch.accent;
			ctx.shadowBlur = focused ? 14 : 8;
			ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
			ctx.shadowBlur = 0;
		} else {
			ctx.fillStyle = "#e0f2fe";
			ctx.beginPath();
			ctx.moveTo(0, -15);
			ctx.lineTo(12, 11);
			ctx.lineTo(0, 6);
			ctx.lineTo(-12, 11);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();

		// Precise Touhou hitbox dot drawn on top so it's always crystal-clear
		ctx.fillStyle = focused ? "#ef4444" : "rgba(239, 68, 68, 0.55)";
		ctx.beginPath();
		ctx.arc(0, 0, PLAYER_HITBOX_R + 1.8, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = "#ffffff";
		ctx.beginPath();
		ctx.arc(0, 0, PLAYER_HITBOX_R - 0.6, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}

	// Enemy bullets
	for (const b of enemyBullets) {
		ctx.save();
		ctx.translate(b.x, b.y);
		if (b.kind === "petal") {
			const ang = Math.atan2(b.vy, b.vx);
			ctx.rotate(ang);
			ctx.fillStyle = b.color;
			ctx.beginPath();
			ctx.ellipse(0, 0, b.r * 1.75, b.r * 0.88, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#ffffff";
			ctx.beginPath();
			ctx.ellipse(0, 0, b.r * 1.0, b.r * 0.42, 0, 0, Math.PI * 2);
			ctx.fill();
		} else {
			ctx.fillStyle = b.color;
			ctx.beginPath();
			ctx.arc(0, 0, b.r + 1.5, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#ffffff";
			ctx.beginPath();
			ctx.arc(0, 0, b.r * 0.58, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
	}

	// Particles
	for (const p of particles) {
		const alpha = Math.max(0, p.life / p.maxLife);
		ctx.globalAlpha = alpha;
		ctx.fillStyle = p.color;
		ctx.beginPath();
		ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.globalAlpha = 1;

	// Spell Card Bomb Cut-in (Touhou-style character portrait slide-in!)
	if (player.cutInTimer > 0) {
		const img = spriteImages.get(ch.id);
		const progress = 1 - player.cutInTimer / 1.35;
		const alpha =
			progress < 0.2
				? (progress / 0.2) * 0.72
				: progress > 0.75
					? ((1 - progress) / 0.25) * 0.72
					: 0.72;
		const slideX = WIDTH - 180 + Math.max(0, 0.25 - progress) ** 2 * 500;
		if (img?.complete && img.naturalWidth > 0) {
			ctx.save();
			ctx.globalAlpha = alpha;
			const h = 230;
			const w = (img.naturalWidth / img.naturalHeight) * h;
			ctx.drawImage(img, slideX - w * 0.3, HEIGHT * 0.34, w, h);
			ctx.restore();
		}
	}

	// Top Boss HP Bar
	const barX = 28;
	const barY = 18;
	const barW = WIDTH - 56;
	const barH = 9;
	ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
	ctx.fillRect(barX, barY, barW, barH);

	const hpRatio = Math.max(0, boss.hp / MAX_HP);
	const hpGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
	hpGrad.addColorStop(0, "#fb7185");
	hpGrad.addColorStop(0.5, "#c084fc");
	hpGrad.addColorStop(1, "#38bdf8");
	ctx.fillStyle = hpGrad;
	ctx.fillRect(barX, barY, barW * hpRatio, barH);

	// Phase markers
	ctx.fillStyle = "#06091a";
	ctx.fillRect(barX + barW * 0.34 - 1, barY, 2, barH);
	ctx.fillRect(barX + barW * 0.68 - 1, barY, 2, barH);

	// Boss title
	ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
	ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
	ctx.fillText("BOSS: 星海守望者 · Fucalos Phantom", barX, barY + 26);

	// Spell card banner announcement
	if (bannerTimer > 0 && gameState === "playing") {
		const alpha = Math.min(1, bannerTimer * 1.5);
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.fillStyle = "rgba(15, 23, 42, 0.76)";
		ctx.fillRect(0, HEIGHT * 0.35 - 22, WIDTH, 44);
		ctx.fillStyle = "#e0f2fe";
		ctx.font = "700 17px system-ui, sans-serif";
		ctx.textAlign = "center";
		ctx.fillText(bannerText, WIDTH / 2, HEIGHT * 0.35 + 6);
		ctx.restore();
		ctx.textAlign = "left";
	}
}

function loop(ts: number) {
	if (!lastTs) lastTs = ts;
	const dt = Math.min(0.05, (ts - lastTs) / 1000);
	lastTs = ts;
	update(dt);
	draw();
	rafId = requestAnimationFrame(loop);
}

function handleKeyDown(e: KeyboardEvent) {
	const gameKeys = [
		"ArrowUp",
		"ArrowDown",
		"ArrowLeft",
		"ArrowRight",
		"Space",
		"KeyW",
		"KeyA",
		"KeyS",
		"KeyD",
		"KeyX",
		"KeyZ",
		"KeyP",
		"KeyR",
		"ShiftLeft",
		"ShiftRight",
		"Escape",
	];
	if (gameKeys.includes(e.code) && gameState === "playing") {
		e.preventDefault();
	}
	keys.add(e.code);
	if (e.code === "KeyX") triggerBomb();
	if (e.code === "KeyP" || e.code === "Escape") togglePause();
	if (e.code === "Enter" && gameState === "ready") {
		e.preventDefault();
		startBattle();
	}
	if (
		e.code === "KeyR" &&
		(gameState === "gameover" || gameState === "victory")
	) {
		startBattle();
	}
}

function handleKeyUp(e: KeyboardEvent) {
	keys.delete(e.code);
}

function handlePointerDown(e: PointerEvent) {
	if (gameState !== "playing") return;
	pointerActive = true;
	lastPointerX = e.clientX;
	lastPointerY = e.clientY;
	(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}

function handlePointerMove(e: PointerEvent) {
	if (!pointerActive || gameState !== "playing" || !canvas) return;
	const rect = canvas.getBoundingClientRect();
	const scaleX = WIDTH / rect.width;
	const scaleY = HEIGHT / rect.height;
	const factor = touchFocus ? 0.55 : 1.08;
	const moveDx = (e.clientX - lastPointerX) * scaleX * factor;
	const moveDy = (e.clientY - lastPointerY) * scaleY * factor;
	player.x = Math.max(22, Math.min(WIDTH - 22, player.x + moveDx));
	player.y = Math.max(54, Math.min(HEIGHT - 26, player.y + moveDy));
	player.tilt = Math.max(-0.22, Math.min(0.22, moveDx * 0.03));
	lastPointerX = e.clientX;
	lastPointerY = e.clientY;
}

function handlePointerUp() {
	pointerActive = false;
}

async function copyPassword() {
	if (!unlockedPassword) return;
	try {
		await navigator.clipboard.writeText(unlockedPassword);
		copied = true;
		setTimeout(() => {
			copied = false;
		}, 1800);
	} catch {
		copied = false;
	}
}

onMount(() => {
	preloadSprites();
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = WIDTH * dpr;
	canvas.height = HEIGHT * dpr;
	ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.scale(dpr, dpr);
	}
	initStars();
	window.addEventListener("keydown", handleKeyDown);
	window.addEventListener("keyup", handleKeyUp);
	lastTs = performance.now();
	rafId = requestAnimationFrame(loop);
});

onDestroy(() => {
	if (rafId) cancelAnimationFrame(rafId);
	if (typeof window !== "undefined") {
		window.removeEventListener("keydown", handleKeyDown);
		window.removeEventListener("keyup", handleKeyUp);
	}
});
</script>

{#if gameState === "ready"}
	<!-- Pre-Battle Setup: Prominent Keybind Guide + Character Selection -->
	<div class="space-y-6">
		<!-- Prominent Keybind Banner -->
		<div class="rounded-2xl p-5 bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-purple-500/15 border border-sky-400/35 shadow-sm">
			<div class="flex flex-wrap items-center justify-between gap-2 mb-3">
				<div class="flex items-center gap-2">
					<span class="inline-flex h-2.5 w-2.5 rounded-full bg-sky-400 animate-pulse"></span>
					<h2 class="text-base font-bold text-black/90 dark:text-white/95">
						战前必读 · 键位操作提示
					</h2>
				</div>
				<span class="text-xs font-mono text-black/55 dark:text-white/60">
					难度：中等偏上 · 3 残机 / 3 符卡
				</span>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/60 border border-black/10 dark:border-white/10">
					<div class="flex items-center gap-1.5 mb-1.5 flex-wrap">
						<kbd class="keycap">W</kbd><kbd class="keycap">A</kbd><kbd class="keycap">S</kbd><kbd class="keycap">D</kbd>
						<span class="text-xs text-black/45 dark:text-white/45">或</span>
						<kbd class="keycap">↑↓←→</kbd>
					</div>
					<div class="font-semibold text-black/85 dark:text-white/90 text-xs">移动自机</div>
					<div class="text-[11px] text-black/55 dark:text-white/55">手机/鼠标也可直接拖拽画面</div>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/60 border border-black/10 dark:border-white/10">
					<div class="flex items-center gap-1.5 mb-1.5">
						<kbd class="keycap px-2.5">Shift</kbd>
					</div>
					<div class="font-semibold text-rose-600 dark:text-rose-300 text-xs">低速聚焦模式（核心！）</div>
					<div class="text-[11px] text-black/55 dark:text-white/55">减速微调 + 高亮中心红白判定点</div>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/60 border border-black/10 dark:border-white/10">
					<div class="flex items-center gap-1.5 mb-1.5">
						<kbd class="keycap px-2.5">X</kbd>
					</div>
					<div class="font-semibold text-sky-600 dark:text-sky-300 text-xs">释放符卡清屏 (Bomb)</div>
					<div class="text-[11px] text-black/55 dark:text-white/55">危急时刻消除全屏弹幕 + 短暂无敌</div>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/60 border border-black/10 dark:border-white/10">
					<div class="flex items-center gap-1.5 mb-1.5">
						<kbd class="keycap">Z</kbd>
						<span class="text-xs text-black/45 dark:text-white/45">/</span>
						<kbd class="keycap">P</kbd>
					</div>
					<div class="font-semibold text-black/85 dark:text-white/90 text-xs">射击（默认自动连射）/ 暂停</div>
					<div class="text-[11px] text-black/55 dark:text-white/55">只需专注躲避弹幕即可持续输出</div>
				</div>
			</div>
		</div>

		<!-- Character Selection Grid -->
		<div>
			<div class="flex items-baseline justify-between mb-3">
				<h2 class="text-base font-bold text-black/90 dark:text-white/95">
					选择出战角色（7 位可选）
				</h2>
				<span class="text-xs text-black/55 dark:text-white/55">
					每位角色拥有独立弹幕风格、动态立绘与专属清屏符卡
				</span>
			</div>

			<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
				{#each CHARACTERS as ch}
					{@const isSelected = ch.id === selectedCharId}
					<button
						type="button"
						on:click={() => (selectedCharId = ch.id)}
						class="group relative rounded-xl p-3 text-left transition-all border {isSelected
							? 'bg-slate-900/90 text-white border-[var(--primary)] ring-2 ring-[var(--primary)]/50 shadow-lg -translate-y-0.5'
							: 'bg-black/5 dark:bg-white/5 text-black/85 dark:text-white/85 border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 hover:-translate-y-0.5'}"
					>
						{#if isSelected}
							<span class="absolute top-2 right-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--primary)] text-white">
								已选
							</span>
						{/if}
						<div class="h-24 flex items-center justify-center mb-2 overflow-visible">
							<img
								src={ch.sprite}
								alt={ch.name}
								class="max-h-24 max-w-full object-contain drop-shadow-md transition-transform duration-300 {isSelected ? 'char-float scale-105' : 'group-hover:scale-105'}"
							/>
						</div>
						<div class="font-bold text-sm truncate">{ch.name}</div>
						<div class="text-[11px] opacity-70 truncate">{ch.title}</div>
						<div class="mt-1.5 text-[11px] font-mono truncate" style="color: {ch.accent}">
							{ch.trait}
						</div>
					</button>
				{/each}
			</div>
		</div>

		<!-- Launch Bar -->
		<div class="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
			<div class="flex items-center gap-3">
				<img
					src={selectedChar.sprite}
					alt={selectedChar.name}
					class="w-12 h-12 object-contain char-float shrink-0"
				/>
				<div>
					<div class="text-sm font-bold text-black/90 dark:text-white/95">
						当前出战：{selectedChar.name}
						<span class="font-normal text-xs opacity-65 ml-1">({selectedChar.spellName})</span>
					</div>
					<div class="text-xs text-black/60 dark:text-white/60">
						特色：{selectedChar.trait} · 击破 Boss 全部 3 个符卡阶段即可获得解压密码
					</div>
				</div>
			</div>

			<button
				type="button"
				on:click={startBattle}
				class="w-full sm:w-auto px-8 py-3 rounded-xl bg-[var(--primary)] text-white font-bold text-base shadow-lg hover:brightness-110 active:scale-95 transition shrink-0"
			>
				开始挑战 (Enter)
			</button>
		</div>
	</div>
{/if}

<!-- Battle Stage (kept mounted so canvas ref stays alive) -->
<div class={gameState === "ready" ? "hidden" : "flex flex-col xl:flex-row gap-6 items-start justify-center"}>
	<!-- Enlarged Canvas Area -->
	<div class="relative w-full max-w-[600px] mx-auto xl:mx-0 select-none">
		<canvas
			bind:this={canvas}
			on:pointerdown={handlePointerDown}
			on:pointermove={handlePointerMove}
			on:pointerup={handlePointerUp}
			on:pointercancel={handlePointerUp}
			class="w-full aspect-[5/6] rounded-xl shadow-xl border border-white/15 touch-none block bg-[#06091a]"
		></canvas>

		{#if gameState === "paused"}
			<div class="absolute inset-0 rounded-xl bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white">
				<h3 class="text-2xl font-bold mb-4">战斗暂停</h3>
				<div class="flex flex-wrap justify-center gap-3">
					<button
						type="button"
						on:click={togglePause}
						class="px-5 py-2.5 rounded-lg bg-[var(--primary)] text-white font-semibold hover:brightness-110 transition"
					>
						继续战斗 (P)
					</button>
					<button
						type="button"
						on:click={startBattle}
						class="px-5 py-2.5 rounded-lg bg-white/15 text-white font-medium hover:bg-white/25 transition"
					>
						重新开始
					</button>
					<button
						type="button"
						on:click={backToSelect}
						class="px-5 py-2.5 rounded-lg bg-white/10 text-white/85 font-medium hover:bg-white/20 transition"
					>
						更换角色
					</button>
				</div>
			</div>
		{:else if gameState === "gameover"}
			<div class="absolute inset-0 rounded-xl bg-slate-950/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white">
				<div class="text-xs font-mono text-rose-300 mb-1">SIGNAL LOST</div>
				<h3 class="text-2xl font-bold mb-2">满身疮痍</h3>
				<p class="text-sm text-white/75 mb-5 max-w-sm">
					善用 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono text-xs">Shift</kbd> 低速精调与 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono text-xs">X</kbd> 符卡清屏，也可以换一位不同弹幕风格的角色试试！
				</p>
				<div class="flex flex-wrap justify-center gap-3">
					<button
						type="button"
						on:click={startBattle}
						class="px-6 py-2.5 rounded-lg bg-[var(--primary)] text-white font-semibold hover:brightness-110 active:scale-95 transition"
					>
						重新挑战 (R)
					</button>
					<button
						type="button"
						on:click={backToSelect}
						class="px-5 py-2.5 rounded-lg bg-white/15 text-white font-medium hover:bg-white/25 transition"
					>
						更换角色
					</button>
				</div>
			</div>
		{:else if gameState === "victory"}
			<div class="absolute inset-0 rounded-xl bg-slate-950/88 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white">
				<div class="text-xs font-mono tracking-widest text-emerald-300 mb-1">STAGE 2 CLEARED!</div>
				<h3 class="text-2xl font-bold mb-1">弹幕试炼通关</h3>
				<p class="text-xs text-white/75 mb-4">
					出战角色：{selectedChar.name} · 用时 {uiElapsed}s · 剩余残机 {uiLives} · 擦弹 {uiGraze} 次
				</p>

				<div class="w-full max-w-sm rounded-xl bg-white/10 border border-white/20 p-4 mb-4">
					<div class="text-xs text-sky-200 mb-1.5">压缩包解压密码</div>
					<div class="font-mono text-lg font-bold tracking-wide text-amber-300 break-all select-all">
						{unlockedPassword}
					</div>
					<button
						type="button"
						on:click={copyPassword}
						class="mt-3 w-full py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition"
					>
						{copied ? "已复制到剪贴板 ✓" : "一键复制密码"}
					</button>
				</div>

				<p class="text-xs text-white/75 max-w-sm leading-relaxed mb-4">
					去 <a href="/gallery/" class="underline text-sky-300 hover:text-sky-200">图集页</a> 找到线索指向的彩蛋图片，点击下载「原图」即可同时获取加密压缩包。
				</p>

				<div class="flex gap-3">
					<button
						type="button"
						on:click={startBattle}
						class="px-5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-sm font-medium transition"
					>
						再玩一次
					</button>
					<button
						type="button"
						on:click={backToSelect}
						class="px-5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-medium transition"
					>
						换角色重玩
					</button>
				</div>
			</div>
		{/if}
	</div>

	<!-- Right Side HUD & Quick Controls -->
	<div class="w-full xl:w-72 space-y-4">
		<!-- Selected Character Card -->
		<div class="rounded-xl p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 flex items-center gap-3">
			<img
				src={selectedChar.sprite}
				alt={selectedChar.name}
				class="w-14 h-14 object-contain char-float shrink-0"
			/>
			<div class="min-w-0">
				<div class="font-bold text-sm text-black/90 dark:text-white/95 truncate">
					{selectedChar.name}
				</div>
				<div class="text-xs text-black/55 dark:text-white/55 truncate">
					{selectedChar.spellName}
				</div>
				<div class="text-[11px] font-mono mt-0.5 truncate" style="color: {selectedChar.accent}">
					{selectedChar.trait}
				</div>
			</div>
		</div>

		<!-- Live Stats -->
		<div class="rounded-xl p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2.5 text-sm">
			<div class="font-bold text-black/85 dark:text-white/90">战斗状态</div>
			<div class="flex justify-between text-black/70 dark:text-white/75">
				<span>残机 (Lives)</span>
				<span class="font-mono text-rose-500">{"♥".repeat(Math.max(0, uiLives)) || "0"}</span>
			</div>
			<div class="flex justify-between text-black/70 dark:text-white/75">
				<span>符卡 (Bomb)</span>
				<span class="font-mono text-sky-500">{"★".repeat(Math.max(0, uiBombs)) || "0"}</span>
			</div>
			<div class="flex justify-between text-black/70 dark:text-white/75">
				<span>擦弹 (Graze)</span>
				<span class="font-mono">{uiGraze}</span>
			</div>
			<div class="flex justify-between text-black/70 dark:text-white/75">
				<span>用时</span>
				<span class="font-mono">{uiElapsed}s</span>
			</div>
			<div class="pt-2 border-t border-black/10 dark:border-white/10 text-xs text-black/55 dark:text-white/55">
				当前阶段：{uiPhaseName}
			</div>
		</div>

		<!-- Action Buttons -->
		<div class="grid grid-cols-2 gap-2">
			<button
				type="button"
				on:click={triggerBomb}
				disabled={gameState !== "playing" || uiBombs <= 0}
				class="py-2.5 px-3 rounded-lg text-xs font-semibold bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 hover:bg-sky-500/30 disabled:opacity-40 transition"
			>
				释放清屏 (X)
			</button>
			<button
				type="button"
				on:click={() => (touchFocus = !touchFocus)}
				class="py-2.5 px-3 rounded-lg text-xs font-semibold border transition {touchFocus
					? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/40'
					: 'bg-black/5 dark:bg-white/5 text-black/70 dark:text-white/70 border-black/10 dark:border-white/10'}"
			>
				低速模式：{touchFocus ? "开" : "关"}
			</button>
			<button
				type="button"
				on:click={() => (autoFire = !autoFire)}
				class="py-2 px-3 rounded-lg text-xs font-medium bg-black/5 dark:bg-white/5 text-black/70 dark:text-white/70 border border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 transition"
			>
				自动连射：{autoFire ? "开" : "关"}
			</button>
			<button
				type="button"
				on:click={togglePause}
				disabled={gameState !== "playing" && gameState !== "paused"}
				class="py-2 px-3 rounded-lg text-xs font-medium bg-black/5 dark:bg-white/5 text-black/70 dark:text-white/70 border border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-40 transition"
			>
				{gameState === "paused" ? "继续 (P)" : "暂停 (P)"}
			</button>
			<button
				type="button"
				on:click={backToSelect}
				class="col-span-2 py-2 px-3 rounded-lg text-xs font-medium bg-black/5 dark:bg-white/5 text-black/70 dark:text-white/70 border border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 transition"
			>
				返回角色选择与键位说明
			</button>
		</div>

		<!-- Compact Keybind Reminder -->
		<div class="rounded-xl p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs text-black/65 dark:text-white/65 space-y-1.5 leading-relaxed">
			<div class="font-bold text-black/80 dark:text-white/85 mb-1">快捷操作</div>
			<p><span class="font-mono font-semibold">WASD / 方向键</span>：移动（触屏/鼠标可拖动）</p>
			<p><span class="font-mono font-semibold">Shift</span>：低速聚焦 + 显示精确判定点</p>
			<p><span class="font-mono font-semibold">X</span>：释放角色专属符卡清屏</p>
			<p><span class="font-mono font-semibold">P / Esc</span>：暂停</p>
		</div>
	</div>
</div>

<style>
	.keycap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.5rem;
		padding: 0.125rem 0.4rem;
		border-radius: 0.375rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.75rem;
		font-weight: 700;
		background: rgba(15, 23, 42, 0.08);
		border: 1px solid rgba(15, 23, 42, 0.2);
		box-shadow: 0 2px 0 rgba(15, 23, 42, 0.18);
	}
	:global(.dark) .keycap {
		background: rgba(255, 255, 255, 0.14);
		border-color: rgba(255, 255, 255, 0.25);
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
		color: #f8fafc;
	}
	@keyframes charFloat {
		0%, 100% {
			transform: translateY(0px);
		}
		50% {
			transform: translateY(-5px);
		}
	}
	.char-float {
		animation: charFloat 2.4s ease-in-out infinite;
	}
</style>
