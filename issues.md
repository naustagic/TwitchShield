# Issues with `TwitchShield Core` / `legacy-swap`

## Neither script works

If you're using the uBlock Origin version of the script you need to make sure that it's set up correctly based on the instructions in the README. Check the script is active by opening your browser's developer console, refreshing a stream, and searching for `hookWorkerFetch (TwitchShield)` / `hookWorkerFetch (video-swap-new)`. If you don't see this, then the script isn't being injected and you need to find the reason why.

If you're using Chrome with a Manifest V3 based userscript manager (e.g. Tampermonkey) you need to manually enable user script permissions in the extension settings:

- Go to `chrome://extensions`
- Click the `Details` button on the extension
- Where it says `Allow user scripts` make sure it's enabled


## Streams sometimes appear offline when ads occur

This is an upstream Twitch player edge case. If it happens persistently on a channel, try reloading the player or switching to `legacy-swap`.

## The player shows a loading wheel for a long time

If it says `Blocking ads (stripping)` in the top left of the stream then it's actively removing the ad segments because no clean backup stream was available at that moment.

## The scripts don't work on mobile (m.twitch.tv)

There are no plans to implement these scripts on `m.twitch.tv`, but there are other solutions for blocking ads on Twitch for mobile. See [full-list.md](full-list.md).

## Long black screen during ads

If a player reload is triggered (e.g., on HEVC / 2K / 4K streams or codec changes), some systems may briefly show a black screen while the new player instance initializes. TwitchShield Core v38.0 minimizes reloads by using zero-pause transitions whenever Source codec and resolution match.

## `TwitchShield Core` (`shield-core/twitch-shield.user.js`)

### Freezing / buffering / repeating segments / audio desyncs

Switching between multiple HLS playlists during ads can occasionally cause buffer discontinuities. TwitchShield Core v38.0 includes tiered automatic recovery (gap-jump -> async pause/play -> player reload escalation) configurable in `declareOptions` inside [shield-core/twitch-shield.user.js](shield-core/twitch-shield.user.js):

- If tiered soft recovery still freezes on your setup, try setting `PlayerBufferingDoPlayerReload` to `true`.
- If you're having issues with recovery triggering when the player is genuinely buffering, adjust `PlayerBufferingDelay` / `PlayerBufferingSameStateCount`.
- If it triggers too frequently, increase `PlayerBufferingMinRepeatDelay`.
- If you want to recover buffering manually, set `PlayerBufferingFix` to `false`.
- Setting `AlwaysReloadPlayerOnAd` to `true` or `ReloadPlayerAfterAd` to `true` restores full reload behavior on ad transitions.

## `legacy-swap` (`legacy-swap/legacy-swap.user.js`)

### Freezing / buffering during ads

There is no tiered buffer recovery in `legacy-swap`. Prefer `TwitchShield Core` (`shield-core/twitch-shield.user.js`) for active maintenance and zero-pause recovery.
