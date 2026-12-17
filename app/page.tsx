import { redirect } from "next/navigation";
import { enabled, signedIn } from "./lib/session";
import Dashboard from "./dashboard";
export default async function Page() {
  if (enabled && !(await signedIn())) redirect("/signin");
  return <Dashboard />;
}
