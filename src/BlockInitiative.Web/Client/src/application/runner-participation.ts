import { hasParticipant, isOutOfCombat } from "../combatant-participation.js";
import type { InitiativeTurnStateResponse, InitiativeTurnStateResult } from "../api";

/**
 * The initiative engine remains authoritative, including its round-one merge.
 * Fetch intermediate steps without publishing them, then publish one user advance.
 */
export async function advanceToParticipant(
    from: InitiativeTurnStateResponse,
    next: (cursor: InitiativeTurnStateResponse) => Promise<InitiativeTurnStateResult>,
    out: (id: string, round: number) => boolean = isOutOfCombat
): Promise<InitiativeTurnStateResult | null> {
    if (!from.blocks.some(block => hasParticipant(block, id=>out(id,from.round)) || hasParticipant(block,id=>out(id,from.round+1)))) return null;
    let cursor = from;
    let mergeNotice: InitiativeTurnStateResponse["lastAdvance"] = null;
    for (let steps = 0; steps <= from.blocks.length; steps += 1) {
        const result = await next(cursor);
        cursor = result.response;
        if (cursor.lastAdvance?.cyclicMergeCompleted) mergeNotice = cursor.lastAdvance;
        const active = cursor.blocks.find(block => block.id === cursor.activeBlockId);
        if (active && hasParticipant(active, id=>out(id,cursor.round))) {
            if (steps === 0 || !cursor.lastAdvance) return result;
            return { ...result, response: { ...cursor, lastAdvance: {
                ...cursor.lastAdvance,
                previousBlockId: from.activeBlockId,
                previousRound: from.round,
                roundAdvanced: cursor.round !== from.round,
                cyclicMergeCompleted: Boolean(mergeNotice),
                skippedBlockId: mergeNotice?.skippedBlockId ?? cursor.lastAdvance.skippedBlockId
            } } };
        }
    }
    throw new Error("The Tracker could not reach a participating block without changing the encounter.");
}
