export type OrganizationRole = "owner" | "supervisor" | "agent" | "customer";
export type OrganizationStatus = "active" | "suspended";
export type Organization = { id: string; name: string; slug: string; createdAt: string; status: OrganizationStatus; timezone: string };
export type OrganizationMembership = { organizationId: string; userId: string; role: OrganizationRole; status: "active" | "invited"; createdAt: string };

export interface OrganizationRepository {
  listForUser(userId: string): Promise<Organization[]>;
  getMembership(organizationId: string, userId: string): Promise<OrganizationMembership | null>;
}
