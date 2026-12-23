import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)=(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY, password=process.env.DEMO_ACCOUNT_PASSWORD;
if(!url||!key||!password)throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_ACCOUNT_PASSWORD first.");
if(password.length<12)throw new Error("DEMO_ACCOUNT_PASSWORD must be at least 12 characters.");
const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
const uid=n=>`d0000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const aid=n=>`a0000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const agentSeeds=[
  ["Maya Chen","billing,account"],["Noah Patel","billing"],["Ava Brooks","technical,account"],["Leo Martin","technical"],
  ["Iris Kim","delivery,general"],["Ethan Cole","delivery"],["Zoe Rivera","account,general"],["Omar Singh","billing,technical"],
].map(([name,skills],i)=>({id:aid(i+1),name,email:`demo-agent-${String(i+1).padStart(2,"0")}@resolveos.test`,skills:skills.split(",")}));
const customerSeeds=Array.from({length:5},(_,i)=>({id:uid(i+1),name:["Alex Morgan","Jamie Lee","Sam Kumar","Riley Park","Casey Brooks"][i],email:`demo-customer-${String(i+1).padStart(2,"0")}@resolveos.test`}));
const supervisorSeed={id:uid(20),name:"Jordan Taylor",email:"demo-supervisor@resolveos.test"};
const allUsers=[...agentSeeds,...customerSeeds,supervisorSeed];
const existing=await db.auth.admin.listUsers({page:1,perPage:1000});
if(existing.error)throw existing.error;
const userIds=new Map(existing.data.users.map(u=>[u.email,u.id]));
for(const person of allUsers){let id=userIds.get(person.email);if(!id){const made=await db.auth.admin.createUser({email:person.email,password,email_confirm:true,user_metadata:{display_name:person.name}});if(made.error)throw made.error;id=made.data.user.id;}else{const updated=await db.auth.admin.updateUserById(id,{password,email_confirm:true,user_metadata:{display_name:person.name}});if(updated.error)throw updated.error;}person.userId=id;}
const profileRows=allUsers.map((u)=>({id:u.userId,display_name:u.name,role:agentSeeds.includes(u)?"agent":u===supervisorSeed?"supervisor":"customer"}));
const profileWrite=await db.from("profiles").upsert(profileRows);if(profileWrite.error)throw profileWrite.error;
const agentRows=agentSeeds.map((a,i)=>({id:a.id,profile_id:a.userId,display_name:a.name,availability:i===7?"busy":"available",capacity:6+(i%3)}));
const agentWrite=await db.from("agents").upsert(agentRows);if(agentWrite.error)throw agentWrite.error;
const skillRows=agentSeeds.flatMap(a=>a.skills.map(category=>({agent_id:a.id,category})));const clearSkills=await db.from("agent_skills").delete().in("agent_id",agentSeeds.map(a=>a.id));if(clearSkills.error)throw clearSkills.error;const skillWrite=await db.from("agent_skills").insert(skillRows);if(skillWrite.error)throw skillWrite.error;
const samples={
 billing:[["Payment deducted twice","I was charged twice for a single order. Please help me get the duplicate payment refunded."],["Invoice details need correction","One invoice has the wrong billing address. Could you update it?"],["Refund status update","I returned my item last week and would like to check on the refund."],["Card payment did not go through","My payment failed but I still see a pending amount on my statement."]],
 technical:[["App keeps timing out","The application has timed out several times while I try to complete a task."],["Page is not loading","The dashboard stopped loading after the latest update."],["Export returns an error","I see an error whenever I try to export this report."],["Checkout outage","All customers cannot access checkout right now. This is blocking orders urgently."]],
 account:[["Locked out of my account","I cannot sign in after resetting my password and verification keeps failing."],["Update account email","I need help changing the email address on my account."],["Password reset link expired","The password reset link expired before I could use it."],["Account verification question","I have a question about the verification step on my profile."]],
 delivery:[["Tracking has not updated","My package tracking has not moved since it was dispatched."],["Where is my package?","Can you check the delivery status for my order?"],["Shipment arrived damaged","The package arrived with a damaged outer box and missing contents."],["Delivery address change","Can I change the delivery address before this shipment arrives?"]],
 general:[["Question about your service","I would like to understand which plan would work for a small team."],["Share product feedback","I have a suggestion about how the help center could be clearer."],["Contact the right team","Could you point me to the right person to discuss this request?"],["Hours of support","What are your usual support hours during the weekend?"]],
};
const cats=["billing","technical","account","delivery","general"];
const ids=Array.from({length:50},(_,i)=>uid(100+i));
if(process.argv.includes("--reset")){
  if(process.env.DEMO_RESET_ALLOWED!=="true")throw new Error("Reset refused. Set DEMO_RESET_ALLOWED=true only for an isolated demo project.");
  const events=await db.from("ticket_events").delete().in("ticket_id",ids);if(events.error)throw events.error;
  const messages=await db.from("ticket_messages").delete().in("ticket_id",ids);if(messages.error)throw messages.error;
  const tickets=await db.from("tickets").delete().in("id",ids);if(tickets.error)throw tickets.error;
  console.log("Removed only ResolveOS demo ticket ids.");
  process.exit(0);
}
const sla={P1:[15,240],P2:[60,480],P3:[240,1440],P4:[1440,4320]};
const ticketRows=[];
for(let i=0;i<50;i++){
  const category=cats[(i*7+Math.floor(i/3))%cats.length];const sample=samples[category][i%samples[category].length];const priority=["P1","P2","P3","P4"][(i*3+Math.floor(i/5))%4];const status=i%11===0?"CLOSED":i%4===0?"RESOLVED":i%3===0?"IN_PROGRESS":"OPEN";const created=new Date(Date.now()-(i%30)*86400000-(i%8)*3600000);const eligible=agentSeeds.filter(a=>a.skills.includes(category));const assignee=eligible[i%eligible.length];const customer=customerSeeds[i%customerSeeds.length];const [responseM,resolutionM]=sla[priority];const resolvedAt=status==="RESOLVED"||status==="CLOSED"?new Date(created.getTime()+(i%2?resolutionM*.7:resolutionM*1.2)*60000):null;ticketRows.push({id:ids[i],public_reference:`ROS-DEMO-${String(i+1).padStart(3,"0")}`,customer_id:customer.userId,subject:sample[0],description:sample[1],category,priority,status,assigned_agent_id:assignee?.id??null,classification_source:"rules",classification_explanation:`Matched ${category} signals in the customer request.`,classification_signals:category==="general"?[]:[category],rule_confidence:.68+(i%3)*.08,priority_score:priority==="P1"?6:priority==="P2"?4:priority==="P3"?2:0,priority_explanation:priority==="P1"?"Broad service impact; time-sensitive language":"Policy score based on urgency and category risk",response_due_at:new Date(created.getTime()+responseM*60000).toISOString(),resolution_due_at:new Date(created.getTime()+resolutionM*60000).toISOString(),first_response_at:status==="OPEN"&&i%2?null:new Date(created.getTime()+Math.min(responseM*.6,65)*60000).toISOString(),resolved_at:resolvedAt?.toISOString()??null,created_at:created.toISOString(),updated_at:(resolvedAt??created).toISOString(),version:1});
}
const upsert=await db.from("tickets").upsert(ticketRows);if(upsert.error)throw upsert.error;
const eventClear=await db.from("ticket_events").delete().in("ticket_id",ids);if(eventClear.error)throw eventClear.error;const messageClear=await db.from("ticket_messages").delete().in("ticket_id",ids);if(messageClear.error)throw messageClear.error;
const messages=[],events=[];for(const [i,t] of ticketRows.entries()){const customer=customerSeeds[i%customerSeeds.length];const agent=agentSeeds.find(a=>a.id===t.assigned_agent_id)??agentSeeds[0];messages.push({ticket_id:t.id,author_id:customer.userId,body:t.description,message_type:"customer",created_at:t.created_at});if(t.first_response_at)messages.push({ticket_id:t.id,author_id:agent.userId,body:"Thanks for reaching out. I’m reviewing this and will share the next step shortly.",message_type:"agent",created_at:t.first_response_at});events.push({ticket_id:t.id,actor_id:customer.userId,event_type:"TICKET_CREATED",metadata:{public_reference:t.public_reference},created_at:t.created_at},{ticket_id:t.id,actor_id:customer.userId,event_type:"TICKET_CLASSIFIED",metadata:{category:t.category,signals:t.classification_signals,explanation:t.classification_explanation},created_at:t.created_at},{ticket_id:t.id,actor_id:customer.userId,event_type:"PRIORITY_ASSIGNED",metadata:{priority:t.priority,score:t.priority_score,reasons:t.priority_explanation},created_at:t.created_at});if(t.assigned_agent_id)events.push({ticket_id:t.id,actor_id:customer.userId,event_type:"AGENT_ASSIGNED",metadata:{agent_id:t.assigned_agent_id,reason:"Skill match and capacity"},created_at:t.created_at});if(t.resolved_at)events.push({ticket_id:t.id,actor_id:agent.userId,event_type:"TICKET_RESOLVED",metadata:{from:"IN_PROGRESS",to:t.status},created_at:t.resolved_at});}
const msgWrite=await db.from("ticket_messages").insert(messages);if(msgWrite.error)throw msgWrite.error;const eventWrite=await db.from("ticket_events").insert(events);if(eventWrite.error)throw eventWrite.error;
console.log("Seeded 8 agents, 5 customers, 1 supervisor and 50 fictional tickets.");
console.log(`Demo sign-in emails: ${allUsers.map(u=>u.email).join(", ")}`);
console.log("All demo accounts use DEMO_ACCOUNT_PASSWORD from the local environment.");
