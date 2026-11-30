import assert from "node:assert/strict";
import test from "node:test";

import {
    formatD20Selection,
    normalizeD20RollMode,
    rollD20,
    rollDie,
    selectDieRoll,
    selectD20Roll
} from "../.test-dist/dice/roll-selection.js";

test("advantage selects the higher d20", () => {
    assert.deepEqual(selectD20Roll("advantage", 7, 16), {
        mode: "advantage",
        rolls: [7, 16],
        selectedIndex: 1,
        selected: 16,
        tied: false
    });
});

test("disadvantage selects the lower d20", () => {
    assert.equal(selectD20Roll("disadvantage", 7, 16).selected, 7);
});

test("Emphasis is symmetric, cancels opposing faces, and keeps identical faces", () => {
    assert.equal(selectD20Roll("emphasis", 4, 13).selected, 4);
    assert.equal(selectD20Roll("emphasis", 7, 13).selected, 7);
    assert.equal(selectD20Roll("emphasis", 19, 2), null);
    assert.equal(selectD20Roll("emphasis", 1, 20), null);
    assert.equal(selectD20Roll("emphasis", 7, 7).selected, 7);
    for (const sides of [4, 6, 9, 20, 100]) {
        for (let x = 1; x <= sides; x++) {
            const y = sides + 1 - x;
            const result = selectDieRoll("emphasis", sides, x, y);
            if (x === y) assert.equal(result.selected, x);
            else assert.equal(result, null);
        }
    }
    assert.equal(selectDieRoll("emphasis", 10, 3, 9).selected, 9);
    assert.equal(selectDieRoll("emphasis", 10, 9, 3).selected, 9);
    assert.throws(() => selectDieRoll("emphasis", 6, 1, 7), RangeError);
});

test("ordinary Emphasis rerolls both dice until a valid selection and records cancellations", () => {
    const dice = [1, 20, 7, 14, 7, 7];
    const result = rollD20("emphasis", () => dice.shift());
    assert.equal(result.selected, 7);
    assert.deepEqual(result.cancelledPairs, [[1, 20], [7, 14]]);
    assert.deepEqual(result.rolls, [7, 7]);
    assert.match(formatD20Selection(result), /cancelled/);
    const d6 = [2, 5, 1, 2];
    assert.equal(rollDie("emphasis", 6, () => d6.shift()).selected, 1);
});

test("normal rolls once while special modes roll twice", () => {
    const normalValues = [12];
    const normal = rollD20("normal", () => normalValues.shift());
    assert.deepEqual(normal.rolls, [12]);

    const advantageValues = [3, 18];
    const advantage = rollD20("advantage", () => advantageValues.shift());
    assert.deepEqual(advantage.rolls, [3, 18]);
    assert.equal(advantage.selected, 18);
});

test("unknown manual mode input safely falls back to normal", () => {
    assert.equal(normalizeD20RollMode("EMPHASIS"), "emphasis");
    assert.equal(normalizeD20RollMode("unexpected"), "normal");
});
