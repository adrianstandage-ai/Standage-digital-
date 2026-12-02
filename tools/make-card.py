#!/usr/bin/env python3
"""Builds Adrian's digital business card: card/adrian/ (page, vCard, QR, icons, manifest).
Run from the repo root:  pip install segno pillow && python3 tools/make-card.py
Edit the details at the top, run it, everything is rebuilt. Same idea as the Adalina card script."""
import os, io, re, json, segno
from urllib.parse import quote
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "card", "adrian")
os.makedirs(OUT, exist_ok=True)

SITE = "https://standagedigital.co.uk"
NAME, SURNAME, ROLE = "Adrian", "Standage", "Websites for local businesses"
PHONE, TEL, WA = "07751 435993", "+447751435993", "447751435993"
EMAIL = "hello@standagedigital.co.uk"
LINE = "Your local website person in Basingstoke. You message me and it's done."
DOES = ["Websites", "Google Business Profile", "Reviews that build trust", "Photo and video gallery", "Quote form to your inbox", "Phone app for the owner"]
AREAS = "Basingstoke, Winchester, Alton, Fleet, Farnham and Newbury"
NAVY, GOLD = "#0A1F44", "#DDB44A"
URL = f"{SITE}/card/adrian/"

def qr_svg(url, scale=8):
    q = segno.make(url, error="h", micro=False); b = io.BytesIO()
    q.save(b, kind="svg", scale=scale, border=2, dark=NAVY, light="#ffffff", xmldecl=False, svgns=True)
    return b.getvalue().decode()

wa_msg = f"Hi {NAME}, I found your digital business card. I'd like a free draft website for my business.\n\nRef: card"
wa_url = f"https://wa.me/{WA}?text={quote(wa_msg, safe='')}"
mail_body = f"Hi {NAME},\n\nI found your digital business card and I'd like to talk about a website for my business.\n\nThanks."
mail_url = f"mailto:{EMAIL}?subject={quote('Website enquiry', safe='')}&body={quote(mail_body, safe='')}"

# vCard
open(os.path.join(OUT, "adrian-standage.vcf"), "w", newline="").write("\r\n".join([
  "BEGIN:VCARD", "VERSION:3.0", f"N:{SURNAME};{NAME};;;", f"FN:{NAME} {SURNAME} - Standage Digital", "ORG:Standage Digital",
  f"TITLE:{ROLE}", f"TEL;TYPE=WORK,VOICE,CELL:{TEL}", f"EMAIL;TYPE=WORK:{EMAIL}", f"URL:{SITE}/",
  "NOTE:Websites for local businesses. Basingstoke, Hampshire.", "END:VCARD", ""]))

# QR files (the QR opens the card with ?src=qr)
qurl = URL + "?src=qr"
big = qr_svg(qurl, 40)
open(os.path.join(OUT, "qr.svg"), "w").write(big)
segno.make(qurl, error="h").save(os.path.join(OUT, "qr.png"), scale=30, border=3, dark=NAVY)
svg = qr_svg(qurl); m = re.search(r'width="(\d+)" height="(\d+)"', svg)
inline = svg.replace(m.group(0), f'viewBox="0 0 {m.group(1)} {m.group(2)}" role="img" aria-label="QR code that opens this card"', 1)

