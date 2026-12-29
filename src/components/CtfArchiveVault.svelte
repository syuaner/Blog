<script lang="ts">
interface HeaderRow {
	key: string;
	value: string;
}

interface HttpResult {
	status: number;
	statusText: string;
	headers: [string, string][];
	body: string;
}

let endpoint = "/api/ctf/archive";
let reqHeaders: HeaderRow[] = [{ key: "", value: "" }];
let loading = false;
let responseData: HttpResult | null = null;
let apiOfflineNote = false;
let showPrimer = false;
let revealedHints = 0;
let workbenchEl: HTMLDivElement | undefined;
let lastPresetStatus = "";

// Basic Auth 快捷编码工具
let basicInput = "";
$: basicEncoded = basicInput.trim()
	? (() => {
			try {
				return btoa(basicInput.trim());
			} catch {
				return "";
			}
		})()
	: "";

// 4 步实时通关里程碑
let stepFoundLink = false;
let stepGot304 = false;
let stepPassedAuth = false;
let stepGotFlag = false;

let flagInput = "";
let verifying = false;
let verifyResult: { correct: boolean; message: string } | null = null;

interface HintStep {
	title: string;
	content: string;
	presetEndpoint: string;
	presetHeaders: HeaderRow[];
}

const HINTS: HintStep[] = [
	{
		title: "Hint 1 · 第一步：翻看公开大厅的 HTTP 响应头",
		content:
			"先直接向入口 /api/ctf/archive 发送一次普通 GET 请求。别只看正文，留意下方「响应头 (Response Headers)」里的 link 字段——它指出了隐藏的内部档案槽路径 /api/ctf/archive/slot！",
		presetEndpoint: "/api/ctf/archive",
		presetHeaders: [{ key: "", value: "" }],
	},
	{
		title: "Hint 2 · 第二步：访问内部档案槽，拿到 ETag 标签",
		content:
			'把请求路径改为 /api/ctf/archive/slot 并发送。你会看到状态码 200 和响应头 etag: "v1-archive"，这就像文件的版本号。',
		presetEndpoint: "/api/ctf/archive/slot",
		presetHeaders: [{ key: "", value: "" }],
	},
	{
		title: "Hint 3 · 第三步：用 If-None-Match 触发 304 拿保险库凭据",
		content:
			'再次请求 /api/ctf/archive/slot，但加上请求头 If-None-Match，值为 "v1-archive"（注意两侧双引号不能丢！）。服务器会返回 304 Not Modified（无正文），并在 x-archive-credential 响应头里给出账号密码 archivist:cnss_http_304！',
		presetEndpoint: "/api/ctf/archive/slot",
		presetHeaders: [{ key: "If-None-Match", value: '"v1-archive"' }],
	},
	{
		title: "Hint 4 · 第四步：带上 Basic 认证访问保险库，触发 416 看文件长度",
		content:
			"把 archivist:cnss_http_304 做 Base64 编码得到 YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ=，请求 /api/ctf/archive/vault 并携带 Authorization: Basic YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ=。通过认证后会收到 416，响应头 content-range 会告诉你文件总字节数！",
		presetEndpoint: "/api/ctf/archive/vault",
		presetHeaders: [
			{
				key: "Authorization",
				value: "Basic YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ=",
			},
		],
	},
	{
		title: "Hint 5 · 最后一步：加上 Range 请求头触发 206 读出 Flag！",
		content:
			"保留 Authorization 请求头，再新增一行 Range: bytes=0-120，重新请求 /api/ctf/archive/vault，即可收到 206 Partial Content 和完整的机密 Flag！",
		presetEndpoint: "/api/ctf/archive/vault",
		presetHeaders: [
			{
				key: "Authorization",
				value: "Basic YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ=",
			},
			{ key: "Range", value: "bytes=0-120" },
		],
	},
];

function addHeaderRow() {
	reqHeaders = [...reqHeaders, { key: "", value: "" }];
}

function removeHeaderRow(idx: number) {
	if (reqHeaders.length <= 1) {
		reqHeaders = [{ key: "", value: "" }];
		return;
	}
	reqHeaders = reqHeaders.filter((_, i) => i !== idx);
}

function applyBasicHeader() {
	if (!basicEncoded) return;
	const existing = reqHeaders.findIndex(
		(h) => h.key.trim().toLowerCase() === "authorization",
	);
	const val = `Basic ${basicEncoded}`;
	if (existing >= 0) {
		reqHeaders[existing] = { key: "Authorization", value: val };
		reqHeaders = [...reqHeaders];
	} else {
		const cleaned = reqHeaders.filter((h) => h.key.trim() || h.value.trim());
		reqHeaders = [...cleaned, { key: "Authorization", value: val }];
	}
}

