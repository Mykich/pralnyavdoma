"""
Оновлює статичну копію прайсу в index.html і js/prices-data.js (калькулятор) з єдиного джерела цін.

    python tools/build_prices.py [шлях до prices.json]   # за замовчуванням ../mini/catalog/prices.json

Ціни НЕ редагуються в index.html вручну: змінюються в mini/catalog/prices.json,
після чого запускається цей скрипт (і js/prices.js підтягує їх на сайті з API).
Розмітка має збігатися з js/prices.js.
"""

import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, "index.html")
DATA_JS = os.path.join(ROOT, "js", "prices-data.js")
DEFAULT_JSON = os.path.join(ROOT, "..", "mini", "catalog", "prices.json")


def fmt(item):
    unit = f" / {item['unit']}" if item.get("unit", "шт") != "шт" else ""
    return f"{item['price']} ₴{unit}"


def render_ids(data, ids):
    by_id = {i["id"]: i for i in data["items"]}
    return "".join(
        f'<li><span>{html.escape(by_id[int(i)]["name"], quote=False)}</span><span class="price">{fmt(by_id[int(i)])}</span></li>'
        for i in ids.split(",") if int(i) in by_id
    )


def render_sections(data, keys):
    titles = {s["key"]: s["title"] for s in data["sections"]}
    out = []
    for n, key in enumerate(keys.split(",")):
        rows = [i for i in data["items"] if i["section"] == key]
        if not rows:
            continue
        if n > 0:
            out.append(f'<tr data-section="{key}"><td colspan="2" class="modal__table-group">{html.escape(titles.get(key, key), quote=False)}</td></tr>')
        out += [f"<tr><td>{html.escape(i['name'], quote=False)}</td><td>{fmt(i)}</td></tr>" for i in rows]
    return "".join(out)


def render_b2b(data):
    b2b = data["b2b"]
    frm = "від " if b2b.get("price_from") else ""
    rows = "".join(f"<li>{html.escape(i['name'], quote=False)} — {frm}{i['price']} ₴ / {b2b['unit']}</li>" for i in b2b["items"][:3])
    return rows + f"<li>Мінімальне B2B-замовлення — {b2b['min_kg']} кг або {b2b['min_amount']} ₴</li>"


def render_delivery(data):
    out = []
    for z in data["delivery"]["zones"]:
        if z["price"]:
            cost = f"<strong>{z['price']} ₴</strong>" + (f"<small>безкоштовно від {z['free_from']} ₴</small>" if z.get("free_from") else "")
        else:
            cost = "<strong>Безкоштовно</strong>"
        out.append(f"<tr><td>{html.escape(z['name'], quote=False)}</td><td>{cost}</td></tr>")
    return "".join(out)


def money(n):
    return f"{int(n):,}".replace(",", "\u00a0")


def render_private(data):
    """Рівні абонемента Private. Розмітка має збігатися з js/prices.js (renderPrivate)."""
    out = []
    for t in data["private"]["tiers"]:
        w = t.get("windows_per_week", 1)
        windows = "закріплене вікно забору раз на тиждень" if w == 1 else f"закріплені вікна забору {w} рази на тиждень"
        lis = [f"<li>знижка {t['discount']}% одразу, без накопичення</li>", f"<li>{windows}</li>"]
        if t.get("free"):
            lis.append(f"<li>без доплати: {html.escape(', '.join(t['free']), quote=False)}</li>")
        out.append(
            f'<div class="private__tier"><p class="private__price"><strong>{money(t["amount"])} ₴</strong> / місяць</p>'
            f'<ul>{"".join(lis)}</ul></div>'
        )
    return "".join(out)


def render_club(data):
    return "".join(f"<li><strong>{c['discount']}%</strong> від {c['from']} ₴</li>" for c in data["club"])


def render_inspection(data):
    t = ", ".join(data["inspection_only"])
    return t[:1].upper() + t[1:] + "."


def write_data_js(data):
    """Статична копія для калькулятора (js/calc.js), якщо API не відповів."""
    keep = {k: data[k] for k in ("version", "sections", "items", "delivery", "club") if k in data}
    keep["items"] = [{k: i[k] for k in ("id", "section", "name", "price", "unit") if k in i} for i in keep["items"]]
    body = json.dumps(keep, ensure_ascii=False, separators=(",", ":"))
    with open(DATA_JS, "w", encoding="utf-8") as f:
        f.write("// Згенеровано tools/build_prices.py — не редагувати вручну.\n")
        f.write("window.PRICES_FALLBACK = " + body + ";\n")


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_JSON
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    with open(INDEX, encoding="utf-8") as f:
        text = f.read()

    text = re.sub(
        r'(<ul class="prices__list" data-price-ids="([\d,]+)">)(.*?)(</ul>)',
        lambda m: m.group(1) + render_ids(data, m.group(2)) + m.group(4), text, flags=re.S)
    text = re.sub(
        r'(<tbody data-price-sections="([\w,]+)">)(.*?)(</tbody>)',
        lambda m: m.group(1) + render_sections(data, m.group(2)) + m.group(4), text, flags=re.S)
    text = re.sub(
        r'(<ul class="b2b__list" data-price-b2b>)(.*?)(</ul>)',
        lambda m: m.group(1) + render_b2b(data) + m.group(3), text, flags=re.S)

    d = data.get("delivery")
    if d:
        text = re.sub(r'(<tbody data-delivery>)(.*?)(</tbody>)',
                      lambda m: m.group(1) + render_delivery(data) + m.group(3), text, flags=re.S)
        text = re.sub(r'(<span data-delivery-min>)(.*?)(</span>)',
                      lambda m: m.group(1) + str(d["min_order_outside"]) + m.group(3), text)
        text = re.sub(r'(<(span|strong) data-turnaround>)(.*?)(</\2>)',
                      lambda m: m.group(1) + html.escape(d["turnaround"], quote=False) + m.group(4), text)
    if data.get("private", {}).get("tiers"):
        text = re.sub(r'(<div class="private__tiers" data-private>)(.*?)(</div>\s*<p class="private__foot">)',
                      lambda m: m.group(1) + render_private(data) + m.group(3), text, flags=re.S)
    if data.get("club"):
        text = re.sub(r'(<ul class="club__list" data-club>)(.*?)(</ul>)',
                      lambda m: m.group(1) + render_club(data) + m.group(3), text, flags=re.S)
    if data.get("inspection_only"):
        text = re.sub(r'(<p data-inspection>)(.*?)(</p>)',
                      lambda m: m.group(1) + html.escape(render_inspection(data), quote=False) + m.group(3), text, flags=re.S)

    with open(INDEX, "w", encoding="utf-8") as f:
        f.write(text)
    write_data_js(data)
    print(f"✅ index.html оновлено з {path} (версія {data['version']})")


if __name__ == "__main__":
    main()
