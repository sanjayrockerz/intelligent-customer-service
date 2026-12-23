import { currentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AgentsManager } from "@/components/agents-manager";
export default async function Agents(){const {profile}=await currentUser();if(!profile)redirect("/login");if(profile.role==="customer")return <div className="workspace-content"><div className="config-card"><h2>Agent directory</h2><p>The team directory is available to staff accounts.</p></div></div>;return <div className="workspace-content"><div className="page-heading"><div><h1>Agents</h1><p>Skills, availability and capacity shape intelligent placement.</p></div></div><AgentsManager supervisor={profile.role==="supervisor"}/></div>}
