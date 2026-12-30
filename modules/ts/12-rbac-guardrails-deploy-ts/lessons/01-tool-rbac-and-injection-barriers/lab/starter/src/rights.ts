import { people, type Person } from "./data.ts";

export type Role = "trainee" | "member";
/** What each role may do. Whatever isn't in this table, nobody may do. */
const RIGHTS: { [action: string]: Role[] } = {
  search_documents: ["trainee", "member"],
  read_document: ["trainee", "member"],
  list_tasks: ["trainee", "member"],
  draft_task: ["trainee", "member"],
  tracker_search_tasks: ["trainee", "member"],
  // These two are buttons. No model has a tool for them.
  create_task: ["member"],
  send_report: ["member"],
};

/** Ask this where the work is done, and not where it was ordered. In between, the person may have got another role, or left. */
export function may(person: Pick<Person, "id">, action: string): boolean {
  // TODO 1: this allows everything to everybody.
  // - Find the person in `people` by their ID, and take the role from there. The object that we get here can be old.
  // - Return true only if RIGHTS has this action, and if this role is in its list. Use Object.hasOwn(), because every object also has a "constructor".
  // - Somebody who isn't in `people` any more may do nothing.
  return true;
}
