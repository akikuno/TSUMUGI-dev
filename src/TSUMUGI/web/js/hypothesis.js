// Hypothesis cards page: loads the card data, then draws the phenotype picker, the ranked list and the card.
import { LEVELS, groupedOptions, orderAcrossTerms, shortName, termsUnder } from "./hypothesisLevels.js";

const URL_CARDS = "./data/hypothesis/cards.json.gz";
const URL_LEVELS = "./data/hypothesis/levels.json";

async function fetchOk(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response;
}

async function loadCards() {
    const response = await fetchOk(URL_CARDS);
    if (window.pako) {
        return JSON.parse(window.pako.ungzip(new Uint8Array(await response.arrayBuffer()), { to: "string" }));
    }
    // Without pako (CDN unreachable), decompress with the browser's own gzip support.
    return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
}

let CARDS, LEVELDATA;
try {
    [CARDS, LEVELDATA] = await Promise.all([loadCards(), fetchOk(URL_LEVELS).then((response) => response.json())]);
} catch (err) {
    document.getElementById("status").textContent = "Could not load the hypothesis cards.";
    throw err;
}

// Hypothesis card rendering with pictograms (same visual language as the paper figures).
// Accent (orange) marks the underexplored gene; everything else is drawn in the main ink colour.
const INK = "#444", DARK = "#d65f00", KNOWN = "#333", GREY = "#9a9a9a", LIGHT = "#e6e6e6";
const COUNTED = new Set(["Direct relation", "Ligand–receptor", "Shared ligand", "Shared receptor", "Protein family",
    "Shared GO-MF", "Shared pathway", "Functional network", "Physical interaction"]);
const GLYPH_KIND = { "Direct relation": "direct", "Ligand–receptor": "ligand", "Shared ligand": "shared_lr", "Shared receptor": "shared_lr",
    "Protein family": "family", "Shared GO-MF": "function", "Shared pathway": "pathway", "Functional network": "network", "Physical interaction": "physical" };
const GLYPH_LABEL = { direct: "direct, signed", ligand: "ligand–receptor", shared_lr: "shared ligand or receptor", family: "protein family",
    function: "shared function", pathway: "shared pathway", network: "functional network", physical: "physical interaction" };

