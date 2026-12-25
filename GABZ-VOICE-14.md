# Gaborone Life — Free online voice (v14)

## Play with a friend
1. Both players open the current Gaborone Life link from Games, reload, and use the same room code.
2. Start Online and confirm both players appear in Players.
3. Open Voice, choose Push to Talk or Always-On, and turn the mic on. Both players must grant permission through a secure HTTPS page.
4. Return to the city. Hold the compact mic button to speak (Push to Talk), or use Always-On. City Radio is optional and hears remote players across the room; proximity otherwise fades over 85 game units within the same area.
5. Voice shows the number of established connections. Leave Room or Turn Mic Off to close voice connections. No voice recordings or paid relay servers are added.

## Zero-paid-service architecture
- The existing Supabase Realtime room is used for presence/position broadcasts and SDP offer/answer signaling only. Voice media travels directly between browsers using WebRTC and a public STUN server; no TURN service, recording, audio storage, extra database, or paid subscription is configured.
- Browsers on incompatible network configurations may fail to establish a direct connection. Try another network, or disable voice. This is a deliberate tradeoff to avoid paid relay service.
- Public room codes are for trusted friends, not a confidential authenticated access system. Peers may learn network addresses through WebRTC. Do not advertise private room codes publicly.
- Four players is a client-side room limit (the creator rejects overflow while connected), not a centrally enforced global admission limit. It is not a public-scale security or capacity guarantee.
- Position traffic uses a 500 ms tick while moving and a 5-second unchanged-state heartbeat. Other applications in the same Supabase organization consume quotas too.
- Current Free Realtime limits: 200 concurrent connections, 100 events/sec and 2 million messages/month. One broadcast is billed as one send plus one delivery per recipient; a 4-person room at 2 updates/person/sec uses roughly 32 events/sec or 115,200 messages/hour, before voice signaling/heartbeats and other usage. A 2-person room at that rate uses 28,800 messages/hour. Keep the organization Free and monitor Usage. These estimates are not stress-test results or guarantees.
- See https://supabase.com/docs/guides/realtime/limits and https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages

## Verification
The compiled game and runtime patch-loader output were checked to match. Mocked WebRTC tests checked one offer/answer per pair, established links, push-to-talk muted/unmuted state, background mic mute, and peer cleanup. Real audio, mobile compatibility, NAT traversal and four-device load still need a live test. Try two devices before inviting more friends. Keep the old base page for offline recovery only; do not use it for v14 online rooms.
