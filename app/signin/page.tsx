import { redirect } from "next/navigation";
import { enabled, signedIn } from "../lib/session";
import Login from "./login";
export default async function SignIn() {
  if (!enabled || (await signedIn())) redirect("/");
  return <Login />;
}
