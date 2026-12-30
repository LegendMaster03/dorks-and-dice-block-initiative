import assert from "node:assert/strict";
import test from "node:test";
import { advanceToParticipant } from "../.test-dist/application/runner-participation.js";
import { captureOutOfCombat, isOutOfCombat, restoreOutOfCombat, setOutOfCombat } from "../.test-dist/combatant-participation.js";

const player = {id: "players", memberOrder: ["p"]};
const wolf = {id: "wolves", memberOrder: ["wolf"]};
const mixed = {id: "mixed", memberOrder: ["wolf", "living"]};
const before = (blocks = [player, wolf]) => ({round: 1, activeBlockId:"players", blocks});
function step(previous, current, merge = false) {
    return {request: {cursor: previous.activeBlockId}, response: {...current, lastAdvance: {
        previousBlockId: previous.activeBlockId, currentBlockId: current.activeBlockId,
        previousRound: previous.round, currentRound: current.round, roundAdvanced: current.round !== previous.round,
        cyclicMergeCompleted: merge, skippedBlockId: merge ? "lower" : null
    }}};
}

test("an out-of-combat block is skipped in one DM advance, retaining the round transition", async () => {
    let calls = 0;
    const result = await advanceToParticipant(before(), async previous => {
        calls++;
        return previous.activeBlockId === "players"
            ? step(previous, {round: 1, activeBlockId:"wolves", blocks:[player,wolf]})
            : step(previous, {round: 2, activeBlockId:"players", blocks:[player,wolf]});
    }, id => id === "wolf");
    assert.equal(calls, 2);
    assert.equal(result.response.activeBlockId, "players");
    assert.equal(result.response.lastAdvance.previousBlockId, "players");
    assert.equal(result.response.lastAdvance.roundAdvanced, true);
    assert.deepEqual(result.response.blocks, [player, wolf]);
});

test("mixed blocks retain their turn; all-out encounters issue no request", async () => {
    let calls = 0;
    const from = before([player,mixed]);
    const next = async previous => { calls++; return step(previous, {...from,activeBlockId:"mixed"}); };
    const mixedResult = await advanceToParticipant(from,next,id => id === "wolf");
    assert.equal(mixedResult.response.activeBlockId, "mixed");
    assert.equal(calls, 1);
    assert.equal(await advanceToParticipant(from,next,() => true),null);
    assert.equal(calls, 1);
});

test("a pending cyclic merge is preserved when its resulting block is skipped", async () => {
    const merged = {id:"merged",memberOrder:["wolf","lower"]};
    const from = {...before([wolf,player,{id:"lower",memberOrder:["lower"]}]),cyclicMergePending:true};
    const result = await advanceToParticipant(from, async previous => previous.round === 1
        ? step(previous,{round:2,activeBlockId:"merged",blocks:[merged,player],cyclicMergeCompleted:true},true)
        : step(previous,{round:2,activeBlockId:"players",blocks:[merged,player],cyclicMergeCompleted:true}), id=>id!=="p");
    assert.equal(result.response.lastAdvance.cyclicMergeCompleted,true);
    assert.equal(result.response.lastAdvance.roundAdvanced,true);
    assert.equal(result.response.lastAdvance.skippedBlockId,"lower");
});

test("marking out is explicit, reversible, and independent of HP", () => {
    restoreOutOfCombat([]);
    assert.equal(isOutOfCombat("wolf"), false);
    setOutOfCombat("wolf", true);
    const captured = captureOutOfCombat();
    restoreOutOfCombat(captured);
    assert.equal(isOutOfCombat("wolf"), true);
    setOutOfCombat("wolf", false);
    assert.deepEqual(captureOutOfCombat(), []);
});

test("scheduled arrivals skip only the current round, including when nobody else participates", async () => {
    const {joinNextRound, setParticipationRound, captureArrivalRounds, restoreArrivalRounds,
        scheduledArrival, normalizeArrivalRounds}=await import("../.test-dist/combatant-participation.js");
    setParticipationRound(1);restoreOutOfCombat(["p"]);restoreArrivalRounds({});
    joinNextRound("wolf");
    assert.equal(scheduledArrival("wolf"),2);
    assert.equal(isOutOfCombat("wolf",1),true);
    assert.equal(isOutOfCombat("wolf",2),false);
    const result=await advanceToParticipant(before(),async previous=>
        previous.activeBlockId==="players"?step(previous,{round:previous.round,activeBlockId:"wolves",blocks:[player,wolf]}):
        step(previous,{round:previous.round+1,activeBlockId:"players",blocks:[player,wolf]}));
    assert.equal(result.response.round,2);assert.equal(result.response.activeBlockId,"wolves");
    assert.deepEqual(normalizeArrivalRounds({...captureArrivalRounds(),unknown:2},["wolf"]),{wolf:2});
    restoreArrivalRounds({});restoreOutOfCombat([]);
});
