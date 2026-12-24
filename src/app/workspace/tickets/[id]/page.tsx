import { TicketDetail } from "@/components/ticket-detail";
import { currentUser } from "@/lib/supabase/server";
import { demoContext, tenantTicket } from "@/lib/demo/session";
import { demoState } from "@/lib/demo/store";
import { Phase3TicketDetail } from "@/components/phase3-ticket-detail";
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;const {profile}=await currentUser();const demo=await demoContext();if(!profile&&demo){const ticket=tenantTicket(demo.organizationId,id);if(!ticket)return <div className="workspace-content"><div className="error-msg">Demo ticket not found in the active organization.</div></div>;const state=demoState();const agent=state.agents[demo.organizationId].find((item)=>item.id===ticket.agentId);const run=state.runs.find((item)=>item.id===ticket.workflowId);return <Phase3TicketDetail ticket={ticket} agentName={agent?.name??"Unassigned"} workflowStage={run?.currentStage??"AWAITING_STAFF"}/>}return <TicketDetail id={id} role={profile?.role??"customer"}/>}
