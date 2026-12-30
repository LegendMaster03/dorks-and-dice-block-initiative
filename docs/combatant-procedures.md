# Combatant procedures

Combatant procedure and initiative mode are independent. Standard, Advanced
and Swarm participate in ordinary side-based groups or individual turns;
the procedure does not create a separate initiative block type.

* Standard uses the existing health and statblock controls.
* Advanced retains ordinary HP and adds independent components or pools.
  For authored native creatures, use Core's read-only component projection.
  Component maximum/current values and impairment are DM-managed; an authored
  movement effect is reference information, not an automatically committed
  rules effect. A custom creature (including a Kaiju) can have manually
  named components, pools and effect notes. No unprovided HP is invented.
* Swarm uses Rules Core's shared health, movement, footprint, group attack
  and Bloodied profile. The encounter uses the returned threshold, not its
  own percentage formula. The group HP is editable by requesting a new
  Core projection during setup, not independently changing the threshold.
  All imported values remain in the local encounter save. Swarm generation
  requires a native creature; external catalogs do not implicitly gain
  Dorks & Dice mechanics.

The existing authenticated Rules Core consumer catalog advertises supported
types in `capabilities.combatantTypes` and resolves `combatant-reference`
using the existing Site gateway and an exact definition fingerprint. No
new security or rules authority is introduced. Standalone manual entry
continues to support Standard and manually configured Advanced combatants.

Old Kaiju encounter saves retain their specialist controls and initiative
block identifiers for compatibility. New combatants use the generalized
procedure selector instead of a dedicated Add Kaiju button. The older
Kaiju compatibility implementation is not a new native mechanic.

Procedure snapshots belong to encounter-local state, not Character Sheet
or Rules Core. No automated settlement, attack-trigger effects or
component movement changes are committed to those services.
