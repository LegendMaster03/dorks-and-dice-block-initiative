/** A DM's encounter-only decision. HP and conditions do not set it automatically. */
const absent = new Set<string>();
export const participationChanged = "block-initiative:participation-change";

export function isOutOfCombat(id: string): boolean { return absent.has(id); }

export function setOutOfCombat(id: string, out: boolean): void {
    if (out) absent.add(id);
    else absent.delete(id);
}

export function captureOutOfCombat(): string[] { return [...absent].sort(); }

export function restoreOutOfCombat(ids: readonly string[]): void {
    absent.clear();
    for (const id of ids) absent.add(id);
}

export function pruneOutOfCombat(validIds: ReadonlySet<string>): void {
    for (const id of absent) if (!validIds.has(id)) absent.delete(id);
}

export function hasParticipant(block: { memberOrder: readonly string[] }, out = isOutOfCombat): boolean {
    return block.memberOrder.some(id => !out(id));
}

export function normalizeOutOfCombat(value: unknown, ids: Iterable<string>): string[] {
    const allowed = new Set(ids);
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
        typeof id === "string" && allowed.has(id)))].sort() : [];
}
