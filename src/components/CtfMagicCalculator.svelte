<script lang="ts">
interface DebugInfo {
	rawInput: string;
	detectedTemplate: boolean;
	blockedChars: string[];
	decodedExpr: string | null;
}

interface CalcResponse {
	ok: boolean;
	mode?: "math" | "ssti";
	wafBlocked?: boolean;
	output?: string;
	error?: string;
	hint?: string;
	note?: string;
	debug?: DebugInfo;
}

let expr = "";
let loading = false;
let result: CalcResponse | null = null;
let showPrimer = false;
let showDebug = true;
let apiOfflineNote = false;
let revealedHints = 0;
let calcEl: HTMLDivElement | undefined;
let lastPresetStatus = "";

// 八进制转义小助手
let octalSource = "";
$: octalOutput = octalSource
	? Array.from(octalSource)
			.map((ch) => `\\${ch.charCodeAt(0).toString(8).padStart(3, "0")}`)
			.join("")
	: "";
let octalCopied = false;

// 4 步实时通关里程碑
let stepProbedSsti = false;
let stepHitBarrier = false;
let stepListedKeys = false;
let stepGotFlag = false;

let flagInput = "";
let verifying = false;
let verifyResult: { correct: boolean; message: string } | null = null;

const KEYPAD = [
	["7", "8", "9", "/"],
	["4", "5", "6", "*"],
	["1", "2", "3", "-"],
	["0", "(", ")", "+"],
];

const HINTS = [
	{
		title: "Hint 1 · 第一步：探测服务端模板注入（SSTI）",
		content:
			"普通计算器只算 1+2，但如果后台把输入丢进了模板引擎（如 Jinja2），用双花括号 {{ 7*7 }} 包裹的表达式就会被执行并算出 49！试试发送 {{ 7*7 }}。",
		tryExpr: "{{ 7*7 }}",
	},
	{
		title: "Hint 2 · 第二步：撞一下「无字母魔法结界」",
		content:
			"确认存在 SSTI 后，先试试直接输入 {{ _.flag }}。你会看到魔法结界把所有英文字母和点号 '.' 都拦截了！",
		tryExpr: "{{ _.flag }}",
	},
	{
		title: "Hint 3 · 第三步：查看下划线 _ 对象本身（不含字母！）",
		content:
			"既然字母被禁了，但下划线 _ 在白名单里！先发一个 {{ _ }}，你会发现 _ 正是沙箱里的魔法上下文对象，且提示可以用 _['keys'] 查看它藏了哪些属性。",
		tryExpr: "{{ _ }}",
	},
	{
		title: "Hint 4 · 第四步：用中括号 + 八进制转义查出属性列表",
		content:
			"在 Jinja2 里，点号可以用中括号 ['...'] 替代；引号内的字母可以用八进制转义还原！用下面的「八进制小助手」把 keys 转成 \\153\\145\\171\\163，发给 _[...] 就能绕过结界看到全部属性：",
		tryExpr: "{{ _['\\153\\145\\171\\163'] }}",
	},
	{
		title: "Hint 5 · 最后一步：把 flag 转成八进制读出秘密！",
		content:
			"属性列表里果然有 flag！把 f-l-a-g 转成八进制 \\146\\154\\141\\147，访问 _['\\146\\154\\141\\147'] 即可拿到最终 Flag！",
		tryExpr: "{{ _['\\146\\154\\141\\147'] }}",
	},
];

function appendKey(token: string) {
	expr = `${expr}${token}`;
}

function clearExpr() {
	expr = "";
}

function backspaceExpr() {
	expr = expr.slice(0, -1);
}

async function copyOctal() {
	if (!octalOutput) return;
	try {
		await navigator.clipboard.writeText(octalOutput);
		octalCopied = true;
		setTimeout(() => {
			octalCopied = false;
		}, 1500);
	} catch {
		octalCopied = false;
	}
}

