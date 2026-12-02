# ADR 0001: MyUMi typed player state and client-owned stats

## Status

Accepted

## Context

MyUMi originally stored game profile and option payloads in JSONB. That made
missing fields indistinguishable from intentional zero values. A fresh online
profile could therefore load an empty options object, parse `masterVolume` as
`0`, and persist a silent account.

The user also chose a one-time clean cut for this test environment and requested
that level, rating, and max rating be stored in columns and calculated by the
game client after each play.

## Decision

- Replace `game_profiles.profile` and `game_options.data` with typed columns.
- Initialize new profile and option rows from shared default constants.
- Treat the game client as the source of truth for `player_level`,
  `player_rating`, and `player_max_rating`.
- Persist those submitted values without formula validation.
- Reset all business data explicitly before adopting the new schema; do not
  backfill or preserve old JSONB payloads.
- Keep the destructive reset in a separately confirmed command, not in the
  normal migration path.

## Consequences

- API response shapes stay flat and compatible with the game client.
- Missing defaults can no longer be confused with explicit zero settings.
- The database can contain incorrect level or rating values if a client submits
  them; the server intentionally does not provide anti-cheat or repair logic.
- Rolling back to the old JSONB schema requires a separate data migration.
