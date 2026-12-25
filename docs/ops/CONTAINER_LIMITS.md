# Proposal: limits and hardening for every container of a stack

**Status: step 1 done for demo stacks (26 Dec 2026, 64 MB, `SIZING.md`); the rest is open, Kevin decides.** Written on 22 December 2026 after the code review.

## What is missing today

| Service | Memory limit | `read_only` | `cap_drop: [ALL]` | `no-new-privileges` |
|---|---|---|---|---|
| app | none | yes | yes | yes |
| brain | none | yes | yes | yes |
| db | none | **no** | **no** | yes |
| caddy | none | **no** | **no** | yes |
| mailpit | none | **no** | **no** | yes |
| n8n | none | **no** | **no** | yes |
| ollama | none | **no** | **no** | yes |
| migrate (runs for seconds) | none | **no** | **no** | yes |

**What can go wrong:** without a memory limit, one leaking container takes the whole machine. The kernel then kills the largest
process, which is usually Postgres. On the shared box that can be another company's.

## The bigger finding: `shared_buffers` on the shared box

`shared_buffers=4GB` is right for its target, one stack on a 16 GB VM (`SIZING.md`). But `compose.yml` gives **every** stack the same
4 GB, also on the shared box, where several stacks run and the runbook notes about 2 GB free. Postgres takes this memory only as pages are read, so
the box looks fine until the databases grow. Three busy stacks could claim 12 GB.

Proposal: make it a value of the stack's `.env`, with today's number as the default, and set 256 MB on the shared box:

```yaml
- shared_buffers=${DB_SHARED_BUFFERS:-4GB}
- effective_cache_size=${DB_EFFECTIVE_CACHE:-10GB}
```

## Proposed memory limits

| Service | Measured | VM, 16 GB, one company | Shared box, per demo stack |
|---|---|---|---|
| db | 46 MB idle, with 512 MB buffers | 6 GB (4 GB buffers, 1.6 GB for 100 connections at 16 MB, rest spare) | 768 MB with 256 MB buffers |
| app, per process | 181 MB at start, 494 MB after 600 pages, 617 MB after 1,800 | 1.5 GB (4 processes: 6 GB) | 1 GB, one process |
| caddy | 31 MB idle | 256 MB | 128 MB |
| n8n (optional) | 637 MB half a minute after start | 1.5 GB | 1.5 GB |
| mailpit (demo only) | 17 MB idle | - | 128 MB |
| brain (optional) | not measured | 512 MB | 512 MB |
| migrate (runs for seconds) | not measured | 2 GB | 2 GB |
| **Sum while running** | | **14.3 GB** with n8n and brain, 12.3 GB without | **2.0 GB** without n8n and brain |

- The sum leaves about 1.7 GB of the 16 GB for the OS and Docker. The limits are ceilings, not reservations.
- **ollama does not fit.** Its model needs about 7 GB (the comment in `compose.yml`). A stack with `--brain` needs a 32 GB VM, or
  `--brain-cloud`. `SIZING.md` does not say so yet.
- The app was still growing after 1,800 pages, so measure it for a day on staging before setting its limit.

## Proposed hardening

Tried on 22 December with the exact images of `compose.yml`, in throwaway containers:

| Service | Setting | Result |
|---|---|---|
| db | `read_only`, tmpfs `/tmp` and `/var/run/postgresql`, `cap_drop: [ALL]`, `cap_add: [CHOWN, DAC_READ_SEARCH, FOWNER, SETGID, SETUID]` | new database, 200,000 rows written, checkpoint, restart: rows still there |
| caddy | `read_only`, tmpfs `/tmp`, `cap_drop: [ALL]`, `cap_add: [NET_BIND_SERVICE]` | starts and serves on port 80; a Let's Encrypt certificate was **not** tried |
| mailpit | `read_only`, tmpfs `/tmp`, `cap_drop: [ALL]` | healthy |
| n8n | `read_only`, tmpfs `/tmp` and `/home/node/.cache` (uid 1000), `cap_drop: [ALL]` | healthy; without the `.cache` tmpfs it does not start |
| migrate, ollama | - | not tried |

An existing database volume was not tried either. Test it with `backup.sh <slug> restore` on the test VM first.

## Suggested order

1. `shared_buffers` from the `.env`, 256 MB on the shared box. The largest risk and the smallest change.
2. Hardening of caddy, mailpit and n8n.
3. Memory limits, after a day of `docker stats` on staging.
4. Hardening of db, after a run on the test VM.

## Kevin's decisions

- [x] Step 1: yes, 64 MB for demo stacks on the shared box. A real stack there (musterwerk) still has 4 GB: open.
- [ ] The limits of the 16 GB column, or other numbers?
- [ ] ollama: 32 GB VM, or only `--brain-cloud` for customers?

Measured on a Mac (Docker Desktop; the app as `next start` without a database, `/acme/inbox` and `/acme/dashboard`), so read the
numbers as a lower bound.
