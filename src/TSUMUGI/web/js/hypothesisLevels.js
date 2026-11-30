
// Pure helpers for choosing phenotypes at three resolutions (no DOM access, so they are unit-testable).
export const LEVELS = { top: "Top level (organ system)", mid: "Intermediate", term: "Term" };

/** Options for the phenotype select at one resolution: [id, name, number of cards]. */
export function phenotypeOptions(index, levels, level) {
    if (level === "term") {
        return Object.entries(index).map(([id, { name, count }]) => [id, name, count]);
    }
    const counts = {};
    for (const [term, { count }] of Object.entries(index)) {
        for (const id of levels.levels[term]?.[level] ?? []) counts[id] = (counts[id] || 0) + count;
    }
    return Object.entries(counts).map(([id, count]) => [id, levels.names[id] || id, count]);
}

/** Terms whose cards belong to the chosen phenotype at the chosen resolution. */
export function termsUnder(index, levels, level, id) {
    if (level === "term") return Object.hasOwn(index, id) ? [id] : [];
    return Object.keys(index).filter((term) => (levels.levels[term]?.[level] ?? []).includes(id));
}

/** Cards from several terms, ordered by evidence (relation types, rank in the term, term name). */
export function orderAcrossTerms(cards) {
    return [...cards].sort((a, b) => b.relation_count - a.relation_count || a.rank_within_term - b.rank_within_term
        || a.mp_term_name.localeCompare(b.mp_term_name));
}


/** Phenotype options grouped by organ system: [[groupId, groupName, [[id, name, count], ...]], ...].
 *  Each phenotype is listed once, under its first top-level parent (lowest MP id: the same rule as the
 *  card pictogram). Groups and items are alphabetical. */
export function groupedOptions(index, levels, level) {
    const options = phenotypeOptions(index, levels, level);
    if (level === "top") return [["", "", options.sort((a, b) => a[1].localeCompare(b[1]))]];
    const parentOf = (id) => {
        if (level === "term") return levels.levels?.[id]?.top?.[0] || "";
        if (levels.parent?.[id]) return levels.parent[id];
        const tops = Object.values(levels.levels || {}).filter((entry) => (entry.mid || []).includes(id)).flatMap((entry) => entry.top || []);
        return tops.length ? tops.sort()[0] : "";
    };
    const groups = {};
    for (const option of options) (groups[parentOf(option[0])] ||= []).push(option);
    const name = (top) => (top ? (levels.names[top] || top) : "other");
    return Object.entries(groups)
        .map(([top, items]) => [top, name(top), items.sort((a, b) => a[1].localeCompare(b[1]))])
        .sort((a, b) => a[1].localeCompare(b[1]));
}

/** Display name without the redundant " phenotype" suffix of MP top-level and intermediate terms. */
export const shortName = (name) => name.replace(/ phenotype$/, "").replaceAll("/", "/\u200b");