async function applyHintPreset(h: HintStep) {
	const nextEndpoint = h.presetEndpoint;
	const nextHeaders = h.presetHeaders.map((item) => ({ ...item }));
	endpoint = nextEndpoint;
	reqHeaders = nextHeaders;
	lastPresetStatus = "发送中...";
	workbenchEl?.scrollIntoView({ behavior: "smooth", block: "start" });
	await sendRequest(nextEndpoint, nextHeaders);
	if (apiOfflineNote) {
		lastPresetStatus = "未连上 Worker 后端（本地请用 pnpm dev:worker）";
	} else if (responseData) {
		lastPresetStatus = `已发送 → HTTP ${responseData.status}`;
	}
}

function statusBadgeClass(status: number): string {
	if (status >= 200 && status < 300) {
		return "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/35";
	}
	if (status >= 300 && status < 400) {
		return "bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/35";
	}
	return "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/35";
}

function isHighlightHeader(key: string): boolean {
	const k = key.toLowerCase();
	return (
		k === "link" ||
		k === "etag" ||
		k === "x-archive-credential" ||
		k === "www-authenticate" ||
		k === "content-range" ||
		k === "x-archive-hint" ||
		k === "x-archive-note"
	);
}

async function sendRequest(
	overrideEndpoint?: string,
	overrideHeaders?: HeaderRow[],
) {
	const target = (overrideEndpoint ?? endpoint).trim();
	const activeHeaders = overrideHeaders ?? reqHeaders;
	if (!target.startsWith("/api/ctf/archive")) {
		responseData = {
			status: 400,
			statusText: "Bad Request",
			headers: [],
			body: "工作台仅允许请求 /api/ctf/archive 下的档案馆接口哦~",
		};
		return;
	}

	loading = true;
	apiOfflineNote = false;
	try {
		const headersObj: Record<string, string> = {};
		for (const row of activeHeaders) {
			const k = row.key.trim();
			const v = row.value.trim();
			if (k && v) headersObj[k] = v;
		}

		// 使用 cache: "no-store" 确保 If-None-Match 真实直达 Worker 返回原始 304
		const resp = await fetch(target, {
			method: "GET",
			headers: headersObj,
			cache: "no-store",
		});

		const contentType = resp.headers.get("content-type") ?? "";
		if (resp.status === 404 && contentType.includes("text/html")) {
			apiOfflineNote = true;
			responseData = null;
			return;
		}

		const headersList: [string, string][] = [];
		resp.headers.forEach((value, key) => {
			headersList.push([key, value]);
		});

		const bodyText = resp.status === 304 ? "" : await resp.text();
		responseData = {
			status: resp.status,
			statusText: resp.statusText || "",
			headers: headersList,
			body: bodyText,
		};

		// 更新 4 步进度里程碑
		if (headersList.some(([k]) => k.toLowerCase() === "link")) {
			stepFoundLink = true;
		}
		if (
			resp.status === 304 &&
			headersList.some(([k]) => k.toLowerCase() === "x-archive-credential")
		) {
			stepFoundLink = true;
			stepGot304 = true;
		}
		if (resp.status === 416 || resp.status === 206) {
			stepFoundLink = true;
			stepGot304 = true;
			stepPassedAuth = true;
		}
		if (resp.status === 206 && bodyText.includes("flag{")) {
			stepGotFlag = true;
		}
	} catch {
		apiOfflineNote = true;
		responseData = null;
	} finally {
		loading = false;
	}
}

