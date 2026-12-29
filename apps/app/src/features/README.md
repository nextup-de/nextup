# features

Domain logic, one folder per entity. No React, no DOM, no direct DB access from pages - pages import from here.
Each folder: small files of pure functions named after what they decide, `types.ts` for the shapes other folders need, tests in `tests/unit/features/<folder>/`.
