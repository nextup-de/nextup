// The company nobody has filled in yet: what a new company starts from, and what one without stored content shows. Pure.
import type { Role } from "@/config/roles";
import { DEMO_CLOCK } from "@/features/clock/types";
import type { Persona, RolePersona, Seed } from "./types";

const NEUTRAL_WHO: Persona = { name: "", ini: "", line: "", handle: null };

const neutral = (id: Role, label: string): RolePersona => ({ id, label, dept: "", who: { ...NEUTRAL_WHO } });

/** The three home-screen personas with no person behind them: the labels only. */
export const NEUTRAL_PERSONAS: RolePersona[] = [neutral("member", "Employee"), neutral("leader", "Team leader"), neutral("manager", "Manager")];

/** A bare install: no people, no structure, no cases. A company's rules and goals come from its own tables. */
export const EMPTY_SEED: Seed = {
  clock: DEMO_CLOCK,
  seats: [], goals: [], spend: null,
  promiseDays: 5, outcomeDays: 14, hourCostEur: 45,
  depts: [], people: [], problems: [], ideas: [], initiatives: [], outcomes: [],
  personas: NEUTRAL_PERSONAS, leaders: [], routes: [], cases: [], buddies: [], projects: [],
};
