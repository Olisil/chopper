/** `npm run dev`: the API on an in-memory store, everyone signed in as "dev". */
import { handleApi } from "./api";
import { memoryStore } from "./store";

const store = memoryStore();
export async function devHandle(request: Request): Promise<Response> {
  return (await handleApi(request, { store, user: async () => ({ id: "dev", role: "admin" as const, orgs: { devorg: { name: "Nassau (test)", role: "owner" as const }, basicorg: { name: "Granne AB (test)", role: "basic" as const } } }) })) ?? new Response("Not found", { status: 404 });
}
