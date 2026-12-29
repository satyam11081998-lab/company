# Student navigation, 29 December 2026

India and the US app shell now use the shared desktop sidebar in components/section-menu.tsx. Keep the signed-in India route filter and the international navigation list separate. The case workspace retains its own header. The India desktop breakpoint is xl and the US breakpoint is lg. Below them the mobile menus stay available. Use the edge chevron for the compact shortcuts. Menu state is stored per region and the active section opens on navigation.

The points link opens /leaderboard. The account opens /profile. The plan section there uses the effective tier and links to the existing /upgrade page. No breaking changes, database changes, payments or permission changes.

Run qa/navigation.cjs with Node and Playwright, PRACTICE_CSS pointing to compiled app/globals.css and optionally PRACTICE_CHROME, PRACTICE_FONT and NAV_SHOTS. Check short laptops, small phones, deep links, guest and paid views, US search, stored preferences and the full-width workspace. Recheck TypeScript and the practice, incident and international regression suites.