# icons: gold SD monogram on navy
def icon(size, path):
    im = Image.new("RGB", (size, size), NAVY); d = ImageDraw.Draw(im)
    for y in range(size):   # soft glow top right
        pass
    f = None
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        if os.path.exists(p): f = ImageFont.truetype(p, int(size * .42)); break
    f = f or ImageFont.load_default()
    d.rounded_rectangle([size*.09, size*.09, size*.91, size*.91], radius=size*.2, outline=GOLD, width=max(2, size//64))
    d.text((size/2, size/2), "SD", font=f, fill=GOLD, anchor="mm")
    im.save(path)
for s in (180, 192, 512): icon(s, os.path.join(OUT, f"icon-{s}.png"))

json.dump(dict(name="Adrian Standage · Standage Digital", short_name="Adrian", description="Digital business card",
  start_url="/card/adrian/", scope="/card/adrian/", display="standalone", orientation="portrait",
  background_color=NAVY, theme_color=NAVY,
  icons=[dict(src="/card/adrian/icon-192.png", sizes="192x192", type="image/png", purpose="any"),
         dict(src="/card/adrian/icon-512.png", sizes="512x512", type="image/png", purpose="any maskable")]),
  open(os.path.join(OUT, "manifest.webmanifest"), "w"), indent=1)
open(os.path.join(OUT, "sw.js"), "w").write("""// Network first, falls back to the saved copy so the card still opens with no signal.
const C='adrian-card-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith('/card/adrian/'))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request)))});
""")

# photo copy so the card folder is self-contained
Image.open(os.path.join(ROOT, "img", "adrian.jpg")).convert("RGB").resize((360, 360)).save(os.path.join(OUT, "adrian.jpg"), quality=86)

ICON = lambda d: f'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="{d}"/></svg>'
I_CALL = ICON("M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.6 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.6 3.6a1 1 0 01-.25 1z")
I_WA = ICON("M12 2a10 10 0 00-8.6 15L2 22l5.2-1.4A10 10 0 1012 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1.1.1-1.8-.1a12 12 0 01-4.8-3.1 8 8 0 01-1.7-3c-.2-.8.1-1.6.6-2.1.2-.2.4-.2.6-.2h.4c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.5l-.4.5c-.1.1-.2.3-.1.5a6.4 6.4 0 003 2.6c.2.1.4.1.5-.1l.7-.9c.1-.2.3-.2.5-.1l1.6.8c.2.1.4.2.4.3.1.2.1.8-.1 1.3z")
I_SAVE = ICON("M15 12a4 4 0 10-4-4 4 4 0 004 4zm-9 1v-2H4V9h2V7h2v2h2v2H8v2zm9 1c-3 0-8 1.5-8 4.5V21h16v-2.5C23 15.5 18 14 15 14z")
I_MAIL = ICON("M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zm9 7.2L4.5 7v-.5h15V7z")
I_WEB = ICON("M12 2a10 10 0 1010 10A10 10 0 0012 2zm6.9 6h-3a15.7 15.7 0 00-1.4-3.6A8 8 0 0118.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8 8 0 010-4h3.4a16.5 16.5 0 000 4zm.8 2h3a15.7 15.7 0 001.4 3.6A8 8 0 015.1 16zm3-8h-3a8 8 0 014.4-3.6A15.7 15.7 0 008.100 8zM12 20c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 010-4h4.6a14.7 14.7 0 010 4zm.2 5.6A15.7 15.7 0 0015.9 16h3a8 8 0 01-4.4 3.6zM16.3 14a16.5 16.5 0 000-4h3.4a8 8 0 010 4z")
I_SHARE = ICON("M18 16a3 3 0 00-2.1.9L8.9 12.8a3 3 0 000-1.6l6.9-4A3 3 0 1015 5a3 3 0 00.1.8L8.2 9.8a3 3 0 100 4.4l7 4.1A3 3 0 1018 16z")

PAGE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "card-template.html")).read()
rep = dict(NAME=NAME, FULL=f"{NAME} {SURNAME}", ROLE=ROLE, LINE=LINE, PHONE=PHONE, TEL=TEL, WA_URL=wa_url, MAIL_URL=mail_url,
  QR=inline, URL=URL, SITE=SITE, AREAS=AREAS, EMAIL=EMAIL,
  DOES="".join(f"<li>{x}</li>" for x in DOES),
  I_CALL=I_CALL, I_WA=I_WA, I_SAVE=I_SAVE, I_MAIL=I_MAIL, I_WEB=I_WEB, I_SHARE=I_SHARE)
for k, v in rep.items(): PAGE = PAGE.replace("{{" + k + "}}", v)
open(os.path.join(OUT, "index.html"), "w").write(PAGE)
print("card built:", OUT)
