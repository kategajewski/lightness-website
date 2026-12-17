type Message = { subject: string; text: string };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function renderReikiMasterEmailHtml(message: Message, options: { portalUrl?: string; actionUrl?: string; actionLabel?: string } = {}) {
  let link: URL | undefined;
  const actionUrl = options.actionUrl || options.portalUrl;
  if (actionUrl) {
    try {
      const parsed = new URL(actionUrl);
      if (!parsed.username && !parsed.password && (parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)))) link = parsed;
    } catch { /* The complete plain-text message remains available. */ }
  }
  const action = link ? `<a href="${escapeHtml(link.toString())}" style="display:inline-block;background:#f2ddd3;border:1px solid #f2ddd3;border-radius:10px;padding:14px 22px;color:#1f1c19;font-family:Karla,Arial,sans-serif;font-size:14px;text-decoration:none">${escapeHtml(options.actionLabel || "Open your student portal")}</a>` : "";
  let actionRenderedInline = false;
  const paragraphs = message.text.split(/\n\s*\n/).map((paragraph) => {
    const content = paragraph.split("\n").map((line) => {
      // Replace only the approved action URL on its own line. Other message
      // text remains escaped, including arbitrary URLs and HTML-like input.
      if (action && !actionRenderedInline && (line.trim() === link!.toString() || line.trim() === actionUrl?.trim())) {
        actionRenderedInline = true;
        return action;
      }
      return escapeHtml(line);
    }).join("\n");
    return `<p style="margin:0 0 18px;white-space:pre-line;font-family:Karla,Arial,sans-serif;font-size:16px;line-height:1.75;color:#1f1c19">${content}</p>`;
  }).join("");
  const fallbackAction = action && !actionRenderedInline ? `<p style="margin:26px 0 8px">${action}</p>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(message.subject)}</title></head><body style="margin:0;background:#f5eee3;color:#1f1c19"><table role="presentation" style="width:100%;border-spacing:0"><tr><td style="padding:28px 14px"><table role="presentation" style="max-width:620px;width:100%;margin:auto;border-spacing:0;background:#f5eee3;border:1px solid #c9a24a;border-radius:26px"><tr><td style="padding:34px 28px 22px;border-bottom:1px solid #c9a24a;background:#23403a;color:#f5eee3"><p style="font-family:Karla,Arial,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;margin:0 0 12px">The Lightness of Being</p><p style="font-family:'Cormorant Garamond',Georgia,serif;font-size:39px;line-height:1.1;margin:0;color:#f5eee3">Reiki Rising</p><p style="font-family:Karla,Arial,sans-serif;font-size:13px;line-height:1.6;margin:12px 0 0">Usui / Holy Fire® III Reiki Master Teacher Program</p></td></tr><tr><td style="padding:28px"><h1 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:400;font-size:29px;line-height:1.25;margin:0 0 24px">${escapeHtml(message.subject)}</h1>${paragraphs}${fallbackAction}</td></tr><tr><td style="padding:22px 28px;border-top:1px solid #c9a24a;background:#23403a;font-family:Karla,Arial,sans-serif;font-size:12px;line-height:1.6;color:#f5eee3">Be The Lightness Inc.<br>Questions? kate@bethelightness.com</td></tr></table></td></tr></table></body></html>`;
}