/** SVG pictogram for one relation type, 72x44 viewBox, drawn in the accent colour. */
function glyphSVG(kind, color = INK) {
    const disc = (x, y, r = 6, c = color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
    let body = "";
    switch (kind) {
        case "direct":
            body = `${disc(14, 24)}${disc(58, 24)}<path d="M22 24 H46" stroke="${color}" stroke-width="2.5"/><path d="M46 19 L52 24 L46 29 Z" fill="${color}"/>` +
                `<text x="36" y="12" font-size="10" text-anchor="middle" fill="${color}">+ / −</text>`; break;
        case "ligand":
            body = `${disc(14, 24)}<path d="M22 24 H44" stroke="${color}" stroke-width="2" stroke-dasharray="3 3"/>` +
                `<path d="M58 12 A13 13 0 0 0 58 36" stroke="${color}" stroke-width="5" fill="none"/><path d="M58 36 V44" stroke="${color}" stroke-width="3"/>`; break;
        case "shared_lr":
            body = `${disc(36, 9)}<path d="M36 15 L16 24 M36 15 L56 24" stroke="${color}" stroke-width="2" stroke-dasharray="3 3"/>` +
                `<path d="M8 30 A9 9 0 0 1 24 30" stroke="${color}" stroke-width="4" fill="none"/><path d="M48 30 A9 9 0 0 1 64 30" stroke="${color}" stroke-width="4" fill="none"/>` +
                `<path d="M16 32 V44 M56 32 V44" stroke="${color}" stroke-width="3"/>`; break;
        case "family":
            body = `<polygon points="14,12 24,18 24,30 14,36 4,30 4,18" fill="${color}"/><polygon points="58,12 68,18 68,30 58,36 48,30 48,18" fill="${color}"/>` +
                `<text x="36" y="29" font-size="16" text-anchor="middle" fill="${color}">≈</text>`; break;
        case "function":
            body = `${disc(14, 30)}${disc(58, 30)}<rect x="29" y="4" width="14" height="14" fill="#fff" stroke="${color}" stroke-width="2"/>` +
                `<path d="M14 24 L36 18 M58 24 L36 18" stroke="${color}" stroke-width="2"/>`; break;
        case "pathway":
            body = `${disc(10, 24)}${disc(27, 24, 4.5, LIGHT)}<circle cx="27" cy="24" r="4.5" fill="none" stroke="${color}" stroke-width="2"/>` +
                `${disc(45, 24, 4.5, LIGHT)}<circle cx="45" cy="24" r="4.5" fill="none" stroke="${color}" stroke-width="2"/>${disc(62, 24)}` +
                `<path d="M16 24 H22 M31 24 H40 M49 24 H55" stroke="${color}" stroke-width="2"/>`; break;
        case "network":
            body = `<path d="M14 24 L30 8 L42 32 L58 24 M14 24 L42 32 M30 8 L58 24 M14 24 L46 14 L58 24" stroke="${LIGHT}" stroke-width="2" fill="none"/>` +
                `${disc(14, 24)}${disc(58, 24)}${disc(30, 8, 3.5, GREY)}${disc(42, 32, 3.5, GREY)}${disc(46, 14, 3.5, GREY)}`; break;
        case "physical":
            body = `${disc(29, 24, 11)}<circle cx="43" cy="24" r="11" fill="${color}" fill-opacity="0.7" stroke="#fff" stroke-width="1.5"/>`; break;
        default:
            body = disc(36, 24);
    }
    return `<svg class="glyph" viewBox="0 0 72 44" width="72" height="44" aria-hidden="true">${body}</svg>`;
}


/** Pictograms for the MP top-level organ systems (48x48 viewBox, near-black), chosen from the card's organ_ids. */
const ORGAN_ICON = {
    "MP:0005386": `<ellipse cx="28" cy="28" rx="12" ry="7" fill="#333"/><circle cx="39" cy="26" r="5.5" fill="#333"/><circle cx="37" cy="20" r="3.2" fill="#333" stroke="#fff"/><circle cx="42" cy="25" r="1" fill="#fff"/><path d="M16 28 C13 28 12 24 13 21" fill="none" stroke="#333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 21 H9 M2 28 H9 M4 35 H11" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    "MP:0003631": `<circle cx="24" cy="22" r="7" fill="#333"/><path d="M24 29 V44 M24 15 L14 6 M24 15 L34 6 M17 22 L6 20 M31 22 L42 20" stroke="#333" stroke-width="2.5"/>`,
    "MP:0005389": `<circle cx="18" cy="28" r="8" fill="none" stroke="#333" stroke-width="2.5"/><path d="M18 36 V46 M13 41 H23" stroke="#333" stroke-width="2.5"/><circle cx="32" cy="20" r="7" fill="none" stroke="#333" stroke-width="2.5"/><path d="M37 15 L45 7 M39 7 H45 V13" stroke="#333" stroke-width="2.5" fill="none"/>`,
    "MP:0005376": `<path d="M24 4 C26 12 36 18 36 29 C36 37 31 43 24 43 C17 43 12 37 12 29 C12 23 16 20 18 15 C20 19 22 20 23 18 C24 14 23 9 24 4 Z" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 43 C20 43 18 39 18 35 C18 31 22 29 24 25 C26 29 30 31 30 35 C30 39 28 43 24 43 Z" fill="#333"/>`,
    "MP:0005397": `<circle cx="16" cy="18" r="8" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="16" cy="18" r="3" fill="#333"/><circle cx="33" cy="22" r="8" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="33" cy="22" r="3" fill="#333"/><circle cx="23" cy="36" r="8" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="23" cy="36" r="3" fill="#333"/>`,
    "MP:0005390": `<path d="M12 8 C6 8 6 16 11 16 L31 36 C28 42 34 46 38 42 C42 38 40 32 34 33 L14 13 C18 9 14 6 12 8 Z M9 11 C4 12 6 20 11 17 M37 39 C42 42 44 34 38 33" fill="none" stroke="#333" stroke-width="2.5"/>`,
    "MP:0005391": `<path d="M4 24 C12 10 36 10 44 24 C36 38 12 38 4 24 Z" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="24" cy="24" r="7" fill="#333"/><circle cx="26" cy="22" r="2" fill="#fff"/>`,
    "MP:0005387": `<path d="M24 20 V44 M24 20 L10 6 M24 20 L38 6 M14 10 L18 6 M34 10 L30 6" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    "MP:0005378": `<rect x="6" y="18" width="36" height="12" rx="2" fill="none" stroke="#333" stroke-width="2.5"/><path d="M12 18 V24 M18 18 V22 M24 18 V24 M30 18 V22 M36 18 V24" stroke="#333" stroke-width="2"/>`,
    "MP:0005375": `<circle cx="24" cy="24" r="16" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="24" cy="24" r="9" fill="#333" fill-opacity="0.15"/><circle cx="34" cy="16" r="3" fill="#333"/>`,
    "MP:0005377": `<path d="M18 14 C18 4 34 4 34 16 C34 24 26 26 26 34 C26 40 18 42 16 36" fill="none" stroke="#333" stroke-width="2.5"/><path d="M24 14 C24 10 30 10 30 16 C30 20 26 20 26 26" fill="none" stroke="#333" stroke-width="2"/>`,
    "MP:0010771": `<path d="M6 30 H42 M6 38 H42" stroke="#333" stroke-width="2.5"/><path d="M14 30 C14 20 10 18 12 8 M24 30 C24 20 20 18 22 8 M34 30 C34 20 30 18 32 8" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round"/>`,
    "MP:0005385": `<path d="M24 42 C8 30 4 20 10 13 C15 8 22 11 24 16 C26 11 33 8 38 13 C44 20 40 30 24 42 Z" fill="#333"/>`,
    "MP:0005371": `<ellipse cx="24" cy="32" rx="9" ry="8" fill="#333"/><circle cx="11" cy="22" r="4" fill="#333"/><circle cx="19" cy="14" r="4" fill="#333"/><circle cx="29" cy="14" r="4" fill="#333"/><circle cx="37" cy="22" r="4" fill="#333"/>`,
    "MP:0005382": `<path d="M12 20 C12 8 36 8 36 20 C36 26 32 28 32 32 V38 H16 V32 C16 28 12 26 12 20 Z" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="19" cy="21" r="3" fill="#333"/><circle cx="29" cy="21" r="3" fill="#333"/><path d="M20 38 V43 M24 38 V43 M28 38 V43" stroke="#333" stroke-width="2"/>`,
    "MP:0005379": `<circle cx="24" cy="24" r="8" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="24" r="2.5" fill="#333"/><path d="M24 14 V4 M20 8 L24 4 L28 8" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="36" r="1.8" fill="#333"/><circle cx="28" cy="36" r="1.8" fill="#333"/><path d="M6 44 C18 40 30 40 42 44" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    "MP:0005367": `<path d="M30 8 C16 8 10 20 14 30 C17 38 26 40 30 34 C27 30 27 26 30 24 C36 20 38 8 30 8 Z" fill="none" stroke="#333" stroke-width="2.5"/><path d="M30 24 V44" stroke="#333" stroke-width="2.5"/>`,
    "MP:0001186": `<circle cx="24" cy="24" r="16" fill="none" stroke="#333" stroke-width="2.5"/><path d="M24 8 A16 16 0 0 1 24 40 Z" fill="#333"/>`,
    "MP:0010768": `<path d="M24 6 V42 M10 18 H38" stroke="#333" stroke-width="3" stroke-linecap="round"/>`,
    "MP:0005380": `<path d="M24 10 C10 10 8 36 22 38 C34 40 38 28 32 22 C28 18 24 20 24 10 Z" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="29" cy="28" r="2" fill="#333"/>`,
};
const MOUSE_ICON = `<ellipse cx="22" cy="28" rx="16" ry="9" fill="#333"/><circle cx="37" cy="25" r="7" fill="#333"/><circle cx="35" cy="18" r="4" fill="#333" stroke="#fff"/><circle cx="42" cy="19" r="4" fill="#333" stroke="#fff"/><circle cx="42" cy="25" r="1.2" fill="#fff"/><path d="M6 28 C2 28 0 22 2 18" stroke="#333" stroke-width="2.5" fill="none"/>`;

/** Organ-system pictogram by MP top-level id (mouse when unknown). */
function organIcon(id, size = 40) {
    const body = ORGAN_ICON[id] || MOUSE_ICON;
    return `<svg class="organ-icon" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

/** Phenotype pictogram: the organ-system icon of the card's term. */
function phenotypeIcon(card) {
    const organ = (card.organ_ids || []).find((id) => ORGAN_ICON[id]);
    const body = organ ? ORGAN_ICON[organ] : MOUSE_ICON;
    return `<svg class="pheno-icon" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">${body}</svg>`;
}

function el(doc, tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Chip for the direction check. "Not assessed" in the data means there was no direction to compare. */
function chip(doc, consistency, reason = "") {
    const span = doc.createElement("span");
    const cls = consistency === "Consistent" ? "consistent" : consistency === "Inconsistent" ? "inconsistent" : "na";
    span.className = `chip ${cls}`;
    span.textContent = cls === "na" ? "Not testable" : consistency;
    if (reason) span.title = reason;
    return span;
}

function renderRows(tbody, cards, onSelect, options = {}) {
    const doc = tbody.ownerDocument;
    const rows = cards.map((card) => {
        const row = doc.createElement("tr");
        const rank = el(doc, "td", "rank" + (card.rank_within_term === 1 ? " top" : ""), String(card.rank_within_term));
        const unknown = doc.createElement("td");
        const button = el(doc, "button", "gene", card.unknown_gene);
        button.type = "button";
        button.setAttribute("aria-label", `Open card for ${card.unknown_gene} and ${card.known_gene}`);
        button.addEventListener("click", () => {
            for (const other of tbody.querySelectorAll?.("button.gene") ?? []) other.removeAttribute("aria-current");
            for (const other of tbody.querySelectorAll?.("tr.selected") ?? []) other.classList.remove("selected");
            button.setAttribute("aria-current", "true");
            row.classList?.add("selected");
            onSelect(card);
        });
        unknown.append(button);
        const known = doc.createElement("td");
        if (card.known_mgi) appendLink(known, card.known_gene, `https://www.informatics.jax.org/marker/${encodeURIComponent(card.known_mgi)}`);
        else known.textContent = card.known_gene;
        const cells = [rank, unknown, known];
        if (options.showTerm) cells.push(el(doc, "td", "term", card.mp_term_name));
        const count = el(doc, "td", "", String(card.relation_count));
        const counted = [...new Set(card.linking_evidence.map((e) => e.type).filter((type) => COUNTED.has(type)))];
        const top = el(doc, "td", "relations");
        for (const type of counted) {
            const item = el(doc, "span", "relation", type);
            if (item.insertAdjacentHTML) item.insertAdjacentHTML("afterbegin", glyphSVG(GLYPH_KIND[type] || "other"));
            top.append(item);
        }
        const cons = doc.createElement("td");
        cons.append(chip(doc, card.consistency, card.regulatory_structure));
        row.append(...cells, count, top, cons);
        return row;
    });
    tbody.replaceChildren(...rows);
}

function appendLink(parent, label, url) {
    const link = parent.ownerDocument.createElement("a");
    link.textContent = label;
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    parent.append(link);
}

function appendRich(parent, text) {
    const links = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|\bPMID\s*:?\s*(\d+)/g;
    let start = 0;
    for (const match of text.matchAll(links)) {
        parent.append(text.slice(start, match.index));
        if (match[3]) appendLink(parent, `PMID ${match[3]}`, `https://pubmed.ncbi.nlm.nih.gov/${match[3]}/`);
        else appendLink(parent, match[1], match[2]);
        start = match.index + match[0].length;
    }
    parent.append(text.slice(start));
}

function appendEvidence(parent, entries) {
    const doc = parent.ownerDocument;
    const list = el(doc, "ul", "evidence");
    for (const entry of entries) {
        const item = el(doc, "li", COUNTED.has(entry.type) ? "counted" : "shown");
        item.append(el(doc, "span", "etype", entry.type));
        appendRich(item, entry.text);
        list.append(item);
    }
    parent.append(list);
}

function knownSummary(entries) {
    const text = entries.map((e) => e.text).join(" ");
    const pmids = new Set([...text.matchAll(/PMID (\d+)/g)].map((m) => m[1]));
    const years = [...text.matchAll(/\((\d{4})\)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const terms = text.split(";").map((t) => t.split(". [PMID")[0].trim()).filter(Boolean);
    const span = years.length ? (years[0] === years[years.length - 1] ? `${years[0]}` : `${years[0]}–${years[years.length - 1]}`) : "";
    return { papers: pmids.size, span, terms };
}

function geneNode(doc, letter, symbol, color, url, mgi) {
    const box = el(doc, "div", "gene-node");
    const size = letter.length > 3 ? 11 : letter.length > 1 ? 13 : 18;
    box.innerHTML = `<svg viewBox="0 0 48 48" width="52" height="52" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="${color}"/><text x="24" y="${24 + size * 0.36}" font-size="${size}" font-weight="700" text-anchor="middle" fill="#fff">${letter}</text></svg>`;
    const name = el(doc, "div", "gene-name");
    appendLink(name, symbol, url);
    name.style.color = color;
    box.append(name);
    if (mgi) {
        const id = el(doc, "div", "gene-mgi");
        appendLink(id, mgi, `https://www.mousephenotype.org/data/genes/${encodeURIComponent(mgi)}`);
        box.append(id);
    }
    return box;
}

function predictionRows(doc, topRelation) {
    const rows = topRelation === "Direct relation" || topRelation === "Ligand–receptor"
        ? [["both", "≈", ["MGI"], "shared pathway"], ["both", "≠", ["IMPC", "MGI"], "separate pathways"]]
        : topRelation === "Protein family"
            ? [["both", ">", ["IMPC", "MGI"], "redundancy"], ["both", "≈", ["IMPC"], "no redundancy"]]
            : [["both", ">", ["IMPC", "MGI"], "shared process"], ["both", "≈", ["IMPC"], "independent"]];
    const wrap = el(doc, "div", "pred-rows");
    for (const [a, sign, others, label] of rows) {
        const row = el(doc, "div", "pred-row");
        row.append(el(doc, "span", "mini", a), el(doc, "span", "sign", sign));
        for (const o of others) row.append(el(doc, "span", `mini ${o === "IMPC" ? "x" : "y"}`, o));
        row.append(el(doc, "span", "pred-label", `→ ${label}`));
        row.title = "both = double knockout; IMPC = single knockout of the underexplored gene; MGI = single knockout of the literature gene";
        wrap.append(row);
    }
    return wrap;
}

function renderCard(article, card, geneUrl) {
    const doc = article.ownerDocument;
    article.replaceChildren();
    const close = el(doc, "button", "card-close", "Close");
    close.type = "button";
    close.addEventListener("click", () => { article.hidden = true; });
    article.append(close);
    // header: the pair and the phenotype
    const head = el(doc, "div", "card-head");
    head.append(geneNode(doc, "IMPC", card.unknown_gene, DARK, geneUrl(card.unknown_gene), card.unknown_mgi));
    head.append(el(doc, "div", "times", "×"));
    head.append(geneNode(doc, "MGI", card.known_gene, KNOWN, geneUrl(card.known_gene), card.known_mgi));
    const pheno = el(doc, "div", "pheno");
    pheno.innerHTML = phenotypeIcon(card);
    pheno.append(el(doc, "div", "pheno-name", card.mp_term_name), el(doc, "div", "pheno-id", `${card.mp_term_id} · rank ${card.rank_within_term}`));
    head.append(pheno);
    article.append(head);

    const sec = (title) => { const s = el(doc, "section", "card-sec"); s.append(el(doc, "h4", "", title)); article.append(s); return s; };

    // known evidence
    const ks = knownSummary(card.known_evidence);
    const known = sec(`Known evidence for ${card.known_gene}`);
    const krow = el(doc, "div", "known-row");
    krow.innerHTML = `<svg viewBox="0 0 40 48" width="40" height="48" aria-hidden="true"><rect x="4" y="3" width="32" height="42" rx="4" fill="#fff" stroke="#333" stroke-width="2.5"/><path d="M11 15 H29 M11 24 H29 M11 33 H23" stroke="#333" stroke-width="2.5"/></svg>`;
    const ktext = el(doc, "div", "known-text");
    // terms are listed by closeness to the card's phenotype (the term itself first); the full list with papers is under "Evidence with sources"
    const nTerms = ks.terms.length;
    ktext.append(el(doc, "div", "known-main", `${nTerms} term${nTerms === 1 ? "" : "s"}, ${ks.papers} paper${ks.papers === 1 ? "" : "s"}${ks.span ? `, ${ks.span}` : ""}`));
    const closest = ks.terms.slice(0, 3).join(" · ") + (nTerms > 3 ? ` · +${nTerms - 3} more` : "");
    ktext.append(el(doc, "div", "known-terms", closest));
    krow.append(ktext);
    known.append(krow);

    // linking evidence as glyphs
    const link = sec("Linking evidence");
    const strip = el(doc, "div", "glyph-strip");
    const seen = new Set();
    for (const e of card.linking_evidence) {
        const kind = GLYPH_KIND[e.type];
        if (!kind || seen.has(kind)) continue;
        seen.add(kind);
        const tile = el(doc, "div", "glyph-tile");
        tile.innerHTML = glyphSVG(kind);
        tile.append(el(doc, "div", "glyph-label", GLYPH_LABEL[kind]));
        tile.title = e.text;
        strip.append(tile);
    }
    link.append(strip);
    const shown = card.linking_evidence.filter((e) => !COUNTED.has(e.type));
    if (shown.length) link.append(el(doc, "div", "shown-only", `Shown, not counted: ${shown.map((e) => e.type).join(", ")}`));

    // regulatory structure
    const reg = sec("Regulatory structure");
    const rrow = el(doc, "div", "reg-row");
    const st = card.structure_type;
    if (st === "Activation" || st === "Inhibition") {
        const sign = st === "Activation" ? "+" : "−";
        const head2 = st === "Activation" ? `<path d="M100 20 L112 26 L100 32 Z" fill="#333"/>` : `<path d="M110 14 V38" stroke="#333" stroke-width="3"/>`;
        rrow.innerHTML = `<svg viewBox="0 0 190 52" width="190" height="52" aria-hidden="true"><circle cx="26" cy="26" r="20" fill="${DARK}"/><text x="26" y="30" font-size="10" font-weight="700" text-anchor="middle" fill="#fff">IMPC</text>` +
            `<path d="M48 26 H110" stroke="#333" stroke-width="2.5"/>${head2.replace("M100 20 L112 26 L100 32", "M110 20 L122 26 L110 32").replace("M110 14 V38", "M120 14 V38")}<text x="80" y="16" font-size="14" text-anchor="middle" fill="#333">${sign}</text>` +
            `<circle cx="154" cy="26" r="20" fill="${KNOWN}"/><text x="154" y="30" font-size="11" font-weight="700" text-anchor="middle" fill="#fff">MGI</text></svg>`;
    } else if (st === "Parallel") {
        rrow.innerHTML = `<svg viewBox="0 0 190 52" width="190" height="52" aria-hidden="true"><circle cx="50" cy="26" r="20" fill="${DARK}"/><text x="50" y="30" font-size="10" font-weight="700" text-anchor="middle" fill="#fff">IMPC</text><circle cx="130" cy="26" r="20" fill="${KNOWN}"/><text x="130" y="30" font-size="11" font-weight="700" text-anchor="middle" fill="#fff">MGI</text><text x="90" y="31" font-size="16" text-anchor="middle" fill="#333">∥</text></svg>`;
    } else {
        rrow.append(el(doc, "span", "muted", "direction unknown"));
    }
    rrow.append(chip(doc, card.consistency));
    reg.append(rrow);
    reg.append(el(doc, "p", "muted small", card.regulatory_structure));

    // hypothesis and prediction
    const hyp = sec("Hypothesis");
    const hrow = el(doc, "div", "hyp-row");
    hrow.append(el(doc, "span", "qmark", "?"), el(doc, "p", "", card.hypothesis));
    hyp.append(hrow);
    const pred = sec("Prediction for the double knockout");
    pred.append(predictionRows(doc, card.top_relation));
    if (card.prediction) pred.append(el(doc, "p", "muted small", card.prediction));

    // provenance
    const det = doc.createElement("details");
    det.className = "provenance";
    det.append(el(doc, "summary", "", "Evidence with sources"));
    const d1 = el(doc, "div", ""); d1.append(el(doc, "h5", "", "Known evidence")); appendEvidence(d1, card.known_evidence);
    const d2 = el(doc, "div", ""); d2.append(el(doc, "h5", "", "Linking evidence")); appendEvidence(d2, card.linking_evidence);
    det.append(d1, d2);
    article.append(det);
    article.hidden = false;
    if (article.scrollTo) article.scrollTo(0, 0);
    article.focus({ preventScroll: true });
}

/** Build the phenotype picker: organ-system groups with pictograms, items as buttons. */
function buildPicker(container, groups, level, current, onPick) {
    const doc = container.ownerDocument;
    container.replaceChildren();
    container.className = `picker level-${level}`;
    for (const [groupId, groupName, items] of groups) {
        const box = doc.createElement("section");
        box.className = "picker-group";
        if (groupName) {
            const head = doc.createElement("h3");
            head.className = "picker-head";
            head.innerHTML = organIcon(groupId, 32);
            head.append(shortName(groupName));
            box.append(head);
        }
        const list = doc.createElement("div");
        list.className = "picker-items";
        for (const [id, name, count] of items) {
            const button = doc.createElement("button");
            button.type = "button";
            button.className = "picker-item" + (id === current ? " selected" : "");
            button.dataset.id = id;
            button.dataset.name = name.toLowerCase();
            button.title = `${name} (${id})`;
            if (level === "top") button.innerHTML = organIcon(id, 44);
            const label = doc.createElement("span");
            label.className = "picker-name";
            label.textContent = level === "term" ? name : shortName(name);
            const n = doc.createElement("span");
            n.className = "picker-count";
            n.textContent = String(count);
            button.append(label, n);
            button.addEventListener("click", () => onPick(id));
            list.append(button);
        }
        box.append(list);
        container.append(box);
    }
}

/** Hide items (and emptied groups) that do not match the filter text. */
function filterPicker(container, text) {
    const needle = text.trim().toLowerCase();
    for (const group of container.querySelectorAll(".picker-group")) {
        let shown = 0;
        for (const item of group.querySelectorAll(".picker-item")) {
            const hit = !needle || item.dataset.name.includes(needle);
            item.hidden = !hit;
            shown += hit;
        }
        group.hidden = shown === 0;
    }
}


const index = {};
const byTerm = {};
for (const c of CARDS) {
    (byTerm[c.mp_term_id] ||= []).push(c);
    const e = index[c.mp_term_id] ||= { name: c.mp_term_name, count: 0 };
    e.count += 1;
}
const status = document.getElementById("status");
const geneUrl = (symbol) => `https://www.mousephenotype.org/data/search?term=${encodeURIComponent(symbol)}`;
const geneInput = document.getElementById("known-gene");
const tabs = document.getElementById("level-tabs");
const picker = document.getElementById("picker");
const filter = document.getElementById("picker-filter");
let level = "term", id = "MP:0001399";
try {
    const l = localStorage.getItem("tsumugi-level"), i = localStorage.getItem("tsumugi-id");
    if (l && Object.hasOwn(LEVELS, l) && i && termsUnder(index, LEVELDATA, l, i).length) { level = l; id = i; }
} catch (err) {}

function drawTabs() {
    tabs.replaceChildren();
    for (const [key, label] of Object.entries(LEVELS)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "level-tab" + (key === level ? " selected" : "");
        button.textContent = label;
        button.setAttribute("aria-pressed", String(key === level));
        button.addEventListener("click", () => { level = key; id = ""; drawTabs(); drawPicker(); present(); });
        tabs.append(button);
    }
}
function drawPicker() {
    buildPicker(picker, groupedOptions(index, LEVELDATA, level), level, id, (picked) => { id = picked; present(); });
    filterPicker(picker, filter.value);
}
filter.addEventListener("input", () => filterPicker(picker, filter.value));
document.getElementById("hypothesis-search").addEventListener("submit", (event) => { event.preventDefault(); present(); });

function present() {
    const gene = geneInput.value.trim();
    const terms = termsUnder(index, LEVELDATA, level, id);
    for (const button of picker.querySelectorAll(".picker-item")) button.classList.toggle("selected", button.dataset.id === id);
    document.getElementById("results").hidden = true;
    document.getElementById("card").hidden = true;
    if (!terms.length) {
        document.getElementById("phenotype-title").textContent = "";
        status.textContent = id ? "No hypothesis cards for this phenotype." : "Select a phenotype.";
        return;
    }
    document.getElementById("phenotype-title").textContent = level === "term" ? index[id].name : (LEVELDATA.names[id] || id);
    const all = level === "term" ? [...byTerm[id]].sort((a, b) => a.rank_within_term - b.rank_within_term) : orderAcrossTerms(terms.flatMap((t) => byTerm[t]));
    const visible = all.filter((c) => !gene || c.known_gene.toLowerCase() === gene.toLowerCase());
    status.textContent = visible.length
        ? `${visible.length} of ${all.length} cards` + (level === "term" ? "" : ` in ${terms.length} phenotype term${terms.length === 1 ? "" : "s"}`)
        : "No cards match the known gene.";
    document.getElementById("term-column").hidden = level === "term";
    renderRows(document.getElementById("cards"), visible, (card) => renderCard(document.getElementById("card"), card, geneUrl), { showTerm: level !== "term" });
    document.getElementById("results").hidden = !visible.length;
    if (visible.length && !window.matchMedia("(max-width: 980px)").matches) {
        renderCard(document.getElementById("card"), visible[0], geneUrl);
        const first = document.querySelector("#cards button.gene");
        if (first) { first.setAttribute("aria-current", "true"); first.closest("tr")?.classList.add("selected"); }
    }
    try { localStorage.setItem("tsumugi-level", level); localStorage.setItem("tsumugi-id", id); } catch (err) {}
}
drawTabs();
drawPicker();
present();