async function verifyFlag() {
	if (!flagInput.trim()) return;
	verifying = true;
	try {
		const resp = await fetch("/api/ctf/archive/verify", {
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
	<!-- Beginner 30-Second HTTP Primer -->
	<div class="rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] overflow-hidden">
		<button
			type="button"
			on:click={() => (showPrimer = !showPrimer)}
			class="w-full px-5 py-3.5 text-left flex items-center justify-between gap-2 hover:bg-sky-500/10 transition"
		>
			<div class="flex items-center gap-2">
				<span class="text-base">📘</span>
				<span class="font-bold text-sm text-sky-800 dark:text-sky-200">
					没接触过 HTTP 协议？点这里 30 秒看懂本题前置知识
				</span>
			</div>
			<span class="text-xs font-medium text-sky-700 dark:text-sky-300 shrink-0">
				{showPrimer ? "收起 ▲" : "展开阅读 ▼"}
			</span>
		</button>

		{#if showPrimer}
			<div class="px-5 pb-4 pt-1 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed text-black/75 dark:text-white/80">
				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">1. HTTP 响应头 & <code>Link</code></div>
					<p>
						每次打开网页，服务器除了返回正文，还会附带一批「快递面单」一样的<strong>响应头（Headers）</strong>。<code>Link</code> 头常用来指明关联的隐藏接口路径。
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">2. <code>ETag</code> 与 <code>304 Not Modified</code></div>
					<p>
						<code>ETag</code> 是资源的版本号（带双引号）。如果你在请求头带上 <code>If-None-Match: "版本号"</code>，服务器发现版本一致就会返回 <strong>304</strong>（省流量不发正文，但<strong>响应头照常发送</strong>，常用来藏彩蛋！）。
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">3. <code>401</code> 与 HTTP Basic 认证</div>
					<p>
						遇到 <code>401 Unauthorized</code> 和 <code>WWW-Authenticate: Basic</code>，只需把 <code>用户名:密码</code> 做 Base64 编码，放进请求头 <code>Authorization: Basic 编码结果</code> 即可通行。
					</p>
				</div>

				<div class="rounded-xl p-3 bg-white/65 dark:bg-slate-900/50 border border-black/5 dark:border-white/10 space-y-1">
					<div class="font-bold text-black/90 dark:text-white/95">4. <code>416</code> 与 <code>Range / 206</code> 分片</div>
					<p>
						视频拖拽进度条、断点续传都靠 <code>Range: bytes=0-99</code> 按字节区间拉取。服务器返回 <code>206 Partial Content</code>，并在 <code>Content-Range</code> 写明总字节数。
					</p>
				</div>
			</div>
		{/if}
	</div>

	<!-- Progress Milestones -->
	<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepFoundLink ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepFoundLink ? "✅" : "1️⃣"}</span>
			<span>发现 Link 路标</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepGot304 ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepGot304 ? "✅" : "2️⃣"}</span>
			<span>触发 304 拿凭据</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepPassedAuth ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepPassedAuth ? "✅" : "3️⃣"}</span>
			<span>通过 Basic 认证</span>
		</div>
		<div class="rounded-xl px-3 py-2 border flex items-center gap-2 transition {stepGotFlag ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/50 dark:text-white/50'}">
			<span>{stepGotFlag ? "✅" : "4️⃣"}</span>
			<span>206 读取 Flag</span>
		</div>
	</div>

	<!-- Built-in HTTP Detective Workbench -->
	<div
		bind:this={workbenchEl}
		class="scroll-mt-24 rounded-2xl p-5 bg-white/55 dark:bg-white/[0.04] border border-black/10 dark:border-white/10 space-y-4"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="font-bold text-base text-black/90 dark:text-white/95">
				🛰️ HTTP 侦探工作台（也支持直接用终端 curl / F12 挑战）
			</div>
			<button
				type="button"
				on:click={() => {
					endpoint = "/api/ctf/archive";
					reqHeaders = [{ key: "", value: "" }];
					sendRequest("/api/ctf/archive", [{ key: "", value: "" }]);
				}}
				class="px-2.5 py-1 rounded-md text-xs bg-black/5 dark:bg-white/10 hover:text-[var(--primary)] transition"
			>
				重置为入口大厅
			</button>
		</div>

		<!-- URL Bar -->
		<form
			on:submit|preventDefault={() => sendRequest()}
			class="flex flex-col sm:flex-row gap-2.5"
		>
			<div class="flex-1 flex items-center rounded-xl overflow-hidden border border-black/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/70">
				<span class="px-3 py-2.5 text-xs font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-r border-black/10 dark:border-white/10">
					GET
				</span>
				<input
					type="text"
					bind:value={endpoint}
					placeholder="/api/ctf/archive"
					class="flex-1 px-3 py-2.5 text-sm font-mono bg-transparent text-black/90 dark:text-white/90 focus:outline-none"
				/>
			</div>
			<button
				type="submit"
				disabled={loading}
				class="px-6 py-2.5 rounded-xl bg-[var(--primary)] text-white font-semibold text-sm hover:brightness-110 active:scale-95 disabled:opacity-50 transition shrink-0"
			>
				{loading ? "发送中..." : "发送请求"}
			</button>
		</form>

		<!-- Request Headers Editor -->
		<div class="space-y-2">
			<div class="flex items-center justify-between">
				<span class="text-xs font-semibold text-black/70 dark:text-white/75">
					自定义请求头 (Request Headers)
				</span>
				<button
					type="button"
					on:click={addHeaderRow}
					class="text-xs font-medium text-[var(--primary)] hover:underline"
				>
					+ 添加一行请求头
				</button>
			</div>

			{#each reqHeaders as row, idx}
				<div class="flex flex-col sm:flex-row gap-2">
					<input
						type="text"
						bind:value={row.key}
						placeholder="Header 名称，如 If-None-Match / Authorization / Range"
						class="sm:w-56 rounded-lg px-3 py-1.5 text-xs font-mono bg-white/80 dark:bg-slate-900/70 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
					/>
					<input
						type="text"
						bind:value={row.value}
						placeholder={'Header 值，如 "v1-archive" / bytes=0-120'}
						class="flex-1 rounded-lg px-3 py-1.5 text-xs font-mono bg-white/80 dark:bg-slate-900/70 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
					/>
					<button
						type="button"
						on:click={() => removeHeaderRow(idx)}
						class="px-2.5 py-1.5 rounded-lg text-xs text-black/50 dark:text-white/50 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
					>
						清除
					</button>
				</div>
			{/each}

			<!-- Mini Basic Auth Base64 Helper -->
			<div class="pt-1 flex flex-wrap items-center gap-2 text-xs text-black/60 dark:text-white/60">
				<span>🔑 Basic 认证小助手：</span>
				<input
					type="text"
					bind:value={basicInput}
					placeholder="输入 用户名:密码"
					class="w-44 rounded-lg px-2.5 py-1 text-xs font-mono bg-white/80 dark:bg-slate-900/70 border border-black/15 dark:border-white/15 text-black/90 dark:text-white/90 focus:outline-none focus:border-[var(--primary)]"
				/>
				{#if basicEncoded}
					<button
						type="button"
						on:click={applyBasicHeader}
						class="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium hover:bg-sky-500/25 transition"
					>
						一键填入 Authorization: Basic 头
					</button>
				{/if}
			</div>
		</div>

		{#if apiOfflineNote}
			<div class="rounded-xl p-4 bg-amber-500/15 border border-amber-500/30 text-sm text-amber-800 dark:text-amber-200">
				未能连接到 Cloudflare Worker 后端接口 <code>/api/ctf/archive</code>。
				本地测试请先运行 <code>pnpm build</code> 再运行 <code>pnpm dev:worker</code>；推送到 Cloudflare 后线上会自动生效。
			</div>
		{/if}

		<!-- Response Inspector -->
		{#if responseData}
			<div class="rounded-xl overflow-hidden border border-black/15 dark:border-white/15 bg-slate-950/90 text-slate-200">
				<div class="px-4 py-2.5 bg-white/5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
					<span class="text-slate-400">HTTP 响应结果</span>
					<span class={`px-2.5 py-0.5 rounded-md font-bold border ${statusBadgeClass(responseData.status)}`}>
						HTTP {responseData.status} {responseData.statusText}
					</span>
				</div>

				<!-- Response Headers -->
				<div class="p-4 border-b border-white/10 space-y-1.5">
					<div class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
						Response Headers（高亮项为关键线索头）
					</div>
					<div class="space-y-1 text-xs font-mono">
						{#each responseData.headers as [k, v]}
							<div
								class="flex flex-wrap gap-x-2 px-2 py-1 rounded {isHighlightHeader(k)
									? 'bg-amber-400/15 border border-amber-400/35 text-amber-200'
									: 'text-slate-300'}"
							>
								<span class="font-bold {isHighlightHeader(k) ? 'text-amber-300' : 'text-sky-300'}">{k}:</span>
								<span class="break-all select-all">{v}</span>
							</div>
						{/each}
					</div>
				</div>

				<!-- Response Body -->
				<div class="p-4">
					<div class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
						Response Body
					</div>
					{#if responseData.body}
						<pre class="text-xs font-mono text-emerald-300 whitespace-pre-wrap break-all select-all">{responseData.body}</pre>
					{:else}
						<div class="text-xs font-mono text-slate-400 italic">
							(Empty Body — HTTP {responseData.status} 协议规定不返回响应体，请仔细查看上方高亮的响应头！)
						</div>
					{/if}
				</div>
			</div>
		{/if}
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
				✓ {lastPresetStatus}（已自动滚动至上方工作台查看响应）
			</div>
		{/if}

		{#if revealedHints === 0}
			<p class="text-xs text-black/50 dark:text-white/50">
				先点击上方「发送请求」探索 <code>/api/ctf/archive</code>；如果卡关了，可逐级解锁引导并一键体验。
			</p>
		{:else}
			<div class="space-y-2.5">
				{#each HINTS.slice(0, revealedHints) as h}
					<div class="rounded-xl p-3.5 bg-sky-500/10 border border-sky-500/20 text-xs space-y-2 leading-relaxed">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="font-bold text-sky-700 dark:text-sky-300">{h.title}</div>
							<button
								type="button"
								on:click={() => applyHintPreset(h)}
								class="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/20 text-sky-700 dark:text-sky-200 hover:bg-sky-500/30 transition"
							>
								一键发包体验 →
							</button>
						</div>
						<div class="text-black/75 dark:text-white/80">{h.content}</div>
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
