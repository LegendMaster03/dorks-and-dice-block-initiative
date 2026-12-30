import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEncounterNotebook, readEncounterNotebook, restoreEncounterNotebook, addEncounterCounter, setEncounterCounter, removeEncounterCounter, updateEncounterNotebook } from "../.test-dist/combat/encounter-notebook.js";
test("encounter notebook retains signed counters across phases and rejects invalid imports", ()=>{
    restoreEncounterNotebook({phase:"Wave 1",notes:"Hazards"});
    assert.equal(addEncounterCounter("Accumulated modifier",-3),true);
    const id=readEncounterNotebook().counters[0].id;
    assert.equal(setEncounterCounter(id,1000001),false);
    assert.equal(setEncounterCounter(id,4),true);
    updateEncounterNotebook("phase","Wave 2");
    const saved=readEncounterNotebook();
    restoreEncounterNotebook(saved);
    assert.equal(readEncounterNotebook().phase,"Wave 2");
    assert.equal(readEncounterNotebook().counters[0].value,4);
    assert.equal(normalizeEncounterNotebook({counters:[{id:"bad!",name:"invalid",value:0},{id:"ok",name:"valid",value:0},{id:"ok",name:"duplicate",value:3},{id:"oversize",name:"invalid",value:1000001}]}).counters.length,1);
    removeEncounterCounter(id);
    assert.deepEqual(readEncounterNotebook().counters,[]);
});