async function evaluateExpr(overrideExpr?: string, fromHint = false) {
	const activeExpr = overrideExpr !== undefined ? overrideExpr : expr;
	if (overrideExpr !== undefined) {
		expr = overrideExpr;
	}
	if (!activeExpr.trim()) return;

	if (fromHint) {
		lastPresetStatus = "计算中...";
		calcEl?.scrollIntoView({ behavior: "smooth", block: "start" });
	}

	loading = true;
	apiOfflineNote = false;
	try {
		const resp = await fetch("/api/ctf/calc", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ expr: activeExpr }),
		});
		const contentType = resp.headers.get("content-type") ?? "";
		if (!contentType.includes("application/json")) {
			apiOfflineNote = true;
			result = null;
			if (fromHint) {
				lastPresetStatus = "未连上 Worker 后端（本地请用 pnpm dev:worker）";
			}
			return;
		}
		const data = (await resp.json()) as CalcResponse;
		result = data;

		if (fromHint) {
			lastPresetStatus = data.ok
				? `已执行 → 输出：${(data.output ?? "").slice(0, 48)}`
				: "已触发结界拦截（请查看上方调试面板）";
		}

		// 更新 4 步实时里程碑
		if (data.mode === "ssti" && data.ok) stepProbedSsti = true;
		if (data.wafBlocked) stepHitBarrier = true;
		if (data.ok && data.output?.includes('"flag"')) {
			stepProbedSsti = true;
			stepListedKeys = true;
		}
		if (data.ok && data.output?.includes("flag{")) {
			stepProbedSsti = true;
			stepListedKeys = true;
			stepGotFlag = true;
		}
	} catch {
		apiOfflineNote = true;
		result = null;
		if (fromHint) {
			lastPresetStatus = "未连上 Worker 后端（本地请用 pnpm dev:worker）";
		}
	} finally {
		loading = false;
	}
}

async function verifyFlag() {
	if (!flagInput.trim()) return;
	verifying = true;
	try {
		const resp = await fetch("/api/ctf/calc/verify", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ flag: flagInput.trim() }),
		});
		const data = (await resp.json()) as {
			ok: boolean;
			correct?: boolean;
			message?: string;
		};
		verifyResult = {
			correct: Boolean(data.correct),
			message: data.message ?? "校验失败",
		};
		if (data.correct) stepGotFlag = true;
	} catch {
		verifyResult = {
			correct: false,
			message: "无法连接到后端校验接口（本地请运行 pnpm dev:worker）",
		};
	} finally {
		verifying = false;
	}
}
</script>

