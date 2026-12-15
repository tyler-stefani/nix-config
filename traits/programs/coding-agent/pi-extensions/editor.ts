import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import { type Component, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

class RoundedEditor extends CustomEditor {
	render(width: number): string[] {
		if (width < 2) return super.render(width);
		const inner = width - 2;
		const lines = super.render(inner);
		const border = (s: string) => this.borderColor(s);
		const pad = (line: string) => line + " ".repeat(Math.max(0, inner - visibleWidth(line)));
		const visibleCount = (this as any).renderedVisibleLineCount ?? 0;
		const bottomIndex = 1 + visibleCount;
		return lines.map((line, index) => {
			const body = pad(line);
			if (index === 0) return `${border("╭")}${body}${border("╮")}`;
			if (index === bottomIndex) return `${border("╰")}${body}${border("╯")}`;
			if (index < bottomIndex) return `${border("│")}${body}${border("│")}`;
			return line;
		});
	}
}

interface Totals {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: number;
}

function emptyTotals(): Totals {
	return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
}

function addUsage(totals: Totals, usage: any): void {
	if (!usage) return;
	totals.input += usage.input ?? 0;
	totals.output += usage.output ?? 0;
	totals.cacheRead += usage.cacheRead ?? 0;
	totals.cacheWrite += usage.cacheWrite ?? 0;
	totals.cost += usage.cost?.total ?? 0;
}

function sumUsage(entries: readonly any[]): { totals: Totals; cacheHitRate?: number } {
	const totals = emptyTotals();
	let cacheHitRate: number | undefined;
	for (const entry of entries) {
		if (entry.type === "usage") {
			addUsage(totals, entry.usage);
		} else if (entry.type === "message" && entry.message?.role === "assistant") {
			const usage = entry.message.usage;
			addUsage(totals, usage);
			const promptTokens = (usage?.input ?? 0) + (usage?.cacheRead ?? 0) + (usage?.cacheWrite ?? 0);
			cacheHitRate = promptTokens > 0 ? ((usage?.cacheRead ?? 0) / promptTokens) * 100 : undefined;
		} else if (entry.type === "message" && entry.message?.role === "toolResult" && entry.message.usage) {
			addUsage(totals, entry.message.usage);
		} else if ((entry.type === "branch_summary" || entry.type === "compaction") && entry.usage) {
			addUsage(totals, entry.usage);
		}
	}
	return { totals, cacheHitRate };
}

function formatTokens(count: number): string {
	if (count < 1000) return count.toString();
	if (count < 10000) return `${(count / 1000).toFixed(1)}k`;
	if (count < 1000000) return `${Math.round(count / 1000)}k`;
	if (count < 10000000) return `${(count / 1000000).toFixed(1)}M`;
	return `${Math.round(count / 1000000)}M`;
}

function sanitizeStatusText(text: string): string {
	return text.replace(/[\r\n\t]/g, " ").replace(/ +/g, " ").trim();
}

const MIN_PADDING = 2;

class StatsFooter implements Component {
	constructor(
		private readonly ctx: any,
		private readonly theme: any,
		private readonly footerData: any,
	) {}

	invalidate(): void {}

	render(width: number): string[] {
		const theme = this.theme;
		const { totals, cacheHitRate } = sumUsage(this.ctx.sessionManager.getEntries());
		const usage = this.ctx.getContextUsage?.();
		const model = this.ctx.model;
		const contextWindow = usage?.contextWindow ?? model?.contextWindow ?? 0;
		const percent = usage?.percent ?? null;

		const tokenParts: string[] = [];
		if (totals.input) tokenParts.push(`↑${formatTokens(totals.input)}`);
		if (totals.output) tokenParts.push(`↓${formatTokens(totals.output)}`);
		if (totals.cacheRead) tokenParts.push(`R${formatTokens(totals.cacheRead)}`);
		if (totals.cacheWrite) tokenParts.push(`W${formatTokens(totals.cacheWrite)}`);
		if ((totals.cacheRead > 0 || totals.cacheWrite > 0) && cacheHitRate !== undefined) {
			tokenParts.push(`CH${cacheHitRate.toFixed(1)}%`);
		}
		if (totals.cost) tokenParts.push(`$${totals.cost.toFixed(3)}`);

		const contextPlain =
			percent === null ? `?/${formatTokens(contextWindow)}` : `${percent.toFixed(1)}%/${formatTokens(contextWindow)}`;
		const contextColored =
			percent !== null && percent > 90
				? theme.fg("error", contextPlain)
				: percent !== null && percent > 70
					? theme.fg("warning", contextPlain)
					: contextPlain;

		const prefixPlain = tokenParts.join(" ");
		const leftPlain = prefixPlain ? `${prefixPlain} ${contextPlain}` : contextPlain;
		const leftColored = prefixPlain ? `${theme.fg("dim", prefixPlain)} ${contextColored}` : contextColored;
		const leftWidth = visibleWidth(leftPlain);

		let rightPlain = model?.id ?? "no-model";
		if (model?.reasoning) {
			const level = this.ctx.thinkingLevel || "off";
			rightPlain = level === "off" ? `${rightPlain} • thinking off` : `${rightPlain} • ${level}`;
		}
		if (this.footerData.getAvailableProviderCount?.() > 1 && model) {
			rightPlain = `(${model.provider}) ${rightPlain}`;
		}

		let line: string;
		if (leftWidth + MIN_PADDING + visibleWidth(rightPlain) <= width) {
			line = leftColored + " ".repeat(width - leftWidth - visibleWidth(rightPlain)) + theme.fg("dim", rightPlain);
		} else if (width - leftWidth - MIN_PADDING > 0) {
			const available = width - leftWidth - MIN_PADDING;
			const truncated = truncateToWidth(rightPlain, available, "");
			const truncatedWidth = visibleWidth(truncated);
			line = leftColored + " ".repeat(Math.max(0, width - leftWidth - truncatedWidth)) + theme.fg("dim", truncated);
		} else {
			line = leftColored;
		}

		const lines = [line];
		const statuses = this.footerData.getExtensionStatuses?.();
		if (statuses && statuses.size > 0) {
			const text = Array.from(statuses.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([, value]) => sanitizeStatusText(value))
				.join(" ");
			lines.push(truncateToWidth(text, width, theme.fg("dim", "...")));
		}
		return lines;
	}
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui" || !ctx.hasUI) return;
		ctx.ui.setEditorComponent(
			(tui, theme, keybindings) => new RoundedEditor(tui, theme, keybindings, { embedWorkingStatus: true }),
		);
		ctx.ui.setFooter((_tui, theme, footerData) => new StatsFooter(ctx, theme, footerData));
	});

	pi.on("session_shutdown", (_event, ctx) => {
		if (ctx.mode !== "tui" || !ctx.hasUI) return;
		ctx.ui.setEditorComponent(undefined);
		ctx.ui.setFooter(undefined);
	});
}
