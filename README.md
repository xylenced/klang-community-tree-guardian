# Klang Community Tree Guardian — screenshot-based mobile UI v2
React Native / Expo SDK 54 / TypeScript. Supabase is the only application backend. No Express server is required.

## Start on Windows
1. Install Node.js 22 LTS and open this folder in VS Code.
2. Run `npm install`, `npx expo install --fix`, then `npm run typecheck`.
3. Run `npx expo start` and scan the QR with an SDK 54 compatible Expo Go or a development build. Custom URL schemes require a development or standalone build for external QR links; the in-app scanner works with compatible Expo Go.
4. The supplied `.env` has the project's URL and publishable key. Never add a service-role key to the client.

Metro is only the frontend development server, not the backend.

## Screens
01 Login, 02 Register, 03 Community trees, 04 Tree details, 05 Administrator, 06 Add tree, 07 Edit tree, 08 Tree map, 09 Tree QR code, 10 Add observation, 11 Observation history, 12 Account, 13 Tree photos, 14 Add tree photo, 15 View photo, 16 Observation photo, 17 My points, 18 FAQ, 19 FAQ answer, 20 Species information, 21 Empty photos, 22 Photo retry. Also includes an in-app QR scanner. Empty and retry screens are conditional states.

## Backend and implementation notes
- Auth: Supabase Auth; profiles and roles from public.users. New signups do not select admin access. Existing database RLS governs writes.
- Trees: public.trees, administrator add/edit. Existing numeric tree_id is assigned by the database and displayed as KCTG-001 etc. No schema changes are required. The add form does not accept a custom tree ID because the existing database uses a numeric sequence.
- Observations: public.observations, community UI, signed-in contributor insert; existing database trigger awards points. No client-side points update. History avoids private email addresses. Contribution history lists actual observations, not assumed per-item points.
- Photos: tree-photos bucket plus public.photographs. The existing bucket is public; do not upload sensitive images. Failed metadata inserts can leave orphan files. Observation submission and attachment are separate writes; if upload fails after observation insert, retry on the same screen without re-inserting the observation.
- FAQ: actual rows in public.faqs, not the mockup's sample questions. GBIF opens externally.
- QR: treesguardian://trees/KCTG-001, resolves the display ID; also recognizes stored payload and legacy klangtree://tree/<id> via in-app scanner.
- Map: schematic, as specified in handoff, with coordinate-derived marker positions. Not a geographical map or navigation service.
- UI is rebuilt from the 22 screenshot references, using approximated colors and native controls; exact Figma assets and fonts were not retrieved. Photos are loaded from Supabase rather than using mockup demo imagery. Additional refresh and scanner controls are provided.

## Verification / acceptance
Earlier live management connector checks confirmed database tables, policies, triggers and storage. An anon-role SQL read returned 2 trees, 3 FAQs and 0 observations. No database changes were made. Direct HTTPS API requests from the build sandbox fail DNS resolution; publishable-key API requests, login, writes, uploads and runtime rendering must be verified on a device. Dependencies were not installed here; full dependency-aware typecheck and lockfile generation remain pending.

Test registration and email confirmation, invalid login, community observation with and without photo, points refresh, photo empty/retry, admin add/edit, community write denial, map marker selection, QR scanner, FAQ, and logout. Use test records rather than modifying real data unnecessarily.
