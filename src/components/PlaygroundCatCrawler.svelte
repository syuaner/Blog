<script lang="ts">
import { onDestroy, onMount } from "svelte";

let mounted = false;
let dialogOpen = false;

// 绕可视区域四边（顶栏下方、左右边缘、底部任务栏上方）平滑平移状态
let posX = 120;
let posY = 0;
let rotDeg = 0;
let bobY = 0;

let rafId = 0;
let lastTs = 0;
let dist = 120;
let animTime = 0;
let currentAngle = 0;

const EDGE_PAD = 54;
const SPEED_PX_PER_SEC = 155;

function getTopBound(): number {
	const bar =
		document.querySelector("#navbar .acrylic-bar") ??
		document.getElementById("navbar");
	if (bar) {
		const rect = bar.getBoundingClientRect();
		if (rect.bottom > 0 && rect.bottom < window.innerHeight * 0.3) {
			return Math.round(rect.bottom);
		}
	}
	return 68;
}

function normalizeAngleDiff(target: number, current: number): number {
	let diff = ((target - current + 540) % 360) - 180;
	if (diff < -180) diff += 360;
	return diff;
}

function updatePosition(dt: number) {
	const w = window.innerWidth;
	const h = window.innerHeight;
	const topY = getTopBound();
	const spanX = Math.max(120, w - EDGE_PAD * 2);
	const spanY = Math.max(120, h - topY - EDGE_PAD * 2);
	const perimeter = (spanX + spanY) * 2;

	animTime += dt;

	if (!dialogOpen) {
		// 匀速平移绕圈（轻微探头律动，始终紧贴边缘不留缝隙）
		dist = (dist + SPEED_PX_PER_SEC * dt) % perimeter;
		bobY = Math.abs(Math.sin(animTime * 6.5)) * 4;
	} else {
		bobY = 0;
	}

	let targetX = EDGE_PAD;
	let targetY = h;
	let targetAngle = 0;

	if (dist < spanX) {
		// 1. 底边（紧贴 Windows 任务栏上方）：面朝左，从右向左平移
		targetX = w - EDGE_PAD - dist;
		targetY = h;
		targetAngle = 0;
	} else if (dist < spanX + spanY) {
		// 2. 左边（紧贴显示器左边缘）：旋转 90° 面朝上，从下向上平移
		const d = dist - spanX;
		targetX = 0;
		targetY = h - EDGE_PAD - d;
		targetAngle = 90;
	} else if (dist < spanX * 2 + spanY) {
		// 3. 顶边（紧贴【芙卡的小站】顶栏正下方）：旋转 180° 面朝右，从左向右平移
		const d = dist - (spanX + spanY);
		targetX = EDGE_PAD + d;
		targetY = topY;
		targetAngle = 180;
	} else {
		// 4. 右边（紧贴显示器右边缘）：旋转 -90° 面朝下，从上向下平移
		const d = dist - (spanX * 2 + spanY);
		targetX = w;
		targetY = topY + EDGE_PAD + d;
		targetAngle = -90;
	}

	posX = targetX;
	posY = targetY;

	// 拐角平滑旋转过渡
	const diff = normalizeAngleDiff(targetAngle, currentAngle);
	currentAngle += diff * Math.min(1, dt * 12);
	rotDeg = currentAngle;
}

function loop(ts: number) {
	if (!lastTs) lastTs = ts;
	const dt = Math.min(0.05, (ts - lastTs) / 1000);
	lastTs = ts;
	updatePosition(dt);
	rafId = requestAnimationFrame(loop);
}

function handleCatClick() {
	dialogOpen = true;
}

function resumeCrawling() {
	dialogOpen = false;
}

function handleKeyDown(e: KeyboardEvent) {
	if (e.key === "Escape" && dialogOpen) {
		dialogOpen = false;
	}
}

onMount(() => {
	mounted = true;
	dist = Math.min(160, window.innerWidth * 0.25);
	updatePosition(0.016);
	window.addEventListener("keydown", handleKeyDown);
	lastTs = performance.now();
	rafId = requestAnimationFrame(loop);
});

onDestroy(() => {
	if (rafId) cancelAnimationFrame(rafId);
	if (typeof window !== "undefined") {
		window.removeEventListener("keydown", handleKeyDown);
	}
});
</script>

{#if mounted}
	<!-- 贴边匀速平移的极其猫（z-40 位于顶栏 z-50 正下方，不遮挡导航按钮） -->
	<button
		type="button"
		on:click={handleCatClick}
		aria-label="点一下正在边缘爬行的猫娘"
		title="点我停下来喵~"
		class="fixed z-40 p-0 m-0 bg-transparent border-0 cursor-pointer select-none focus:outline-none group"
		style="
			left: {posX}px;
			top: {posY}px;
			transform: translate(-50%, -100%) rotate({rotDeg}deg);
			transform-origin: 50% 100%;
		"
	>
		<img
			src="/assets/catgirl-crawler.png"
			alt="极其猫"
			draggable="false"
			class="w-[88px] sm:w-[104px] h-auto block pointer-events-none drop-shadow-[0_4px_10px_rgba(99,102,241,0.45)] group-hover:drop-shadow-[0_0_16px_rgba(168,85,247,0.85)] transition-[filter]"
			style="transform: translateY({bobY}px);"
		/>
	</button>

	<!-- 点击停下后的互动对话框 -->
	{#if dialogOpen}
		<div
			class="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[3px]"
			role="dialog"
			aria-modal="true"
			aria-label="极其猫的邀请"
		>
			<button
				type="button"
				aria-label="关闭对话框"
				on:click={resumeCrawling}
				class="absolute inset-0 w-full h-full cursor-default bg-transparent border-0"
			></button>

			<div class="relative z-10 w-full max-w-sm rounded-2xl p-6 border border-white/25 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-2xl text-center space-y-4">
				<div class="mx-auto w-28 h-24 flex items-center justify-center">
					<img
						src="/assets/catgirl-crawler.png"
						alt="极其猫"
						class="max-h-24 w-auto object-contain drop-shadow-md cat-dialog-bob"
					/>
				</div>

				<div class="space-y-1.5">
					<div class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-400/30">
						极其猫
					</div>
					<h3 class="text-xl font-bold text-black/90 dark:text-white/95">
						「你是来找极其玩的吗」
					</h3>
					<p class="text-xs text-black/55 dark:text-white/60">
						星之酒馆的隐藏入口被你发现了喵～要一起玩一局吗？
					</p>
				</div>

				<div class="flex flex-col sm:flex-row gap-2.5 pt-1">
					<a
						href="/playground/catgirl-roulette/"
						on:click={() => (dialogOpen = false)}
						class="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white font-semibold text-sm shadow-md hover:brightness-110 active:scale-95 transition"
					>
						是！进去找极其玩
					</a>
					<button
						type="button"
						on:click={resumeCrawling}
						class="px-4 py-2.5 rounded-xl bg-black/5 dark:bg-white/10 text-black/70 dark:text-white/75 hover:bg-black/10 dark:hover:bg-white/15 font-medium text-sm transition"
					>
						继续爬吧
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}

<style>
	@keyframes catDialogBob {
		0%, 100% {
			transform: translateY(0px) rotate(-1.5deg);
		}
		50% {
			transform: translateY(-5px) rotate(1.5deg);
		}
	}
	.cat-dialog-bob {
		animation: catDialogBob 2s ease-in-out infinite;
	}
</style>
