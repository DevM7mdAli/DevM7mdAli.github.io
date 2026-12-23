/**
 * The 1200x630 picture a shared link shows: the site's night stage, lit in the
 * project's colour, with its screen on one side and its name on the other.
 */

export const CARD = { width: 1200, height: 630 };

/** Bump when the design below changes, so apps fetch the new picture. */
export const CARD_VERSION = 1;

export const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Only colours reach the stylesheet, whatever was typed in the CMS. */
const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : "#5b6478");

/** Longest text that stays inside three lines beside the screen. */
const LEAD_MAX = 118;

/**
 * A first sentence trimmed to the card. It stops before a list or a bracket
 * that wouldn't fit, else at a comma, so what is left still reads as whole.
 */
export function cardLead(text) {
  if (text.length <= LEAD_MAX) return text;
  const head = text.slice(0, LEAD_MAX);
  const open = head.lastIndexOf("(") > head.lastIndexOf(")") ? head.lastIndexOf(" (") : -1;
  for (const at of [head.indexOf(": "), open, head.lastIndexOf(", ")]) {
    if (at > 45) return `${head.slice(0, at)}.`;
  }
  return `${head.slice(0, head.lastIndexOf(" ")).replace(/ (and|or|the|a|of|for|with|to)$/, "")}…`;
}

/**
 * @param {{title: string, lead: string, color: string, screens: string[], logo?: string | null}} card
 *   `screens` and `logo` are data URIs, front screen last.
 */
export function cardHtml({ title, lead, color, screens, logo }) {
  const size = title.length < 9 ? 104 : title.length < 13 ? 84 : title.length < 24 ? 74 : 62;
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600&family=JetBrains+Mono:wght@500&display=block">
<style>
*{margin:0;box-sizing:border-box}
body{--glow:${safeColor(color)};position:relative;width:${CARD.width}px;height:${CARD.height}px;overflow:hidden;background:#07080a;color:#f2f2f2;font-family:"Space Grotesk"}
.aura{position:absolute;inset:0;background:radial-gradient(620px 520px at 78% 50%,color-mix(in srgb,var(--glow) 72%,transparent),transparent 74%),radial-gradient(900px 300px at 80% 110%,color-mix(in srgb,var(--glow) 30%,transparent),transparent 70%)}
.stage{position:absolute;inset:0;perspective:1500px}
.screen{position:absolute;left:590px;top:86px;width:760px;aspect-ratio:16/10;object-fit:cover;border-radius:14px;transform:rotateY(-21deg) rotateX(6deg);box-shadow:0 0 0 1px #ffffff2e,0 0 90px color-mix(in srgb,var(--glow) 60%,transparent),0 40px 80px #000a}
.pair .screen:first-child{left:710px;top:36px;width:560px;opacity:.9}
.pair .screen:last-child{left:580px;top:176px;width:640px}
.mark{position:absolute;left:720px;top:140px;width:350px;height:350px;padding:44px;border-radius:70px;background:#17181d;transform:rotateY(-21deg) rotateX(6deg);box-shadow:0 0 0 1px #ffffff2e,0 0 110px color-mix(in srgb,var(--glow) 70%,transparent),0 40px 80px #000a}
.mark img,.tile img{display:block;width:100%;height:100%;object-fit:contain}
.mark img{border-radius:34px}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,#07080a 36%,#07080a99 48%,transparent 60%)}
.copy{position:absolute;left:64px;top:64px;bottom:58px;width:510px;display:flex;flex-direction:column;justify-content:flex-end}
.site{position:absolute;top:0;left:0;font:500 21px "JetBrains Mono";color:#a9abb2}
.tile{width:92px;height:92px;margin-bottom:30px;padding:11px;border-radius:23px;background:#17181d;box-shadow:0 0 0 1px #ffffff22}
.tile img{border-radius:12px}
h1{font-size:${size}px;font-weight:600;line-height:.98;letter-spacing:-.045em;text-wrap:balance}
p{margin-top:22px;font-size:29px;font-weight:500;line-height:1.36;letter-spacing:-.01em;color:#c4c5ca;text-wrap:pretty;white-space:pre-line}
</style>
<div class="aura"></div>
<div class="stage ${screens.length > 1 ? "pair" : ""}">${
    screens.length
      ? screens.map((src) => `<img class="screen" src="${src}">`).join("")
      : logo
        ? `<div class="mark"><img src="${logo}"></div>`
        : ""
  }</div>
<div class="shade"></div>
<div class="copy">
  <div class="site">mohammed.win</div>
  ${logo && screens.length ? `<div class="tile"><img src="${logo}"></div>` : ""}
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(lead)}</p>
</div></html>`;
}
