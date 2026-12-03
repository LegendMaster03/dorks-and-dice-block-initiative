namespace BlockInitiative.Core.Initiative;

/// <summary>
/// Dorks & Dice Block Initiative mode: contiguous allied placements share a
/// turn, opposing ties require adjudication, and allied top/bottom turns may
/// merge at the round-one boundary.
/// </summary>
internal sealed class BlockInitiativeModeStrategy : InitiativeModeStrategy
{
    internal override InitiativeMode Mode => InitiativeMode.Block;

    protected override InitiativeIssueCode TieIssueCode
        => InitiativeIssueCode.OpposingTieRequiresAdjudication;

    internal override IReadOnlyList<TurnBlock> BuildTurns(
        IReadOnlyList<InitiativePlacement> orderedPlacements)
    {
        if (orderedPlacements.Count == 0)
        {
            return Array.Empty<TurnBlock>();
        }

        var blocks = new List<TurnBlock>();
        var memberIds = new List<string>();
        var groupId = orderedPlacements[0].Combatant.GroupId;
        var blockType = orderedPlacements[0].Combatant.BlockType;

        foreach (var placement in orderedPlacements)
        {
            if (!string.Equals(
                    groupId,
                    placement.Combatant.GroupId,
                    StringComparison.Ordinal))
            {
                blocks.Add(CreateTurnBlock(
                    blocks.Count,
                    groupId,
                    blockType,
                    memberIds));
                memberIds = new List<string>();
                groupId = placement.Combatant.GroupId;
                blockType = placement.Combatant.BlockType;
            }
            else
            {
                blockType = TurnBlockFactory.CombineTypes(
                    blockType,
                    placement.Combatant.BlockType);
            }

            memberIds.Add(placement.Combatant.Id);
        }

        blocks.Add(CreateTurnBlock(
            blocks.Count,
            groupId,
            blockType,
            memberIds));

        return blocks;
    }

    internal override CyclicMergePlan? BuildCyclicMergePlan(
        IReadOnlyList<TurnBlock> blocks)
    {
        if (blocks.Count < 2)
        {
            return null;
        }

        var top = blocks[0];
        var bottom = blocks[^1];
        if (!string.Equals(top.GroupId, bottom.GroupId, StringComparison.Ordinal))
        {
            return null;
        }

        return new CyclicMergePlan(
            top.Id,
            bottom.Id,
            top.GroupId,
            TurnBlockFactory.CombineTypes(top.BlockType, bottom.BlockType));
    }

    protected override bool RequiresTieAdjudication(
        IReadOnlyList<InitiativePlacement> tiedPlacements,
        TacticalGroupInitiativeMode tacticalGroupMode)
        => tiedPlacements
            .Select(placement => placement.Combatant.GroupId)
            .Distinct(StringComparer.Ordinal)
            .Skip(1)
            .Any();

    protected override string TieMessage(decimal initiative)
        => $"Initiative {initiative} is tied across opposing alliances. "
            + "The displayed input order is not an adjudicated tie result; "
            + "supply a manual order override before advancing combat.";
}
