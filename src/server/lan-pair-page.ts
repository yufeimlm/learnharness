/** Standalone pairing document returned by the proxy before a device has a
 * session. It deliberately does not load the application shell: an
 * unpaired browser must not open the event stream or fetch its settings. */
export function lanPairingPageHtml(acceptLanguage: string | null): string {
	const chinese = !acceptLanguage || !/^en\b/i.test(acceptLanguage.trim()) || /^zh\b/i.test(acceptLanguage.trim());
	const copy = chinese ? {
		lang: "zh-CN",
		title: "配对 LearnHarness",
		heading: "配对这台设备",
		intro: "打开电脑上的 LearnHarness，按“设置 → 手机与局域网”里显示的 8 位配对码填写。也可以直接运行电脑上的启动器，它会自动完成电脑浏览器的配对。",
		label: "配对码",
		placeholder: "8 位数字",
		button: "配对并继续",
		busy: "正在配对…",
		invalid: "配对码不正确，或已经过期。请在电脑上查看当前配对码。",
		locked: "尝试次数过多，请稍后再试，或在电脑上刷新配对码。",
		failed: "配对失败，请检查与电脑是否连接到同一个网络。",
		security: "配对后，此设备可以查看你的全部会话并修改设置。请只在可信的家庭或私人局域网中使用。",
		back: "刷新配对码后重试",
	} : {
		lang: "en",
		title: "Pair LearnHarness",
		heading: "Pair this device",
		intro: "Open LearnHarness on the computer and enter the 8-digit pairing code shown under Settings → Phone & LAN. Or run the computer launcher, which pairs the local browser automatically.",
		label: "Pairing code",
		placeholder: "8 digits",
		button: "Pair and continue",
		busy: "Pairing…",
		invalid: "The pairing code is wrong or has expired. Check the current code on the computer.",
		locked: "Too many attempts. Wait and try again, or refresh the code on the computer.",
		failed: "Pairing failed. Check that this device and the computer are on the same network.",
		security: "After pairing, this device can view all sessions and change settings. Use this only on a trusted home or private LAN.",
		back: "Retry after refreshing the code",
	};
	const strings = JSON.stringify({ invalid: copy.invalid, locked: copy.locked, failed: copy.failed }).replace(/</g, "\\u003c");
	return `<!doctype html>
<html lang="${copy.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>${copy.title}</title>
<style>
:root{color-scheme:light dark;font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:Canvas;color:CanvasText}
main{width:min(100%,26rem);border:1px solid color-mix(in srgb,CanvasText 18%,transparent);border-radius:16px;padding:clamp(20px,6vw,32px)}
h1{font-size:1.5rem;margin:0 0 .75rem}
p{line-height:1.65;margin:0 0 1rem;opacity:.82}
label{display:block;font-weight:600;margin:1.25rem 0 .4rem}
input{width:100%;font:inherit;font-size:1.5rem;letter-spacing:.28em;text-align:center;padding:.75rem .5rem;border-radius:10px;border:1px solid color-mix(in srgb,CanvasText 28%,transparent);background:Field;color:FieldText}
input:focus{outline:2px solid AccentColor;outline-offset:2px}
button{width:100%;margin-top:1rem;min-height:48px;border:0;border-radius:10px;background:AccentColor;color:AccentColorText;font:inherit;font-weight:700;cursor:pointer}
button:disabled{opacity:.55;cursor:wait}
#error{min-height:1.5em;margin-top:.85rem;color:#c0392b;line-height:1.5}
#security{font-size:.85rem;opacity:.66;margin-top:1.25rem;margin-bottom:0}
@media (prefers-color-scheme:dark){#error{color:#ff8a80}}
</style>
</head>
<body>
<main>
<h1>${copy.heading}</h1>
<p>${copy.intro}</p>
<form id="pair-form" novalidate>
<label for="code">${copy.label}</label>
<input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" placeholder="${copy.placeholder}" required autofocus>
<button id="submit" type="submit">${copy.button}</button>
<p id="error" role="alert" aria-live="polite"></p>
</form>
<p id="security">${copy.security}</p>
</main>
<script>
(() => {
  const messages = ${strings};
  const form = document.getElementById("pair-form");
  const input = document.getElementById("code");
  const button = document.getElementById("submit");
  const error = document.getElementById("error");
  input.addEventListener("input", () => { input.value = input.value.replace(/\\D/g, "").slice(0, 8); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    const code = input.value.trim();
    if (!/^\\d{8}$/.test(code)) { error.textContent = messages.invalid; input.focus(); return; }
    button.disabled = true;
    button.textContent = ${JSON.stringify(copy.busy)};
    try {
      const response = await fetch("/api/lan/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        credentials: "same-origin",
      });
      if (response.ok) { location.replace("/"); return; }
      error.textContent = response.status === 429 ? messages.locked : messages.invalid;
    } catch {
      error.textContent = messages.failed;
    } finally {
      button.disabled = false;
      button.textContent = ${JSON.stringify(copy.button)};
    }
  });
  // The desktop launcher opens /pair?code=... so the local browser pairs
  // without a second typing step. A phone visits /pair without the query.
  const initial = new URLSearchParams(location.search).get("code") || "";
  if (/^\\d{8}$/.test(initial)) {
    input.value = initial;
    form.requestSubmit();
  }
})();
</script>
</body>
</html>`;
}
