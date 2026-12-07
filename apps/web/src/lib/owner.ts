/**
 * The signed-in learner, who owns what is saved now (P8-105); null for groups and no
 * account. `auth.ts` keeps it current. A module of its own so the local store (`db.ts`)
 * never imports the Supabase client into the app's start-up chunk.
 */
let owner: string | null = null

export const currentOwner = (): string | null => owner
export const setOwner = (id: string | null) => {
  owner = id
}
