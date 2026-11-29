import { get, put } from "@vercel/blob";
import { decrypt, encrypt } from "@/lib/crypto";

type State = { email: string | null; refreshToken: string | null; trustedSenders: string[]; automationEnabled: boolean; oauthStates: Record<string, number> };
type Account = { email: string; refresh_token: string };
const PATH = "private/seraai-mail/state.enc.json";
const emptyState: State = { email: null, refreshToken: null, trustedSenders: [], automationEnabled: false, oauthStates: {} };

async function readState(): Promise<State> {
  const blob = await get(PATH, { access: "private" });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return { ...emptyState };
  const encrypted = await new Response(blob.stream).text();
  try { return { ...emptyState, ...JSON.parse(decrypt(encrypted)) as Partial<State> }; }
  catch { throw new Error("Stored mail settings could not be decrypted. Check TOKEN_ENCRYPTION_KEY."); }
}

async function writeState(state: State) {
  await put(PATH, encrypt(JSON.stringify(state)), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    contentType: "application/json",
  });
}

async function updateState(change: (state: State) => State) { const state = await readState(); await writeState(change(state)); }
export async function getAccount(): Promise<Account | null> {
  const state = await readState();
  return state.email && state.refreshToken ? { email: state.email, refresh_token: state.refreshToken } : null;
}
export async function saveAccount(email: string, refresh_token: string) { await updateState(state => ({ ...state, email, refreshToken: refresh_token })); }
export async function getTrustedSenders(): Promise<string[]> { return (await readState()).trustedSenders; }
export async function addTrustedSender(email: string) { await updateState(state => ({ ...state, trustedSenders: [...new Set([...state.trustedSenders, email.toLowerCase()])] })); }
export async function automationEnabled(): Promise<boolean> { return (await readState()).automationEnabled; }
export async function setAutomationEnabled(enabled: boolean) { await updateState(state => ({ ...state, automationEnabled: enabled })); }
export async function disconnectAccount() { await updateState(state => ({ ...state, email: null, refreshToken: null, automationEnabled: false })); }
export async function createOAuthState(stateToken: string, expiresAt: number) {
  await updateState(state => {
    const active = Object.fromEntries(Object.entries(state.oauthStates ?? {}).filter(([, expiry]) => expiry > Date.now()));
    active[stateToken] = expiresAt;
    return { ...state, oauthStates: active };
  });
}
export async function consumeOAuthState(stateToken: string): Promise<boolean> {
  const state = await readState();
  const expiresAt = state.oauthStates?.[stateToken];
  if (!expiresAt || expiresAt < Date.now()) return false;
  const oauthStates = { ...state.oauthStates };
  delete oauthStates[stateToken];
  await writeState({ ...state, oauthStates });
  return true;
}
export async function ensureLabel(name: string) {
  const { gmailFetch } = await import("@/lib/gmail");
  const labels = await gmailFetch<{ labels?: { id: string; name: string }[] }>("/labels");
  const found = labels.labels?.find(l => l.name === name);
  if (found) return found.id;
  const created = await gmailFetch<{ id: string }>("/labels", undefined, { method: "POST", body: JSON.stringify({ name, labelListVisibility: "labelShow", messageListVisibility: "show" }) });
  return created.id;
}
