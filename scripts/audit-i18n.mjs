/**
 * Guard against new hard-coded English in the first-party React interface.
 *
 * This is deliberately narrower than "every string": CSS classes, test IDs,
 * protocol values and user/model content are not UI copy. It checks JSX text
 * plus the human-facing literal attributes that screen readers and form
 * controls consume. Product names and keyboard keycaps are allowlisted in
 * scripts/audit-i18n.allowlist.json.
 *
 * Run: node scripts/audit-i18n.mjs
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(import.meta.dirname, "..");
const ALLOWLIST_FILE = path.join(import.meta.dirname, "audit-i18n.allowlist.json");
const allowlist = fs.existsSync(ALLOWLIST_FILE) ? JSON.parse(fs.readFileSync(ALLOWLIST_FILE, "utf8")) : { text: [], attributes: [] };
const allowedText = new Set(allowlist.text ?? []);
const allowedAttributes = new Set(allowlist.attributes ?? []);
const HUMAN_ATTRIBUTES = new Set(["aria-label", "aria-description", "aria-placeholder", "title", "placeholder", "alt", "label", "hint"]);

function sourceFiles(directory) {
	const absolute = path.join(ROOT, directory);
	if (!fs.existsSync(absolute)) return [];
	const files = [];
	for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
		const full = path.join(absolute, entry.name);
		if (entry.isDirectory()) files.push(...sourceFiles(path.relative(ROOT, full)));
		else if (entry.isFile() && /\.tsx$/.test(entry.name)) files.push(full);
	}
	return files;
}

const normalize = (value) => value.replace(/\s+/g, " ").trim();
const hasWords = (value) => /[A-Za-z]{2,}|[\u3400-\u9fff]/.test(value);
const findings = [];

function report(file, node, kind, value) {
	const { line } = ts.getLineAndCharacterOfPosition(node.getSourceFile(), node.getStart());
	findings.push({ file: path.relative(ROOT, file).replaceAll("\\", "/"), line: line + 1, kind, value });
}

function inspect(file) {
	const source = fs.readFileSync(file, "utf8");
	if (!source.includes("tsx") && !source.includes("<")) return;
	const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
	const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
	function visit(node) {
		if (ts.isJsxText(node)) {
			const text = normalize(node.getText(sf));
			if (hasWords(text) && !allowedText.has(text)) report(file, node, "jsx-text", text);
		}
		if (ts.isJsxAttribute(node) && HUMAN_ATTRIBUTES.has(node.name.getText(sf)) && node.initializer) {
			let initializer = node.initializer;
			if (ts.isJsxExpression(initializer)) initializer = initializer.expression;
			if (initializer && (ts.isStringLiteral(initializer) || ts.isNoSubstitutionTemplateLiteral(initializer))) {
				const value = normalize(initializer.text);
				if (hasWords(value) && !allowedAttributes.has(value)) report(file, node, `attribute:${node.name.getText(sf)}`, value);
			}
		}
		ts.forEachChild(node, visit);
	}
	visit(sf);
}

for (const directory of ["app", "components"]) {
	for (const file of sourceFiles(directory)) inspect(file);
}

if (findings.length) {
	for (const item of findings) console.log(`${item.file}:${item.line}: ${item.kind}: ${item.value}`);
	console.log(`\n${findings.length} literal UI string(s) are not in the translation catalogs.`);
	console.log("Route them through t(...), or add intentional brand/keycap strings to scripts/audit-i18n.allowlist.json.");
	process.exitCode = 1;
} else {
	console.log("i18n audit passed: no unapproved literal JSX UI copy found.");
}
