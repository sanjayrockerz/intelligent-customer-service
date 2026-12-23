import { WorkspaceShell } from "@/components/workspace-shell";
import { currentUser } from "@/lib/supabase/server";
export default async function Layout({children}:{children:React.ReactNode}) { const {profile}=await currentUser(); return <WorkspaceShell displayName={profile?.display_name??"Guest"} role={profile?.role??"Sign in"}>{children}</WorkspaceShell>; }
