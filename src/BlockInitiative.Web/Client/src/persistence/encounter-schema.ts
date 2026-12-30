/**
 * Versioned persistence contract covering setup, initiative decisions,
 * running-turn state, and all feature-specific combat metadata.
 * A named save and the automatic save use the same complete encounter shape.
 */

import type {
    InitiativePreviewRequest,
    InitiativePreviewResponse,
    InitiativeTurnStateRequest,
    InitiativeTurnStateResponse
} from "../api";
import type {
    CombatantReorderRuntimeSnapshot
} from "../initiative/combatant-reorder-state";
import type {
    InitiativeMode
} from "../initiative/initiative-mode";
import type {
    RuleBrowserLink
} from "../integrations/rules-core/client";
import type {
    ConditionOrigin
} from "../conditions/condition-model";

export type SavedView = "setup" | "preview" | "running" | "editing";
export type CombatantBlockType = "standard" | "kaiju";

export type PreviewDetail = {
    request: InitiativePreviewRequest;
    response: InitiativePreviewResponse;
};

export type StateDetail = {
    request: InitiativeTurnStateRequest;
    response: InitiativeTurnStateResponse;
};

export type SavedControl = {
    key: string;
    value: string;
    checked: boolean | null;
};

export type SavedCondition = {
    id: string;
    name: string;
    level: number | null;
    note: string;
    browserLink: RuleBrowserLink | null;
    browserHref: string | null;
    origin: ConditionOrigin;
    rulesetId?: string | null;
    ruleId?: string | null;
    referenceCategory?: "condition" | "spell";
};

export type SavedCombatant = {
    procedure?: import("../integrations/rules-core/combatant-procedures.js").Procedure;
    id: string;
    name: string;
    initiative: string;
    modifier: string;
    armorClass: string;
    touchArmorClass: string;
    flatFootedArmorClass: string;
    exposedTouchArmorClass?: string;
    blockType: CombatantBlockType;
    controllerId: string;
    combatSideOverride?: string;
    rulesReference: string;
    campaignCharacterId: string | null;
    campaignId: string | null;
    templateId: string | null;
    instanceNumber: string | null;
    autoName: string | null;
    manualDuplicateKey: string | null;
    manualDuplicateBase: string | null;
    manualDuplicateIndex: string | null;
    monsterMetaText: string;
    setupAreaCount: number;
    setupControls: SavedControl[];
    /** Explicit per-combatant reference/stat overrides, independent of health controls. */
    quickStatsControls?: SavedControl[];
    conditions: SavedCondition[];
};

export type SavedEnemyGroup = {
    groupId: string;
    name: string;
    sharedRoll: string;
    members: SavedCombatant[];
};

export type SavedOtherBlock = {
    groupId: string;
    name: string;
    blockType: CombatantBlockType;
    members: SavedCombatant[];
};

export type SavedOtherSide = {
    sideKey: string;
    name: string;
    blocks: SavedOtherBlock[];
};

export type SavedStandardRuntime = {
    currentHp: string;
    maxHp: string;
    temporaryHp?: string;
};

export type SavedKaijuAreaRuntime = {
    name: string;
    exploitationEffect: string;
    targetingReference?: string;
    exploitedOverride?: "auto" | "on" | "off";
    currentHp: string;
    maxHp: string;
    targetable: boolean;
};

export type SavedKaijuRuntime = {
    chaosCurrent: string;
    chaosMax: string;
    behaviourPhase: string;
    finishingTarget: string;
    finishingDamageThisTurn: string;
    finishingDamageByTurn: Record<string, number>;
    defeatedRound: number | null;
    rampageOverride?: "auto" | "on" | "off";
    deathThroesOverride?: "auto" | "on" | "off";
    defeatedOverride?: "auto" | "on" | "off";
    areas: SavedKaijuAreaRuntime[];
};

export type SavedLegendaryActionsRuntime = {
    notes: string;
    maxUses: number | null;
    remainingUses: number | null;
};

export type SavedRunnerCombat = {
    standard: Record<string, SavedStandardRuntime>;
    kaiju: Record<string, SavedKaijuRuntime>;
    legendary: Record<string, SavedLegendaryActionsRuntime>;
    referenceUses?: Record<string, import("../combat/reference-resources.js").ReferenceUseRuntime>;
};

export type SavedRulesCoreLink = {
    templateId: string;
    browserLink: Pick<RuleBrowserLink, "toolSlug" | "toolRelativePath"> | null;
};

export type SavedEncounter = {
    version: 4;
    savedAt: string;
    view: SavedView;
    campaignId: string | null;
    initiativeMode: InitiativeMode;
    groupMode: "individual" | "average" | "shared";
    players: SavedCombatant[];
    enemyGroups: SavedEnemyGroup[];
    kaiju: SavedCombatant[];
    otherSides: SavedOtherSide[];
    preview: PreviewDetail | null;
    state: StateDetail | null;
    runnerCombat: SavedRunnerCombat;
    rulesCoreLinks: SavedRulesCoreLink[];
    actedRounds: Record<string, number[]>;
    outOfCombat?: string[];
    arrivalRounds?: Record<string,number>;
    followUps?: import("../combat/combat-follow-ups.js").CombatFollowUp[];
    encounterNotebook?: import("../combat/encounter-notebook.js").EncounterNotebook;
    reorderRuntime: CombatantReorderRuntimeSnapshot;
};

export type NamedEncounterSave = {
    id: string;
    name: string;
    savedAt: string;
    encounter: SavedEncounter;
};

export function allSavedCombatants(saved: SavedEncounter): SavedCombatant[] {
    return [
        ...saved.players,
        ...saved.enemyGroups.flatMap(group => group.members),
        ...saved.kaiju,
        ...saved.otherSides.flatMap(side =>
            side.blocks.flatMap(block => block.members))
    ];
}
