# Klang Community Tree Guardian
React Native / Expo SDK 54 / TypeScript. Supabase is the only application backend.
## Start on Windows
1. Install Node.js 22 LTS and open this folder in VS Code.
2. Run `npm install`, `npx expo install --fix`, then `npm run typecheck`.
3. Run `npx expo start` and scan the QR with an SDK 54 compatible Expo Go or a development build. Custom URL schemes require a development or standalone build for external QR links; the in-app scanner works with compatible Expo Go.
4. The supplied `.env` has the project's URL and publishable key. Never add a service-role key to the client.

## Backend and implementation notes
- Auth: Supabase Auth; profiles and roles from public.users. New signups do not select admin access. Existing database RLS governs writes.
- Trees: public.trees, administrator add/edit. Existing numeric tree_id is assigned by the database and displayed as KCTG-001 etc. No schema changes are required. The add form does not accept a custom tree ID because the existing database uses a numeric sequence.
- Observations: public.observations, community UI, signed-in contributor insert; existing database trigger awards points. No client-side points update. History avoids private email addresses. Contribution history lists actual observations, not assumed per-item points.
- Photos: tree-photos bucket plus public.photographs. The existing bucket is public; do not upload sensitive images. Failed metadata inserts can leave orphan files. Observation submission and attachment are separate writes; if upload fails after observation insert, retry on the same screen without re-inserting the observation.
- FAQ: actual rows in public.faqs, not the mockup's sample questions. GBIF opens externally.
- QR: treesguardian://trees/KCTG-001, resolves the display ID; also recognizes stored payload and legacy klangtree://tree/<id> via in-app scanner.
- Map: schematic, as specified in handoff, with coordinate-derived marker positions. Not a geographical map or navigation service.
- UI is rebuilt from the 22 screenshot references, using approximated colors and native controls; exact Figma assets and fonts were not retrieved. Photos are loaded from Supabase rather than using mockup demo imagery. Additional refresh and scanner controls are provided.
