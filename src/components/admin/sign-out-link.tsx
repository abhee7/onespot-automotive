import { logoutAction } from "@/actions/admin/auth";

export function SignOutLink() {
  return (
    <form action={logoutAction}>
      <button type="submit" className="hover:text-foreground hover:underline">
        Sign out
      </button>
    </form>
  );
}
