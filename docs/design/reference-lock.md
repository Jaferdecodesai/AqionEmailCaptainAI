# Reference lock

Updated after Jafer selected the JobCaptain repository as the visual target. Refero MCP was not signed in. The lock is the actual JobCaptain source at commit `1e69684319bbeff62e38b02bdfe8cd53dd5f31ff`, read only.

The two JobCaptain surfaces do not share one palette. They are not averaged.

## Web, from `artifacts/hirerun/src/index.css`

Primary direction for the EmailCaptain web app.

Preserve:

- Paper canvas `#F7F3EC` with a 22px dotted grid
- DM Sans for UI text and DM Mono for ids
- Ink `#18181A`, dim `#58585E`, white cards, 16px radius, hairline `#DEDEE2`
- Violet `#673DE6` only for the primary action and focus ring
- Sticky glass pill navigation on desktop and a bottom tab bar below 860px

Reject: JobCaptain wordmark, HireHunt name, portal pricing, Sedgwick script headlines, and the mobile near-black canvas on this surface.

## Mobile, from `artifacts/jobcaptain-mobile/constants/colors.ts`

Primary direction for the Android app.

Preserve:

- Near-black `#0B0A10`, card `#15131D`
- Space Grotesk for UI text
- Violet `#8B5CF6` for primary actions
- Lime `#C6FF3D` for a confirmed done state only
- A small graffiti emblem, not a script wordmark

Reject: the beige dotted web canvas inside the Android app.

## Product constraints that override both references

EmailCaptain name, AED 50 / AED 100 with charging off, no send control, no pay control, no sample inbox rows.
