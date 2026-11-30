import assert from "node:assert/strict";
import test from "node:test";

import {
    groupedOptions,
    orderAcrossTerms,
    phenotypeOptions,
    shortName,
    termsUnder,
} from "../../src/TSUMUGI/web/js/hypothesisLevels.js";

const index = {
    "MP:1": { name: "decreased bone mineral density", count: 3 },
    "MP:2": { name: "increased bone mineral density", count: 1 },
    "MP:3": { name: "abnormal heart rate", count: 2 },
};
const levels = {
    levels: {
        "MP:1": { top: ["MP:SKEL"], mid: ["MP:BONE"] },
        "MP:2": { top: ["MP:SKEL"], mid: ["MP:BONE"] },
        "MP:3": { top: ["MP:CARDIO"], mid: ["MP:HEART"] },
    },
    names: {
        "MP:SKEL": "skeleton phenotype",
        "MP:CARDIO": "cardiovascular system phenotype",
        "MP:BONE": "abnormal bone mineralization",
        "MP:HEART": "abnormal heart physiology",
    },
    parent: { "MP:BONE": "MP:SKEL", "MP:HEART": "MP:CARDIO" },
};

test("phenotypeOptions sums card counts at the chosen resolution", () => {
    assert.deepEqual(phenotypeOptions(index, levels, "term").length, 3);
    assert.deepEqual(
        phenotypeOptions(index, levels, "top").sort((a, b) => a[0].localeCompare(b[0])),
        [
            ["MP:CARDIO", "cardiovascular system phenotype", 2],
            ["MP:SKEL", "skeleton phenotype", 4],
        ],
    );
});

test("termsUnder returns the terms below a phenotype", () => {
    assert.deepEqual(termsUnder(index, levels, "term", "MP:1"), ["MP:1"]);
    assert.deepEqual(termsUnder(index, levels, "term", "MP:missing"), []);
    assert.deepEqual(termsUnder(index, levels, "mid", "MP:BONE"), ["MP:1", "MP:2"]);
    assert.deepEqual(termsUnder(index, levels, "top", "MP:CARDIO"), ["MP:3"]);
});

test("orderAcrossTerms sorts by relation count, then rank, then term name", () => {
    const cards = [
        { card_id: "a", relation_count: 1, rank_within_term: 1, mp_term_name: "b" },
        { card_id: "b", relation_count: 3, rank_within_term: 2, mp_term_name: "b" },
        { card_id: "c", relation_count: 3, rank_within_term: 1, mp_term_name: "b" },
        { card_id: "d", relation_count: 3, rank_within_term: 1, mp_term_name: "a" },
    ];
    assert.deepEqual(
        orderAcrossTerms(cards).map((card) => card.card_id),
        ["d", "c", "b", "a"],
    );
    assert.equal(cards[0].card_id, "a");
});

test("groupedOptions groups phenotypes under their organ system", () => {
    assert.deepEqual(groupedOptions(index, levels, "term"), [
        ["MP:CARDIO", "cardiovascular system phenotype", [["MP:3", "abnormal heart rate", 2]]],
        [
            "MP:SKEL",
            "skeleton phenotype",
            [
                ["MP:1", "decreased bone mineral density", 3],
                ["MP:2", "increased bone mineral density", 1],
            ],
        ],
    ]);
    assert.deepEqual(groupedOptions(index, levels, "mid")[0], [
        "MP:CARDIO",
        "cardiovascular system phenotype",
        [["MP:HEART", "abnormal heart physiology", 2]],
    ]);
    assert.equal(groupedOptions(index, levels, "top").length, 1);
});

test("shortName drops the phenotype suffix", () => {
    assert.equal(shortName("skeleton phenotype"), "skeleton");
    assert.equal(shortName("growth/size/body region phenotype"), "growth/​size/​body region");
});