<div class="space-y-5">
	<!-- Beginner 30-Second SSTI Primer -->
	<div class="rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] overflow-hidden">
		<button
			type="button"
			on:click={() => (showPrimer = !showPrimer)}
			class="w-full px-5 py-3.5 text-left flex items-center justify-between gap-2 hover:bg-sky-500/10 transition"
		>
			<div class="flex items-center gap-2">
				<span class="text-base">📘</span>
				<span class="font-bold text-sm text-sky-800 dark:text-sky-200">
					没听说过模板注入（SSTI）？点这里 30 秒看懂本题原理
				</span>
			</div>
			<span class="text-xs font-medium text-sky-700 dark:text-sky-300 shrink-0">
				{showPrimer ? "收起 ▲" : "展开阅读 ▼"}
			</span>
		</button>

		{#if showPrimer}
			<div class="px-5 pb-4 pt-1 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed text-black/75 dark:text-white/80">
				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">1. 什么是模板注入（SSTI）？</div>
					<p>
						很多网站用模板引擎（如 Python 的 Jinja2）把变量填进网页，写法通常是 <code>{"{{ 变量 }}"}</code>。如果服务器把你的输入原样塞进模板里渲染，输入 <code>{"{{ 7*7 }}"}</code> 就会被当成代码算成 <strong>49</strong>！
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">2. 点号 <code>.</code> 被禁了怎么办？</div>
					<p>
						在 Jinja2 里，<code>_.flag</code> 和 <code>_['flag']</code> 效果几乎完全一样——当下标查不到时会自动回退读取对象属性，所以中括号可以完美替代点号！
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">3. 字母全被禁了怎么办？（八进制转义）</div>
					<p>
						每个英文字母都有对应的 ASCII 编码：比如 <code>f</code> 是十进制 102，写成八进制就是 <code>146</code>。在字符串引号里写 <code>'\146'</code>，字面上<strong>一个字母都没有</strong>，但模板引擎读入后会自动还原成 <code>'f'</code>！
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">4. 为什么安全过滤器会被绕过？</div>
					<p>
						因为结界（正则白名单）检查的是你发来的<strong>原始字符串</strong>（里面只有 <code>\</code> 和数字），而模板引擎是在检查<strong>之后</strong>才解析八进制转义的——这种“检查与解析错位”就是经典的绕过原理。
					</p>
				</div>
			</div>
		{/if}
	</div>

	<!-- Progress Milestones -->
	<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepProbedSsti ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepProbedSsti ? "✅" : "1️⃣"}</span>
			<span>探测模板执行</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepHitBarrier ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepHitBarrier ? "✅" : "2️⃣"}</span>
			<span>触发无字母结界</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepListedKeys ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepListedKeys ? "✅" : "3️⃣"}</span>
			<span>绕过查出 keys</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepGotFlag ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepGotFlag ? "✅" : "4️⃣"}</span>
			<span>读取隐藏 Flag</span>
		</div>
	</div>

	<!-- Magic Calculator Main Panel -->
	<div
		bind:this={calcEl}
		class="scroll-mt-24 rounded-2xl p-5 bg-white/55 dark:bg-white/[0.04] border border-black/10 dark:border-white/10 space-y-4"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="font-bold text-base text-black/90 dark:text-white/95">
				🪄 魔法计算器终端
			</div>
			<div class="flex flex-wrap items-center gap-1.5 text-xs">
				<span class="text-black/45 dark:text-white/45">快速试试：</span>
				<button
					type="button"
					on:click={() => evaluateExpr("(12+8)*5")}
					class="px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10 hover:text-[var(--primary)] font-mono transition"
				>
					(12+8)*5
				</button>
				<button
					type="button"
					on:click={() => evaluateExpr("{{ 7*7 }}")}
					class="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300 hover:bg-purple-500/25 font-mono transition"
				>
					{"{{ 7*7 }}"}
				</button>
			</div>
		</div>

		<div class="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4">
			<!-- Left: Expression Input + Output + Debug -->
			<div class="space-y-3">
				<form
					on:submit|preventDefault={() => evaluateExpr()}
					class="flex flex-col sm:flex-row gap-2.5"
				>
					<input
						type="text"
						bind:value={expr}
						placeholder={"输入算式（如 1+2*3）或模板表达式（如 {{ 7*7 }}）"}
						class="flex-1 rounded-xl px-4 py-2.5 text-sm font-mono bg-white/85 dark:bg-slate-900/75 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
					/>
					<button
						type="submit"
						disabled={loading || !expr.trim()}
						class="px-6 py-2.5 rounded-xl bg-[var(--primary)] text-white font-semibold text-sm hover:brightness-110 active:scale-95 disabled:opacity-50 transition shrink-0"
					>
						{loading ? "运算中..." : "执行运算 (=)"}
					</button>
				</form>

				<!-- Octal Escape Helper -->
				<div class="rounded-xl p-3 bg-black/[0.03] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 flex flex-wrap items-center gap-2 text-xs">
					<span class="font-semibold text-black/75 dark:text-white/80">🔤 八进制转义小助手：</span>
					<input
						type="text"
						bind:value={octalSource}
						placeholder="输入英文词，如 keys 或 flag"
						class="w-44 rounded-lg px-2.5 py-1 text-xs font-mono bg-white/85 dark:bg-slate-900/70 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
					/>
					{#if octalOutput}
						<code class="px-2 py-1 rounded bg-slate-900 text-amber-300 font-mono select-all">
							{octalOutput}
						</code>
						<button
							type="button"
							on:click={copyOctal}
							class="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium hover:bg-sky-500/25 transition"
						>
							{octalCopied ? "已复制 ✓" : "复制"}
						</button>
					{/if}
				</div>

				{#if apiOfflineNote}
					<div class="rounded-xl p-4 bg-amber-500/15 border border-amber-500/30 text-sm text-amber-800 dark:text-amber-200">
						未能连接到 Cloudflare Worker 后端接口 <code>/api/ctf/calc</code>。
						本地测试请先运行 <code>pnpm build</code> 再运行 <code>pnpm dev:worker</code>；线上部署后自动可用。
					</div>
				{/if}

				{#if result}
					{#if result.ok}
						<div class="rounded-xl p-4 bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
							<div class="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
								{result.mode === "ssti" ? "✨ 模板引擎求值结果 (SSTI)" : "计算结果"}
							</div>
							<div class="text-lg font-bold font-mono text-black/90 dark:text-white/95 break-all select-all">
								{result.output}
							</div>
							{#if result.note}
								<div class="text-xs text-black/65 dark:text-white/70 pt-1 border-t border-emerald-500/20">
									{result.note}
								</div>
							{/if}
						</div>
					{:else}
						<div class="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 space-y-1.5">
							<div class="text-xs font-bold text-rose-600 dark:text-rose-300">
								{result.wafBlocked ? "🛡️ 魔法结界拦截" : "运算错误"}
							</div>
							<div class="text-xs font-mono text-rose-700 dark:text-rose-200 break-all">
								{result.error}
							</div>
							{#if result.hint}
								<div class="text-xs text-amber-700 dark:text-amber-300 pt-1.5 border-t border-rose-500/20">
									💡 {result.hint}
								</div>
							{/if}
						</div>
					{/if}

					{#if result.debug}
						<div class="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden">
							<button
								type="button"
								on:click={() => (showDebug = !showDebug)}
								class="w-full px-4 py-2 text-left text-xs font-semibold flex items-center justify-between bg-black/[0.04] dark:bg-white/[0.05] text-black/75 dark:text-white/80 hover:bg-black/[0.07] dark:hover:bg-white/[0.08] transition"
							>
								<span>🔍 教学调试面板：查看结界校验与八进制词法还原</span>
								<span>{showDebug ? "收起 ▲" : "展开 ▼"}</span>
							</button>
							{#if showDebug}
								<div class="p-3.5 space-y-1.5 text-xs font-mono bg-slate-950/90 text-slate-200">
									<div>
										<span class="text-slate-400">原始输入：</span>
										<span class="text-sky-300 break-all">{result.debug.rawInput}</span>
									</div>
									<div>
										<span class="text-slate-400">模式判定：</span>
										<span class="text-purple-300">
											{result.debug.detectedTemplate ? "Jinja2 模板引擎 (开启无字母结界)" : "普通算术求值"}
										</span>
									</div>
									<div>
										<span class="text-slate-400">结界校验：</span>
										{#if result.debug.blockedChars.length > 0}
											<span class="text-rose-400">拦截违禁字符 [{result.debug.blockedChars.join(", ")}]</span>
										{:else}
											<span class="text-emerald-400">通过白名单 ✓</span>
										{/if}
									</div>
									{#if result.debug.decodedExpr}
										<div class="pt-1 border-t border-white/10">
											<span class="text-slate-400">词法还原：</span>
											<span class="text-amber-300 break-all">{result.debug.decodedExpr}</span>
										</div>
									{/if}
								</div>
							{/if}
						</div>
					{/if}
				{/if}
			</div>

			<!-- Right: Classic Mini Keypad -->
			<div class="rounded-xl p-3 bg-black/[0.04] dark:bg-slate-900/60 border border-black/10 dark:border-white/10 space-y-2 self-start">
				<div class="grid grid-cols-4 gap-1.5">
					{#each KEYPAD as row}
						{#each row as k}
							<button
								type="button"
								on:click={() => appendKey(k)}
								class="h-10 rounded-lg font-mono font-bold text-sm bg-white/80 dark:bg-white/10 hover:bg-[var(--btn-regular-bg)] hover:text-[var(--primary)] border border-black/5 dark:border-white/10 active:scale-95 transition"
							>
								{k}
							</button>
						{/each}
					{/each}
				</div>
				<div class="grid grid-cols-2 gap-1.5">
					<button
						type="button"
						on:click={backspaceExpr}
						class="h-9 rounded-lg text-xs font-semibold bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 transition"
					>
						退格 ⌫
					</button>
					<button
						type="button"
						on:click={clearExpr}
						class="h-9 rounded-lg text-xs font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 transition"
					>
						清空 C
					</button>
				</div>
			</div>
		</div>
	</div>

	<!-- Smooth 5-Step Progressive Hints -->
	<div class="rounded-2xl p-5 bg-white/55 dark:bg-white/[0.04] border border-black/10 dark:border-white/10 space-y-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="font-bold text-sm text-black/85 dark:text-white/90">
				💡 阶梯式引导提示（共 5 步，按需逐级解锁）
			</div>
			<div class="flex gap-2">
				{#if revealedHints < HINTS.length}
					<button
						type="button"
						on:click={() => (revealedHints += 1)}
						class="px-3 py-1 rounded-lg text-xs font-semibold bg-[var(--btn-regular-bg)] text-[var(--primary)] hover:brightness-95 transition"
					>
						解锁下一条 ({revealedHints}/{HINTS.length})
					</button>
				{/if}
				{#if revealedHints > 0}
					<button
						type="button"
						on:click={() => (revealedHints = 0)}
						class="px-2.5 py-1 rounded-lg text-xs text-black/50 dark:text-white/50 hover:bg-black/5 dark:hover:bg-white/10 transition"
					>
						收起全部
					</button>
				{/if}
			</div>
		</div>

		{#if lastPresetStatus}
			<div class="text-xs font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-1.5">
				✓ {lastPresetStatus}
			</div>
		{/if}

		{#if revealedHints === 0}
			<p class="text-xs text-black/50 dark:text-white/50">
				可以先点「30 秒看懂原理」，或者点右上角逐级解锁提示并一键体验。
			</p>
		{:else}
			<div class="space-y-2.5">
				{#each HINTS.slice(0, revealedHints) as h}
					<div class="rounded-xl p-3.5 bg-sky-500/10 border border-sky-500/20 text-xs space-y-2 leading-relaxed">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="font-bold text-sky-700 dark:text-sky-300">{h.title}</div>
							<button
								type="button"
								on:click={() => evaluateExpr(h.tryExpr, true)}
								class="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/20 text-sky-700 dark:text-sky-200 hover:bg-sky-500/30 transition"
							>
								填入并运算体验 →
							</button>
						</div>
						<div class="text-black/75 dark:text-white/80">{h.content}</div>
						<div class="px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-slate-950/60 font-mono text-[11px] text-black/80 dark:text-emerald-300 break-all select-all">
							{h.tryExpr}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Flag Submission -->
	<div class="rounded-2xl p-5 bg-white/55 dark:bg-white/[0.04] border border-black/10 dark:border-white/10 space-y-3">
		<div class="font-bold text-sm text-black/85 dark:text-white/90">
			🚩 提交 Flag 验证通关
		</div>
		<form
			on:submit|preventDefault={verifyFlag}
			class="flex flex-col sm:flex-row gap-2.5"
		>
			<input
				type="text"
				bind:value={flagInput}
				placeholder={"输入查到的 flag{...}"}
				class="flex-1 rounded-xl px-4 py-2 text-sm font-mono bg-white/80 dark:bg-slate-900/70 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
			/>
			<button
				type="submit"
				disabled={verifying || !flagInput.trim()}
				class="px-5 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-500 disabled:opacity-50 transition shrink-0"
			>
				{verifying ? "校验中..." : "提交验证"}
			</button>
		</form>
		{#if verifyResult}
			<div
				class="rounded-xl px-4 py-2.5 text-sm font-medium border {verifyResult.correct
					? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
					: 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'}"
			>
				{verifyResult.correct ? "🎉 " : "❌ "}{verifyResult.message}
			</div>
		{/if}
	</div>
</div>
