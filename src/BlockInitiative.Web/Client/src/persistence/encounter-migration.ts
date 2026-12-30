import { normalizeEncounterNotebook } from "../combat/encounter-notebook.js";
import { normalizeFollowUps } from "../combat/combat-follow-ups.js";
/**
 * Validates and migrates browser-stored encounter snapshots into the current
 * schema before restoration. Runtime code should consume normalized values
 * rather than trusting JSON loaded from local storage.
 */

import {
    normalizePreviewDetail,
    normalizeReorderRuntime,
    normalizeStateDetail,
    readGroupMode,
    readInitiativeMode
} from "./initiative-runtime-normalizer.js";
import {
    normalizeActedRounds,
    normalizeEnemyGroups,
    normalizeOtherSides,
    normalizeRulesCoreLinks,
    normalizeRunnerCombat,
    normalizeSavedCombatants
} from "./encounter-roster-normalizer.js";
import { normalizeOutOfCombat, normalizeArrivalRounds } from "../combatant-participation.js";
import type {
    SavedEncounter,
    SavedRunnerCombat,
    StateDetail
} from "./encounter-schema";
import {
    nullableString,
    record
} from "./normalization-primitives.js";

export function normalizeSavedEncounter(
    value: unknown
): SavedEncounter | null {
    const candidate = record(value);
    if (!candidate
        || (candidate.version !== 1
            && candidate.version !== 2
            && candidate.version !== 3
            && candidate.version !== 4)
        || typeof candidate.savedAt !== "string"
        || !isSavedView(candidate.view)
        || !Array.isArray(candidate.players)
        || !Array.isArray(candidate.enemyGroups)
        || !Array.isArray(candidate.kaiju)
        || !Array.isArray(candidate.otherSides)) {
        return null;
    }

    const players =
        normalizeSavedCombatants(
            candidate.players);
    const enemyGroups =
        normalizeEnemyGroups(
            candidate.enemyGroups);
    const kaiju =
        normalizeSavedCombatants(
            candidate.kaiju);
    const otherSides =
        normalizeOtherSides(
            candidate.otherSides);

    if (!players
        || !enemyGroups
        || !kaiju
        || !otherSides
        || !hasUniqueCombatantIds(
            players,
            enemyGroups,
            kaiju,
            otherSides)) {
        return null;
    }

    const preview =
        normalizePreviewDetail(
            candidate.preview);
    const state =
        normalizeStateDetail(
            candidate.state);
    const runnerCombat =
        normalizeRunnerCombat(
            candidate.runnerCombat);
    migrateLegacyFinishingDamage(
        runnerCombat,
        state);

    const initiativeMode =
        readInitiativeMode(
            candidate.initiativeMode)
        ?? state?.request.initiativeMode
        ?? preview?.request.initiativeMode
        ?? "block";

    return {
        version: 4,
        savedAt: candidate.savedAt,
        view: candidate.view,
        campaignId:
            nullableString(
                candidate.campaignId),
        initiativeMode,
        groupMode:
            readGroupMode(
                candidate.groupMode)
            ?? "average",
        players,
        enemyGroups,
        kaiju,
        otherSides,
        preview,
        state,
        runnerCombat,
        rulesCoreLinks:
            normalizeRulesCoreLinks(
                candidate.rulesCoreLinks),
        actedRounds:
            normalizeActedRounds(
                candidate.actedRounds),
        outOfCombat: normalizeOutOfCombat(candidate.outOfCombat, [
            ...players, ...kaiju, ...enemyGroups.flatMap(group => group.members),
            ...otherSides.flatMap(side => side.blocks.flatMap(block => block.members))
        ].map(combatant => combatant.id)),
        arrivalRounds: normalizeArrivalRounds(candidate.arrivalRounds, [
            ...players, ...kaiju, ...enemyGroups.flatMap(group => group.members),
            ...otherSides.flatMap(side => side.blocks.flatMap(block => block.members))
        ].map(combatant => combatant.id)),
        followUps: normalizeFollowUps(candidate.followUps, [
            ...players, ...kaiju, ...enemyGroups.flatMap(group => group.members),
            ...otherSides.flatMap(side => side.blocks.flatMap(block => block.members))
        ].map(combatant => combatant.id)),
        encounterNotebook: normalizeEncounterNotebook(candidate.encounterNotebook),
        reorderRuntime:
            normalizeReorderRuntime(
                candidate.reorderRuntime)
    };
}

function hasUniqueCombatantIds(
    players: SavedEncounter["players"],
    enemyGroups: SavedEncounter["enemyGroups"],
    kaiju: SavedEncounter["kaiju"],
    otherSides: SavedEncounter["otherSides"]
): boolean {
    const ids = [
        ...players.map(combatant => combatant.id),
        ...enemyGroups.flatMap(group =>
            group.members.map(combatant => combatant.id)),
        ...kaiju.map(combatant => combatant.id),
        ...otherSides.flatMap(side =>
            side.blocks.flatMap(block =>
                block.members.map(combatant => combatant.id)))
    ];

    return new Set(ids).size === ids.length;
}

function isSavedView(
    value: unknown
): value is SavedEncounter["view"] {
    return value === "setup"
        || value === "preview"
        || value === "running"
        || value === "editing";
}


function migrateLegacyFinishingDamage(
    runnerCombat: SavedRunnerCombat,
    state: StateDetail | null
): void {
    if (!state?.response.activeBlockId) return;

    const active =
        state.response.blocks.find(
            block =>
                block.id
                === state.response.activeBlockId);
    const anchor =
        active?.memberOrder[0];
    if (!anchor) return;

    const key =
        `${state.response.round}:${anchor}`;

    for (const runtime
        of Object.values(runnerCombat.kaiju)) {
        if (Object.keys(
            runtime.finishingDamageByTurn).length > 0) {
            continue;
        }

        const raw =
            runtime.finishingDamageThisTurn.trim();
        if (!raw) continue;

        const damage = Number(raw);
        if (!Number.isInteger(damage)
            || damage < 0) {
            continue;
        }

        runtime.finishingDamageByTurn[key] =
            damage;
    }
}
